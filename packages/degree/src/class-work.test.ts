import type { CourseWork } from "@scholarkit/contracts";
import { describe, expect, it } from "vitest";
import { followClassWork } from "./class-work";
import { markTemplateSeen, templateCourse } from "./template";
import { readCourse, writeCourse, type Year } from "./year";

const year: Year = {
  folder: "2026–27",
  name: "2026–27",
  starts: "2026-09-01",
  ends: "2027-07-04",
  periods: [],
};
const source = `---
title: Statistics with R
color: blue
template: "scholark.it/@sam/stats"
template version: 1
template course: "2026–27/Statistics with R.md"
---

## Deadlines

## Topics

### Regression assumptions

- Lecture: 6
- Template: e5f6
`;
const course = readCourse("2026–27/Statistics with R.md", source);
const at = (day: string, hours = 23, minutes = 59) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, hours, minutes).toISOString();
};
const quiz = (more: Partial<CourseWork> = {}): CourseWork => ({
  id: "Ab12-_x",
  kind: "quiz",
  title: "Regression · week 6",
  by: "Sam Jansen",
  class: "Statistics with R",
  url: "https://scholark.it/@sam/regression",
  questions: 9,
  points: 0,
  topic: { id: "e5f6", title: "Assumptions" },
  opens: null,
  due: at("2027-03-23"),
  tries: 0,
  handedIn: null,
  best: null,
  last: null,
  ...more,
});
/** Follows, and reads back what was written. */
const follow = (own: typeof course, work: CourseWork[]) => {
  const next = followClassWork(own, year, work);
  return next && readCourse(own.path, writeCourse(next));
};

describe("work from a teacher's class", () => {
  it("puts a quiz in on its due day, once", () => {
    const next = follow(course, [quiz()])!;
    expect(next.items).toMatchObject([
      {
        title: "Regression · week 6",
        kind: "exercise",
        on: "2027-03-23",
        time: null,
        progress: { done: 0, total: 9 },
        quiz: "https://scholark.it/@sam/regression",
        template: { id: "Ab12-_x", change: { kind: "new" } },
      },
    ]);
    expect(next.quizzes).toEqual([
      { id: "Ab12-_x", due: { day: "2027-03-23", time: null }, answered: null },
    ]);
    expect(follow(next, [quiz()])).toBeNull();
    // Deleted by the student: it stays away, also when the date moves.
    const without = { ...next, items: [] };
    expect(follow(without, [quiz()])).toBeNull();
    expect(follow(without, [quiz({ due: at("2027-03-30") })])!.items).toEqual([]);
  });

  it("leaves out what has no date, or is of another year", () => {
    expect(follow(course, [quiz({ due: null })])).toBeNull();
    expect(follow(course, [quiz({ due: at("2026-03-23") })])).toBeNull();
    expect(follow(course, [])).toBeNull();
  });

  it("follows a new date where the student kept the old one", () => {
    const next = markTemplateSeen(follow(course, [quiz()])!);
    const later = [quiz({ due: at("2027-03-30", 17, 0) })];
    expect(follow(next, later)!.items).toMatchObject([
      {
        on: "2027-03-30",
        time: "17:00",
        template: { change: { kind: "moved", from: "2027-03-23" } },
      },
    ]);
    const planned = {
      ...next,
      items: next.items.map((one) => ({ ...one, on: "2027-03-20" })),
    };
    expect(follow(planned, later)!.items).toMatchObject([{ on: "2027-03-20" }]);
  });

  it("marks what the teacher took back, and takes that off again", () => {
    const next = markTemplateSeen(follow(course, [quiz()])!);
    const gone = follow(next, [])!;
    expect(gone.items[0]!.template!.change).toEqual({ kind: "removed" });
    expect(follow(gone, [])).toBeNull();
    expect(follow(gone, [quiz()])!.items[0]!.template!.change).toBeNull();
  });

  it("ticks an assignment off once it is handed in, and counts its points later", () => {
    const report = (more: Partial<CourseWork> = {}) =>
      quiz({ kind: "assignment", questions: 0, points: 10, ...more });
    const next = follow(course, [report()])!;
    expect(next.items).toMatchObject([{ kind: "exercise", progress: null }]);
    const handed = { tries: 1, handedIn: at("2027-03-22", 14, 0) };
    const done = follow(next, [report(handed)])!;
    expect(done.items[0]!.done).toBe("2027-03-22");
    expect(done.topics[0]!.checks).toEqual([]);
    expect(follow(done, [report(handed)])).toBeNull();
    // The student works on it again: it stays open.
    const open = { ...done, items: done.items.map((one) => ({ ...one, done: null })) };
    expect(follow(open, [report(handed)])).toBeNull();
    // Given back on the day it was handed in.
    const last = { right: 9, of: 10, at: at("2027-03-22", 18, 0) };
    const back = follow(open, [report({ ...handed, best: last, last })])!;
    expect(back.items[0]!.done).toBeNull();
    expect(back.topics[0]!.checks).toMatchObject([{ score: { done: 9, total: 10 } }]);
    expect(follow(back, [report({ ...handed, last })])).toBeNull();
  });

  it("counts a result once, as done and as a check of the topic", () => {
    const next = follow(course, [quiz()])!;
    const last = { right: 7, of: 9, at: at("2027-03-22", 14, 0) };
    const done = follow(next, [quiz({ tries: 1, best: last, last })])!;
    expect(done.items[0]!.done).toBe("2027-03-22");
    expect(done.topics[0]!.checks).toEqual([
      {
        on: "2027-03-22",
        source: "Regression - week 6",
        score: { done: 7, total: 9 },
        rating: null,
        note: "",
      },
    ]);
    expect(follow(done, [quiz({ last })])).toBeNull();
    const again = { right: 9, of: 9, at: at("2027-03-25", 9, 0) };
    expect(follow(done, [quiz({ last: again })])!.topics[0]!.checks).toHaveLength(2);
    // Without a due date the result still counts.
    const topicOnly = quiz({
      due: null,
      last,
      topic: { id: "", title: "regression Assumptions" },
    });
    expect(follow(course, [topicOnly])).toMatchObject({
      items: [],
      topics: [{ checks: [{ on: "2027-03-22" }] }],
    });
  });

  it("stays out of a template made from the course", () => {
    const next = follow(course, [quiz()])!;
    const shared = templateCourse(next);
    expect(shared.items).toEqual([]);
    expect(writeCourse(shared)).not.toContain("quizzes:");
  });
});
