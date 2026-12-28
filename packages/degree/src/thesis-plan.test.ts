import { describe, expect, it } from "vitest";
import {
  backOn,
  busiestWeek,
  daysFor,
  lateIn,
  movedDays,
  planAgain,
  planThesis,
  receiveRound,
  sendRound,
  setUpThesis,
  stateOf,
  wordsFor,
  type ChapterIn,
  type ThesisCourse,
  type ThesisDraft,
} from "./thesis-plan";
import { newChapter, newThesis, withChapterIds, type PhaseId } from "./thesis";
import { addDays, dateOf, newCourse, readCourse, writeCourse, type Span } from "./year";

const one = (id: string, words: number, phase: PhaseId, written = 0): ChapterIn => ({
  id,
  words,
  written,
  phase,
});
const OWN_DATA = [
  one("Theory", 2500, "prepare"),
  one("Methods", 1800, "research"),
  one("Results", 2000, "write"),
  one("Discussion", 2200, "write"),
  one("Introduction", 1500, "write"),
];
const TWENTY_WEEKS = { starts: "2027-02-01", due: "2027-06-18", reads: 7 };

/** The course of the plan's example: Theory done, Methods being written. */
function course(): ThesisCourse {
  const base = newCourse("Year 3/Bachelor thesis.md", "Bachelor thesis", "blue");
  const chapters = withChapterIds(
    OWN_DATA.map(({ id, words, phase }) => newChapter(id, words, phase)),
  );
  return planAgain(
    {
      ...base,
      deadlines: readCourse("a.md", "## Deadlines\n\n### Thesis\n\n- Due: 2027-06-18\n")
        .deadlines,
      thesis: { ...newThesis("2027-02-01", "Thesis"), chapters },
    },
    "2027-02-01",
  ).course;
}
const inMarch = () => {
  const now = course();
  now.thesis.chapters[0] = {
    ...now.thesis.chapters[0],
    written: 2640,
    sent: "2027-03-05",
    back: "2027-03-11",
    done: "2027-03-12",
  };
  now.thesis.chapters[1] = { ...now.thesis.chapters[1], written: 620 };
  return planAgain(now, "2027-03-15").course;
};
const days = (of: ThesisCourse, id: string) => {
  const chapter = of.thesis.chapters.find((each) => each.id === id)!;
  return [chapter.draft, chapter.feedback, chapter.revised];
};

