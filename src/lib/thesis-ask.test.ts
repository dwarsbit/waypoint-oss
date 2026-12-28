import { describe, expect, it, vi } from "vitest";
import type { ChatMessage, SendTurn } from "@scholarkit/assistant";
import {
  handInOf,
  newChapter,
  setUpThesis,
  type PhaseId,
  type ThesisCourse,
} from "./thesis";
import { askThesis, changeThesis, needsSteps, readSteps } from "./thesis-ask";
import { WeekAskError } from "./week-ask";
import { newCourse, readCourse, writeCourse } from "./year";

const TODAY = "2027-03-14";

/** The thesis of the docs: Theory first, handed in on June 18. */
function course(): ThesisCourse {
  const chapters: Array<{ title: string; words: number; phase: PhaseId }> = [
    { title: "Theory", words: 2500, phase: "prepare" },
    { title: "Methods", words: 1800, phase: "research" },
    { title: "Results", words: 2000, phase: "write" },
    { title: "Discussion", words: 2200, phase: "write" },
  ];
  return setUpThesis(
    newCourse("Year 3/Bachelor thesis.md", "Bachelor thesis", "blue"),
    {
      starts: "2027-02-01",
      due: "2027-06-18",
      handIn: "Thesis",
      supervisor: "Dr. Bakker",
      reads: 7,
      kind: "own-data",
      wordsAnHour: null,
      revise: null,
      spare: null,
      away: [],
      chapters,
    },
    TODAY,
  ).course;
}

const titles = (one: ThesisCourse | null) =>
  one?.thesis.chapters.map(({ title }) => title);

describe("what the assistant changes", () => {
  it("adds days away, and lets the rules move the drafts", () => {
    const before = course();
    const feedback = before.thesis.chapters[1].feedback!;
    const draft = before.thesis.chapters[1].draft!;
    const { after, moved, problems } = changeThesis(
      { away: [{ from: draft, to: feedback }] },
      before,
      TODAY,
    );
    expect(problems).toEqual([]);
    expect(after!.thesis.away).toEqual([{ starts: draft, ends: feedback }]);
    expect(moved.some((one) => one.chapter === "Methods")).toBe(true);
    expect(handInOf(after!)?.due).toBe("2027-06-18");
  });

  it("moves the hand-in only to a day that can be", () => {
    const later = changeThesis({ hand_in: "2027-07-02" }, course(), TODAY);
    expect(handInOf(later.after!)?.due).toBe("2027-07-02");
    const past = changeThesis({ hand_in: "2027-03-01" }, course(), TODAY);
    expect(past.after).toBeNull();
    expect(past.problems).toHaveLength(1);
  });

  it("changes, adds, removes and orders chapters by their number", () => {
    const { after, chapters } = changeThesis(
      {
        chapters: [{ chapter: 2, title: "Method", words: 1500 }],
        add_chapters: [{ title: "Results", words: 900, phase: "write" }],
        remove_chapters: [4],
        order: [3, 1, 2],
      },
      course(),
      TODAY,
    );
    // The phases keep their order; what is new comes last in its own.
    expect(titles(after)).toEqual(["Theory", "Method", "Results", "Results"]);
    expect(after!.thesis.chapters[1].words).toBe(1500);
    expect(chapters.map((one) => [one.before?.id, one.after?.id])).toEqual([
      ["Theory", "Theory"],
      ["Methods", "Method"],
      ["Results", "Results"],
      [undefined, after!.thesis.chapters[3].id],
      ["Discussion", undefined],
    ]);
    // It is what the file gives back.
    const read = readCourse(after!.path, writeCourse(after!));
    expect(read.thesis!.chapters.map(({ id }) => id)).toEqual(
      after!.thesis.chapters.map(({ id }) => id),
    );
  });

  it("names a chapter that moved as it is called now", () => {
    const { moved } = changeThesis(
      { reads_in_days: 14, chapters: [{ chapter: 2, title: "Method" }] },
      course(),
      TODAY,
    );
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((one) => one.chapter !== "Methods")).toBe(true);
  });

  it("keeps a draft day the student chose, until it is free again", () => {
    const { after } = changeThesis(
      { chapters: [{ chapter: 2, draft_by: "2027-04-07" }] },
      course(),
      TODAY,
    );
    expect(after!.thesis.chapters[1]).toMatchObject({
      draft: "2027-04-07",
      fixed: true,
    });
    const free = changeThesis(
      { chapters: [{ chapter: 2, draft_by: "free" }] },
      after!,
      TODAY,
    );
    expect(free.after!.thesis.chapters[1].fixed).toBe(false);
  });

  it("keeps a chapter that was drafted, and counts words where they are written", () => {
    const start = course();
    const [theory, methods, ...rest] = start.thesis.chapters;
    const now: ThesisCourse = {
      ...start,
      thesis: {
        ...start.thesis,
        chapters: [
          { ...theory, written: 2600, done: "2027-03-10" },
          {
            ...methods,
            document: { app: "cursive", project: "P", file: "m", path: "Methods.md" },
          },
          ...rest,
        ],
      },
    };
    const { after, problems } = changeThesis(
      { remove_chapters: [1], chapters: [{ chapter: 2, written: 300 }] },
      now,
      TODAY,
    );
    expect(after).toBeNull();
    expect(problems).toHaveLength(2);
  });

  it("finds the chapters of the plan it was shown in one that changed since", () => {
    const shown = course();
    const now: ThesisCourse = {
      ...shown,
      thesis: { ...shown.thesis, chapters: shown.thesis.chapters.slice(1) },
    };
    const { after } = changeThesis(
      { chapters: [{ chapter: 2, words: 1000 }] },
      now,
      TODAY,
      shown.thesis,
    );
    expect(after!.thesis.chapters[0]).toMatchObject({ title: "Methods", words: 1000 });
  });
});

