import { describe, expect, it, vi } from "vitest";
import type { AssistantReply, SendTurn } from "@scholarkit/assistant";
import type { PlanChange, Week } from "./use-week";
import { askWeek, estimateTimes, readChange, WeekAskError } from "./week-ask";
import {
  plannedIn,
  planWeek,
  unplanned,
  withPlan,
  workOf,
  type StudySettings,
} from "./week-plan";
import { readCourse } from "./year";

const MONDAY = "2027-03-15";
const TUESDAY = "2027-03-16";
const STUDY: StudySettings = {
  hours: [120, 120, 120, 120, 120, 0, 60],
  reviews: true,
  weeks: {},
};
const COURSE = readCourse(
  "Year 2/Statistics.md",
  `---
title: Statistics
---

## Deadlines

### Problem set 4

- Kind: hand-in
- Due: 2027-03-18 23:59
- Status: in progress

#### Plan

- [ ] Check the R output · 2027-03-18

## Tracker

### Field, chapter 9

- Kind: reading
- On: 2027-03-17
- Takes: 1 h
`,
);

function weekOn(today: string): Week {
  const work = workOf([COURSE], MONDAY, today);
  const options = { hours: STUDY.hours!, monday: MONDAY, today };
  const planned = plannedIn(
    withPlan([COURSE], MONDAY, today, planWeek(work, options)),
    MONDAY,
  );
  return {
    monday: MONDAY,
    hours: STUDY.hours!,
    wishes: [],
    past: false,
    planned,
    work,
    left: unplanned(work, planned, today),
    fits: true,
  };
}
const week = weekOn(TUESDAY);
const numberOf = (title: string) =>
  week.work.findIndex((work) => work.title === title) + 1;
const reading = numberOf("Field, chapter 9");
const step = numberOf("Check the R output");

const read = (args: Record<string, unknown>) => readChange(args, week, STUDY, TUESDAY);

const call = (name: string, args: unknown): AssistantReply => ({
  role: "assistant",
  content: "",
  tool_calls: [
    { id: "1", type: "function", function: { name, arguments: JSON.stringify(args) } },
  ],
});
const says = (content: string): AssistantReply => ({ role: "assistant", content });

describe("the assistant's changes to a week", () => {
  it("become hours and wishes for this week only", () => {
    const { input, wishes, problems } = read({
      hours: [
        { day: "Thursday", minutes: 62 },
        { day: "saturday", minutes: 5000 },
      ],
      avoid: [{ what: "readings", day: "Friday" }],
      first: ["Problem set 4"],
    });
    expect(input.study?.hours).toEqual(STUDY.hours);
    expect(input.study?.weeks[MONDAY]).toEqual({
      hours: { 3: 60, 5: 960 },
      wishes: [
        { kind: "avoid", what: "reading", weekday: 4 },
        { kind: "first", what: "Problem set 4" },
      ],
    });
    expect(input.fresh).toBe(true);
    expect(wishes).toHaveLength(2);
    expect(problems).toEqual([]);
  });

  it("become times and days for things in the list", () => {
    const { input, problems } = read({
      move: [{ thing: reading, day: "Friday" }],
      times: [{ thing: step, minutes: 45 }],
    });
    expect(input.study).toBeUndefined();
    expect(input.pins).toEqual([
      { key: week.work[reading - 1].key, day: "2027-03-19" },
    ]);
    expect(input.times).toEqual([{ work: week.work[step - 1], minutes: 45 }]);
    expect(problems).toEqual([]);
  });

  it("leave out what the week can't take, and say so", () => {
    const { input, problems } = read({
      hours: [
        { day: "Monday", minutes: 60 },
        { day: "Someday", minutes: 60 },
      ],
      first: ["The moon"],
      move: [
        { thing: 99, day: "Friday" },
        { thing: step, day: "Friday" },
      ],
      times: "all of them",
    });
    expect(input.study).toBeUndefined();
    expect(input.pins).toEqual([]);
    expect(input.times).toEqual([]);
    expect(problems).toEqual([
      "Monday is over.",
      "There is no day Someday.",
      'Nothing this week is called "The moon".',
      "There is no thing number 99.",
      '"Check the R output" has to be done by Thursday.',
    ]);
  });
});