describe("planning a thesis", () => {
  it("works back from the hand-in", () => {
    const plan = planThesis({ ...TWENTY_WEEKS, chapters: OWN_DATA });
    expect(plan.full).toEqual({
      draft: "2027-05-28",
      feedback: "2027-06-04",
      revised: "2027-06-11",
    });
    expect(plan.gaveUp).toEqual([]);
    expect(plan.chapters.map(({ id, draft }) => [id, draft])).toEqual([
      ["Theory", "2027-02-26"],
      ["Methods", "2027-04-23"],
      ["Results", "2027-05-06"],
      ["Discussion", "2027-05-19"],
      ["Introduction", "2027-05-28"],
    ]);
    // What is written last goes in with the full draft.
    expect(plan.chapters.map(({ feedback }) => feedback)).toEqual([
      "2027-03-05",
      "2027-04-30",
      null,
      null,
      null,
    ]);
  });

  it("says what a short thesis has no time for", () => {
    const short = { starts: "2027-05-21", due: "2027-06-18", reads: 7 };
    expect(planThesis({ ...short, chapters: OWN_DATA }).gaveUp).toEqual(["spare"]);
    const shorter = { ...short, starts: "2027-06-01" };
    const plan = planThesis({ ...shorter, chapters: OWN_DATA });
    expect(plan.gaveUp).toEqual(["chapter-feedback", "full-feedback"]);
    expect(plan.full.feedback).toBeNull();
    expect(plan.chapters.every(({ feedback }) => feedback === null)).toBe(true);
  });

  it("gets feedback back before the supervisor leaves", () => {
    const now = inMarch();
    expect(days(now, "Methods")).toEqual(["2027-04-23", "2027-04-30", "2027-05-07"]);
    const away = { starts: "2027-04-24", ends: "2027-05-09" };
    const next = planAgain(
      { ...now, thesis: { ...now.thesis, away: [away] } },
      "2027-03-15",
    ).course;
    expect(days(next, "Methods")).toEqual(["2027-04-16", "2027-04-23", "2027-04-30"]);
    expect(movedDays(now.thesis, next.thesis)).toHaveLength(3);
  });

  it("counts the days a supervisor is there", () => {
    const away: Span[] = [{ starts: "2027-04-24", ends: "2027-05-09" }];
    expect(backOn("2027-04-16", 7, away)).toBe("2027-04-23");
    expect(backOn("2027-04-20", 7, away)).toBe("2027-05-13");
    expect(backOn("2027-04-30", 7)).toBe("2027-05-07");
  });

  it("keeps the days a student chose", () => {
    const now = inMarch();
    const [theory, methods, ...rest] = now.thesis.chapters;
    const next = planAgain(
      {
        ...now,
        thesis: {
          ...now.thesis,
          chapters: [theory, { ...methods, draft: "2027-04-09", fixed: true }, ...rest],
        },
      },
      "2027-03-22",
    ).course;
    expect(days(next, "Methods")).toEqual(["2027-04-09", "2027-04-16", "2027-04-23"]);
    expect(days(next, "Theory")).toEqual(days(now, "Theory"));
  });

  it("follows what was really sent and came back", () => {
    const now = inMarch();
    const methods = sendRound(now.thesis.chapters[1], now.thesis, "2027-04-20");
    expect(stateOf(methods)).toBe("with-supervisor");
    expect([methods.feedback, methods.revised]).toEqual(["2027-04-27", "2027-05-04"]);
    const back = receiveRound(methods, now.thesis, "2027-04-29");
    expect(stateOf(back)).toBe("revising");
    expect(back.revised).toBe("2027-05-06");
  });

  it("says what is late, and plans the rest again", () => {
    const now = inMarch();
    expect(lateIn(now, "2027-04-23")).toEqual([]);
    expect(lateIn(now, "2027-04-26")).toEqual([
      { chapter: "Methods", what: "draft", day: "2027-04-23" },
    ]);
    const next = planAgain(now, "2027-04-26").course;
    expect(lateIn(next, "2027-04-26")).toEqual([]);
    expect(next.thesis.full.draft).toBe(now.thesis.full.draft);
    expect(busiestWeek(next.thesis, "2027-04-26").words).toBeGreaterThan(
      busiestWeek(now.thesis, now.thesis.starts).words,
    );
  });

  it("spreads a chapter's words over its weeks", () => {
    const [, methods, results] = inMarch().thesis.chapters;
    expect(wordsFor(methods, "2027-03-15", "2027-03-21")).toBe(210);
    expect(wordsFor(results, "2027-03-15", "2027-03-21")).toBe(0);
  });

  it("gives a plan to a thesis that is over", () => {
    expect(daysFor(inMarch(), "2027-08-01")?.full.revised).toBe("2027-06-18");
  });

  it("holds in 5,000 made-up theses", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
    // One `expect` for each rule in each thesis takes longer than planning them all.
    const broken: string[] = [];
    for (let n = 0; n < 5000; n++) {
      const rule = (holds: boolean, what: string) => {
        if (!holds) broken.push(`${n}: ${what}`);
      };
      const starts = addDays("2027-01-01", Math.floor(random() * 365));
      const total = 14 + Math.floor(random() * 400);
      const due = addDays(starts, total);
      const some = () => addDays(starts, Math.floor(random() * total));
      const chapters = Array.from(
        { length: 1 + Math.floor(random() * 9) },
        (_, i): ChapterIn => {
          const words = Math.floor(random() * 9000);
          return {
            ...one(`${i}`, words, pick(["prepare", "research", "write"])),
            written: random() < 0.4 ? Math.floor(random() * words * 1.2) : 0,
            fixed: random() < 0.15 ? some() : null,
          };
        },
      );
      const away = random() < 0.3 ? [some()] : [];
      const today = random() < 0.5 ? starts : some();
      const sent = random() < 0.1 ? today : null;
      const plan = planThesis(
        {
          starts,
          due,
          kind: pick(["own-data", "chapters"]),
          reads: pick([0, 3, 7, 14, 21]),
          revise: pick([null, null, 3, 14]),
          spare: pick([null, null, 0, 14]),
          away: away.map((day) => ({
            starts: day,
            ends: addDays(day, Math.floor(random() * 30)),
          })),
          chapters,
          full: { sent, fixed: random() < 0.1 ? some() : null },
        },
        today,
      );
      const { full } = plan;
      rule(plan.chapters.length === chapters.length, "every chapter has days");
      const limit = sent ? full.revised : full.draft;
      let last = today;
      for (const chapter of plan.chapters) {
        rule(chapter.starts >= last, "a chapter starts after the one before");
        rule(chapter.draft >= chapter.starts, "a draft comes after the start");
        rule(chapter.draft <= limit, "a draft comes before the full draft");
        last = chapter.draft;
        if (chapter.feedback) {
          rule(chapter.feedback >= chapter.draft, "feedback comes after the draft");
          rule(chapter.revised! >= chapter.feedback, "revising comes after feedback");
          rule(chapter.revised! <= limit, "revising ends before the full draft");
        }
        const chosen = chapters.find(({ id }) => id === chapter.id)!.fixed;
        const weekday = dateOf(chapter.draft).getDay();
        if (!chosen && (weekday === 0 || weekday === 6))
          rule(
            [chapter.starts, limit].includes(chapter.draft),
            "no draft in a weekend",
          );
      }
      rule(full.draft <= full.revised, "the full draft comes before its revision");
      rule(full.revised <= due, "all is done by the hand-in");
      if (full.feedback) {
        rule(full.feedback >= full.draft, "feedback comes after the full draft");
        rule(full.feedback <= full.revised, "the full draft is revised after feedback");
      }
    }
    expect(broken).toEqual([]);
  });
});

