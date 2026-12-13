import { describe, expect, it } from "vitest";
import type { WaypointTemplate } from "@scholarkit/contracts";
import {
  changesSince,
  courseCounts,
  handleOf,
  slugFits,
  slugFrom,
  templateFiles,
  templateOfCourse,
} from "./templates";
import { readCourse, writeCourse } from "./year";

const year =
  "---\ntitle: 2026–27\nstarts: 2026-09-01\nends: 2027-07-04\n---\n\n## Periods\n\n- Semester 1 · 2026-09-01 to 2027-01-31\n- Semester 2 · 2027-02-01 to 2027-07-04\n";
const course = (due: string) =>
  [
    "---\ntitle: Cognitive neuroscience\nperiods: Semester 2\n---\n",
    "## Deadlines\n",
    `### Lab report 1\n\n- Kind: hand-in\n- Due: ${due}\n- Weight: 15%\n- Grade: 7.5\n- Status: handed in\n`,
    "## Tracker\n",
    "### Gazzaniga, ch. 1\n\n- Kind: reading\n- On: 2027-02-03\n- DOI: 10.1000/x\n",
  ].join("\n");
const pages = (due = "2027-02-26 17:00") => ({
  "degree.md": "---\nwaypoint: 1\n---\n",
  "2026–27/year.md": year,
  "2026–27/Cognitive neuroscience.md": course(due),
});
const details = {
  name: "Cog neuro",
  for: "",
  by: "@a-jansen",
  version: 1,
  includeNotes: false,
};

describe("templates", () => {
  it("makes addresses from names", () => {
    expect(slugFrom("Cognitive neuroscience")).toBe("cognitive-neuroscience");
    expect(slugFrom("Ökonomie I")).toBe("okonomie-i");
    expect(slugFrom("AI")).toBe("");
    expect(slugFits("cog-neuro")).toBe(true);
    expect(slugFits("-cog")).toBe(false);
    expect(slugFits("Cog")).toBe(false);
    expect(handleOf("https://scholark.it/@a-jansen/")).toBe("@a-jansen");
  });

  it("publishes the courses without grades or statuses, and ids the teacher's entries", () => {
    const made = templateFiles(pages(), ["2026–27/Cognitive neuroscience.md"], details);
    expect(Object.keys(made.files).sort()).toEqual([
      "2026–27/Cognitive neuroscience.md",
      "2026–27/year.md",
      "template.md",
    ]);
    const published = made.files["2026–27/Cognitive neuroscience.md"]!;
    expect(published).not.toContain("Grade:");
    expect(published).not.toContain("handed in");
    expect(made.own).toHaveLength(1);
    const own = made.own[0]!;
    expect(own.deadlines[0]?.template?.id).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(own.deadlines[0]?.grade).toBe("7.5");
  });

  it("lists what changed since the published version", () => {
    const first = templateFiles(
      pages(),
      ["2026–27/Cognitive neuroscience.md"],
      details,
    );
    // The teacher's course, with its ids, then moved a week.
    const own = first.own[0]!;
    const moved = {
      ...pages(),
      [own.path]: writeCourse(own).replace("2027-02-26 17:00", "2027-03-05 17:00"),
    };
    const next = templateFiles(moved, [own.path], { ...details, version: 2 });
    const changes = changesSince(first.files, next.files);
    expect(changes).toEqual([
      expect.objectContaining({
        kind: "deadline",
        title: "Lab report 1",
        change: "moved",
        from: { day: "2027-02-26", time: "17:00" },
        to: { day: "2027-03-05", time: "17:00" },
      }),
    ]);
  });

  it("counts what a course holds", () => {
    const counted = courseCounts(
      readCourse("2026–27/Cognitive neuroscience.md", course("2027-02-26")),
    );
    expect(counted).toMatchObject({ deadlines: 1, readings: 1, found: 1, topics: 0 });
  });

  it("finds the template a course is in", () => {
    const template = {
      id: "t1",
      project: "p1",
      courses: ["2026–27/Cognitive neuroscience.md"],
    } as WaypointTemplate;
    expect(
      templateOfCourse([template], "p1", "2026–27/Cognitive neuroscience.md"),
    ).toBe(template);
    expect(
      templateOfCourse([template], "p2", "2026–27/Cognitive neuroscience.md"),
    ).toBe(null);
  });
});
