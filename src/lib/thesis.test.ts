import { describe, expect, it } from "vitest";
import type { ProjectProgress } from "@scholarkit/contracts";
import { newWords } from "./documents";
import {
  addMeetings,
  firstChapters,
  idAfter,
  monthsIn,
  moveMeeting,
  rhythmOf,
  setUpThesis,
  shareWords,
  spanOf,
  thesesIn,
  withChapter,
  withMeetingIds,
  withoutMeeting,
  type ThesisCourse,
  meetingDays,
} from "./thesis";
import { newCourse, readCourse, writeCourse, type Year } from "./year";

const draft = {
  starts: "2027-02-01",
  due: "2027-06-18",
  handIn: "Thesis",
  supervisor: "Dr. Bakker",
  reads: 7,
  kind: "own-data" as const,
  wordsAnHour: null,
  revise: null,
  spare: null,
  away: [],
  chapters: firstChapters("own-data"),
};
const thesis = setUpThesis(
  newCourse("Year 3/Thesis.md", "Thesis", "blue"),
  draft,
  "2027-02-01",
).course;
/** A course as it is after it is saved and opened again. */
const saved = (course: ThesisCourse) =>
  readCourse(course.path, writeCourse(course)) as ThesisCourse;
const days = (course: ThesisCourse) => course.thesis.meetings.map(({ day }) => day);
const when = { time: "14:00", with: "", where: "Room C3.08" };

describe("a thesis's words", () => {
  it("shares a new total over the chapters, in hundreds", () => {
    const chapters = shareWords(firstChapters("chapters"), 20_000);
    expect(chapters.reduce((sum, { words }) => sum + words, 0)).toBe(20_000);
    for (const { words } of chapters) expect(words % 100).toBe(0);
  });

  it("takes the words of the page a chapter is written in", () => {
    const [first, second] = thesis.thesis.chapters;
    const written = saved(
      withChapter(
        withChapter(thesis, first.id, (one) => ({
          ...one,
          written: 100,
          document: { app: "cursive", project: "P", file: "a", path: "Theory.md" },
        })),
        second.id,
        (one) => ({
          ...one,
          document: { app: "cursive", project: "gone", file: "b", path: "M.md" },
        }),
      ),
    );
    const found = (words: number): Map<string, ProjectProgress> =>
      new Map([
        [
          "P",
          {
            id: "P",
            state: "found",
            app: "cursive",
            name: "Thesis",
            words: 900,
            edited: "2027-03-01T00:00:00Z",
            files: [{ id: "a", path: "Theory.md", words }],
          },
        ],
        ["gone", { id: "gone", state: "missing" }],
      ]);
    expect(newWords([written], found(400))).toEqual([
      { path: thesis.path, words: new Map([[first.id, 400]]) },
    ]);
    // Nothing to write when the file says so already.
    expect(newWords([written], found(100))).toEqual([]);
  });
});

describe("meetings", () => {
  const every = addMeetings(thesis, { day: "2027-02-04", ...when }, 2);

  it("repeats one until the thesis is handed in", () => {
    expect(days(every).slice(0, 3)).toEqual(["2027-02-04", "2027-02-18", "2027-03-04"]);
    expect(days(every).at(-1)).toBe("2027-06-10");
    expect(rhythmOf(every.thesis, every.thesis.meetings[3].id)).toBe(2);
    expect(days(addMeetings(thesis, { day: "2027-02-04", ...when }, null))).toEqual([
      "2027-02-04",
    ]);
    expect(saved(every).thesis.meetings).toEqual(every.thesis.meetings);
  });

  it("leaves out the days the supervisor is away", () => {
    const away = {
      ...thesis,
      thesis: {
        ...thesis.thesis,
        away: [{ starts: "2027-02-15", ends: "2027-02-26" }],
      },
    };
    expect(meetingDays(away, "2027-02-04", 2).away).toEqual(["2027-02-18"]);
    expect(
      days(addMeetings(away, { day: "2027-02-04", ...when }, 2)).slice(0, 3),
    ).toEqual(["2027-02-04", "2027-03-04", "2027-03-18"]);
  });

  it("moves one, or the later ones by as many days", () => {
    const { id } = every.thesis.meetings[1];
    const to = { day: "2027-03-08", ...when, time: "10:00" };
    const one = moveMeeting(every, id, to, false);
    // It comes after the third now, and keeps its id until the file is written.
    expect(days(one).slice(0, 4)).toEqual([
      "2027-02-04",
      "2027-03-04",
      "2027-03-08",
      "2027-03-18",
    ]);
    const { meetings } = one.thesis;
    expect(idAfter(meetings, withMeetingIds(meetings), id)).toBe("2027-03-08 10:00");
    expect(saved(one).thesis.meetings[2]).toMatchObject({ id: "2027-03-08 10:00" });

    const all = moveMeeting(every, id, { ...to, day: "2027-02-19" }, true);
    expect(days(all).slice(0, 3)).toEqual(["2027-02-04", "2027-02-19", "2027-03-05"]);
    expect(all.thesis.meetings[2].time).toBe("10:00");
    expect(all.thesis.meetings[0].time).toBe("14:00");
  });

  it("deletes one, or the later ones too", () => {
    const { id } = every.thesis.meetings[1];
    expect(days(withoutMeeting(every, id, false))).not.toContain("2027-02-18");
    expect(days(withoutMeeting(every, id, false))).toHaveLength(days(every).length - 1);
    expect(days(withoutMeeting(every, id, true))).toEqual(["2027-02-04"]);
  });
});

describe("the timeline", () => {
  it("runs from the start to a little after the last day", () => {
    const { starts, ends } = spanOf(thesis, thesis.deadlines);
    expect(starts).toBe("2027-02-01");
    expect(ends > "2027-06-18" && ends < "2027-07-01").toBe(true);
    expect(monthsIn({ starts, ends })).toEqual([
      "2027-02-01",
      "2027-03-01",
      "2027-04-01",
      "2027-05-01",
      "2027-06-01",
    ]);
    // Three years show every fourth month, so the names keep their room.
    expect(monthsIn({ starts: "2027-02-10", ends: "2030-02-01" })).toHaveLength(9);
  });

  it("finds the year's thesis, also one from the year before that still runs", () => {
    const year = (folder: string, starts: string, ends: string): Year => ({
      folder,
      name: folder,
      starts,
      ends,
      periods: [],
    });
    const other = newCourse("Year 3/Logic.md", "Logic", "green");
    const all = [thesis, other];
    expect(thesesIn(all, year("Year 3", "2026-09-01", "2027-06-30"))).toEqual([thesis]);
    expect(thesesIn(all, year("Year 4", "2027-06-01", "2028-06-30"))).toEqual([thesis]);
    expect(thesesIn(all, year("Year 5", "2028-09-01", "2029-06-30"))).toEqual([]);
  });
});