describe("a thesis in a course's file", () => {
  const FILE = `---
title: Bachelor thesis
color: blue
---

## Deadlines

### Thesis

- Kind: hand-in
- Due: 2027-06-18 17:00
- Status: in progress

## Thesis

- Starts: 2027-02-01
- Hand in: Thesis
- Supervisor: Dr. Bakker
- Reads in: 7 days
- Kind: own data
- Away: 2027-04-24 to 2027-05-09
- Full draft: 2027-05-28
- Feedback: 2027-06-04
- Revised: 2027-06-11
- Second reader: Dr. Smit

What the guide says about the title page.

## Chapters

### Methods

- Phase: research
- Words: 620 of 1800
- Starts: 2027-03-14
- Draft: 2027-04-16, fixed
- Feedback: 2027-04-23
- Revised: 2027-04-30
- Document: cursive/Ab12/f7x · Thesis/Methods.md
- Mood: fine

Two questionnaires.

#### Plan

- [x] Describe the two questionnaires · 2027-03-11
- [ ] Participants and procedure · 2 h · 2027-03-25

## Meetings

### 2027-03-04 14:00

- Where: Room C3.08
- Notes page: n1 · Meetings/March 4.md

#### Agreed

- [ ] Fill in the ethics form · 2027-03-18

### 2027-03-18 14:00

- Where: Room C3.08

#### To discuss

- [ ] Is a group of 40 people large enough?

### Someday

With both supervisors.

## Week plan

- [ ] 2027-03-15 · 50 min · write · Methods
- [ ] 2027-03-16 · 1 h · step · Fill in the ethics form · for 2027-03-04 14:00
- [ ] 2027-03-17 · 30 min · meeting · 2027-03-18 14:00
- [ ] 2027-03-18 · 1 h · step · Participants and procedure · for Methods
`;

  it("stays as it was written", () => {
    const read = readCourse("Year 3/Bachelor thesis.md", FILE);
    expect(read.thesis?.chapters[0]).toMatchObject({
      words: 1800,
      written: 620,
      fixed: true,
      document: { app: "cursive", project: "Ab12", file: "f7x" },
    });
    expect(read.thesis?.meetings.map(({ id }) => id)).toEqual([
      "2027-03-04 14:00",
      "2027-03-18 14:00",
    ]);
    expect(read.sittings).toHaveLength(4);
    expect(writeCourse(read)).toBe(FILE);
  });

  it("keeps the planned work of what is renamed or moved", () => {
    const read = readCourse("a.md", FILE);
    const thesis = read.thesis!;
    const written = writeCourse({
      ...read,
      deadlines: read.deadlines.map((deadline) => ({ ...deadline, title: "Hand in" })),
      thesis: {
        ...thesis,
        chapters: thesis.chapters.map((each) => ({ ...each, title: "Method" })),
        // The second meeting now comes before the first.
        meetings: thesis.meetings.map((each, n) =>
          n === 1 ? { ...each, day: "2027-03-02" } : each,
        ),
      },
    });
    expect(written).toContain("- Hand in: Hand in\n");
    expect(written).toContain("write · Method\n");
    expect(written).toContain("procedure · for Method\n");
    expect(written).toContain("meeting · 2027-03-02 14:00\n");
    expect(written).toContain("ethics form · for 2027-03-04 14:00\n");
    const gone = writeCourse({ ...read, thesis: { ...thesis, meetings: [] } });
    expect(gone).not.toContain("meeting ·");
    expect(gone).not.toContain("ethics form");
  });

  it("leaves sections with those names in other courses alone", () => {
    const file = `---
title: Epic poetry
color: gray
---

## Deadlines

## Chapters

### One

- Words: 4

## Thesis

My own thoughts.
`;
    const read = readCourse("a.md", file);
    expect(read.thesis).toBeUndefined();
    expect(writeCourse(read)).toBe(file);
  });
});

