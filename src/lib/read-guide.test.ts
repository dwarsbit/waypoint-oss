import { describe, expect, it } from "vitest";
import type { Syllabus } from "@scholarkit/contracts";
import { guideFound, guideTask } from "./read-guide";
import type { Year } from "./year";

const syllabus = (found: Partial<Syllabus>): Syllabus => ({
  course: { title: "Statistics", code: "", credits: null },
  deadlines: [],
  readings: [],
  lectures: [],
  topics: [],
  ...found,
});
const year = {
  folder: "Year 2",
  starts: "2026-09-01",
  ends: "2027-07-02",
  periods: [],
} as unknown as Year;

const task = guideTask(
  { project: "p1" },
  { source: { kind: "link", url: "https://example.org/guide" }, name: "example.org" },
  year,
  "2026-12-28",
);
const done = (body: Record<string, unknown>) => ({
  data: task.data ?? {},
  answers: [{ body }],
});

describe("reading a guide in the background", () => {
  it("sends the guide with its year, and keeps only where it goes", () => {
    expect(task.work).toMatchObject({
      kind: "route",
      route: "/api/waypoint/import",
      body: { context: { today: "2026-12-28", starts: "2026-09-01" } },
    });
    expect(task.data).toEqual({ kind: "link", name: "example.org", year: "Year 2" });
  });

  it("opens what was found in the year it was read for", () => {
    const found = syllabus({ topics: [{ title: "t-tests", lecture: "" }] });
    const opened = guideFound(done({ kind: "syllabus", syllabus: found, pages: 3 }), [
      { ...year, folder: "Year 1" },
      year,
    ]);
    expect(opened.year).toBe(year);
    expect(opened.found.syllabus).toBe(found);
    expect(opened.found.source.detail).toBe("3 pages");
  });

  it("says why there is nothing to check", () => {
    const empty = done({ kind: "syllabus", syllabus: syllabus({}), pages: 3 });
    expect(() => guideFound(empty, [year])).toThrow("no deadlines");
    expect(() => guideFound(empty, [])).toThrow("is gone");
    expect(() => guideFound({ ...empty, answers: [] }, [year])).toThrow("wasn't read");
  });
});