describe("asking for a change", () => {
  const done: PlanChange = {
    monday: MONDAY,
    before: week.planned,
    after: week.planned,
    hoursBefore: STUDY.hours!,
    hours: [120, 120, 120, 60, 120, 0, 60],
    left: [],
    undo: () => {},
  };
  const ask = (replies: Array<AssistantReply | Error>) => {
    const sent: Parameters<SendTurn>[] = [];
    const send: SendTurn = async (...args) => {
      sent.push([[...args[0]], ...(args.slice(1) as [never, never])]);
      const reply = replies.shift()!;
      if (reply instanceof Error) throw reply;
      args[2](reply.content);
      return reply;
    };
    const apply = vi.fn(() => done);
    const onText = vi.fn();
    const answer = askWeek(send, {
      week,
      study: STUDY,
      deadlines: [],
      today: TUESDAY,
      language: "nl",
      question: "Keep Thursday light",
      before: [{ question: "Hi", answer: "Hello" }],
      apply,
      onText,
      onChange: () => {},
    });
    return { answer, sent, apply, onText };
  };
  const lighter = call("change_week", { hours: [{ day: "Thursday", minutes: 60 }] });

  it("plans with it, and tells the model what became of it", async () => {
    const { answer, sent, apply } = ask([lighter, says("Thursday has 1 h.")]);
    expect((await answer).text).toBe("Thursday has 1 h.");
    expect((await answer).change?.done).toBe(done);
    expect(apply).toHaveBeenCalledOnce();
    expect(sent).toHaveLength(2);
    const [system, , , question] = sent[0][0];
    expect(system.content).toContain("Dutch");
    expect(system.content).toContain("- Monday: 120 min, 0 min planned (over)");
    expect(question).toEqual({ role: "user", content: "Keep Thursday light" });
    expect(sent[1][0].at(-1)?.content).toContain("Thursday from 120 to 60 min");
  });

  it("answers a question without changing anything", async () => {
    const { answer, apply } = ask([says("Wednesday has the most room.")]);
    expect(await answer).toEqual({
      text: "Wednesday has the most room.",
      change: null,
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("changes nothing when there is nothing to change, and lets the model say why", async () => {
    const { answer, apply, sent } = ask([
      call("change_week", { hours: [{ day: "Monday", minutes: 0 }] }),
      says("Monday is over."),
    ]);
    expect(await answer).toEqual({ text: "Monday is over.", change: null });
    expect(apply).not.toHaveBeenCalled();
    expect(sent[1][0].at(-1)?.content).toBe("Nothing changed.\nMonday is over.");
  });

  it("keeps the change when only the words fail, and says so when it can't be read", async () => {
    const { answer } = ask([lighter, new Error("gone")]);
    expect((await answer).change?.done).toBe(done);
    expect((await answer).text).toBe("");
    await expect(ask([says(" ")]).answer).rejects.toThrow(WeekAskError);
  });
});

describe("estimating times", () => {
  it("reads an estimate for each thing it knows", async () => {
    const send: SendTurn = async () =>
      call("estimate_times", {
        times: [
          { thing: 1, minutes: 32, why: " Short\n check " },
          { thing: 7, minutes: 30, why: "" },
        ],
      });
    const work = week.work[step - 1];
    expect(await estimateTimes(send, [work], "en")).toEqual([
      { work, minutes: 30, why: "Short check" },
    ]);
    await expect(
      estimateTimes(async () => says("No idea"), [work], "en"),
    ).rejects.toThrow(WeekAskError);
  });
});