describe("setUpThesis", () => {
  const draft: ThesisDraft = {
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
    chapters: OWN_DATA.map(({ id, words, phase }) => ({ title: id, words, phase })),
    milestones: [{ title: "Defense", kind: "presentation", due: "2027-06-30" }],
  };
  const file = (course: ThesisCourse) => {
    const read = readCourse(course.path, writeCourse(course));
    expect(read.thesis).toEqual(course.thesis);
    return read;
  };

  it("makes the hand-in and the milestones deadlines of the course", () => {
    const { course, gaveUp } = setUpThesis(
      newCourse("Year 3/Bachelor thesis.md", "Bachelor thesis", "blue"),
      draft,
      "2027-02-01",
    );
    expect(gaveUp).toEqual([]);
    expect(course.deadlines.map((one) => [one.title, one.due])).toEqual([
      ["Thesis", "2027-06-18"],
      ["Defense", "2027-06-30"],
    ]);
    expect(course.thesis.chapters.map((one) => one.draft)).toEqual([
      "2027-02-26",
      "2027-04-23",
      "2027-05-06",
      "2027-05-19",
      "2027-05-28",
    ]);
    file(course);
  });

  it("uses the hand-in a course has, and tells two of a name apart", () => {
    const had = newCourse("Year 3/Bachelor thesis.md", "Bachelor thesis", "blue");
    const first = setUpThesis(had, draft, "2027-02-01").course.deadlines[0];
    const { course } = setUpThesis(
      { ...had, deadlines: [{ ...first, kind: "presentation" }] },
      draft,
      "2027-02-01",
    );
    expect(course.thesis.handIn).toBe("Thesis 2");
    const again = setUpThesis(
      file(course),
      { ...draft, due: "2027-07-02", milestones: [] },
      "2027-02-01",
    ).course;
    expect(again.deadlines).toHaveLength(3);
    expect(again.deadlines[1].due).toBe("2027-07-02");
  });

  it("keeps what was written when chapters change", () => {
    const kept = inMarch().thesis.chapters.map(({ id, title, words, phase }) => ({
      id,
      title: title === "Methods" ? "Method" : title,
      words,
      phase,
    }));
    const { course: after } = setUpThesis(
      inMarch(),
      { ...draft, chapters: kept.filter((one) => one.id !== "Results") },
      "2027-03-15",
    );
    expect(after.thesis.chapters.map((one) => [one.id, one.written])).toEqual([
      ["Theory", 2640],
      ["Method", 620],
      ["Discussion", 0],
      ["Introduction", 0],
    ]);
    file(after);
  });
});