describe("steps for a chapter", () => {
  it("keeps to the days the chapter has, and leaves out what it has already", () => {
    const start = course();
    const [theory, methods, ...rest] = start.thesis.chapters;
    const draft = methods.draft!;
    const has = { text: "Order the materials", by: null, done: false, takes: null };
    const now: ThesisCourse = {
      ...start,
      thesis: {
        ...start.thesis,
        chapters: [theory, { ...methods, steps: [has] }, ...rest],
      },
    };
    expect(
      readSteps(
        {
          chapter: 2,
          steps: [
            { text: "Test the setup", by: "2027-12-01", minutes: 100 },
            { text: "order the materials", by: "2027-03-20" },
            { text: "Write to the lab", by: "2027-01-01" },
          ],
        },
        now,
        TODAY,
      ),
    ).toEqual({
      chapter: "Methods",
      steps: [
        { text: "Write to the lab", by: TODAY, done: false, takes: null },
        { text: "Test the setup", by: draft, done: false, takes: 105 },
      ],
    });
    expect(readSteps({ chapter: 9, steps: [] }, now, TODAY)).toBeNull();
  });

  it("offers them for the chapter that is drafted next", () => {
    expect(needsSteps(course(), TODAY)?.title).toBe("Theory");
    const none = course();
    none.thesis.chapters = [{ ...newChapter("Theory", 100, "prepare"), id: "Theory" }];
    expect(needsSteps(none, TODAY)).toBeNull();
  });
});

type Reply = { content: string; tool?: [name: string, args: unknown] };
/** A model that gives these replies, one after the other. */
function model(...replies: Reply[]) {
  const seen: ChatMessage[][] = [];
  const send = vi.fn<SendTurn>(async (messages, _tools, onText) => {
    seen.push([...messages]);
    const { content, tool } = replies[seen.length - 1];
    if (content) onText(content);
    return {
      role: "assistant",
      content,
      ...(tool && {
        tool_calls: [
          {
            id: "1",
            type: "function",
            function: { name: tool[0], arguments: JSON.stringify(tool[1]) },
          },
        ],
      }),
    } as Awaited<ReturnType<SendTurn>>;
  });
  return { send, seen };
}
const asking = (question: string) => ({
  course: course(),
  today: TODAY,
  language: "en",
  question,
  apply: vi.fn(),
  onText: vi.fn(),
  onChange: vi.fn(),
});

describe("asking", () => {
  it("saves a change, tells the model what the rules made of it, and gives its words", async () => {
    const { send, seen } = model(
      { content: "", tool: ["change_thesis", { reads_in_days: 14 }] },
      { content: "Your drafts are due a week earlier." },
    );
    const input = asking("My supervisor needs two weeks");
    const answer = await askThesis(send, input);
    expect(input.apply).toHaveBeenCalledWith(answer.change!.after);
    expect(answer.change!.after.thesis.reads).toBe(14);
    expect(answer.text).toBe("Your drafts are due a week earlier.");
    expect(seen[1].at(-1)!.content).toContain("Days that moved:");
  });

  it("suggests steps without saving anything", async () => {
    const { send } = model({
      content: "",
      tool: ["suggest_steps", { chapter: 2, steps: [{ text: "Book a room" }] }],
    });
    const input = asking("Suggest steps for Methods");
    const answer = await askThesis(send, input);
    expect(answer.steps?.steps).toHaveLength(1);
    expect(input.apply).not.toHaveBeenCalled();
  });

  it("answers a question from the plan", async () => {
    const { send, seen } = model({ content: "On April 23." });
    const input = asking("When is Methods due?");
    expect(await askThesis(send, input)).toEqual({
      text: "On April 23.",
      change: null,
      steps: null,
    });
    expect(seen[0][0].content).toContain("2. Methods (research, to write)");
    expect(input.apply).not.toHaveBeenCalled();
  });

  it("fails on an answer it can't read", async () => {
    const { send } = model({ content: "", tool: ["suggest_steps", { chapter: 9 }] });
    await expect(askThesis(send, asking("Steps"))).rejects.toBeInstanceOf(WeekAskError);
  });
});
