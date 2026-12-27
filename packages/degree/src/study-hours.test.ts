import { describe, expect, it } from "vitest";
import { hoursOf, readStudy, withWeek, writeStudy } from "./study-hours";

const TODAY = "2027-03-16";
const SOURCE = `---
waypoint: 1
calendar: https://canvas.example.edu/feed.ics
study hours: Mon 2 h, Tue 1 h 30 min, Sun 45 min
study reviews: off
study hours 2027-03-15: Mon 0, Sat 1 h
study wishes 2027-03-15: "no reading on Fri", "Essay 2 first"
---

Mine.
`;

describe("the study hours in degree.md", () => {
  it("reads a normal week and what one week does differently", () => {
    const study = readStudy(SOURCE);
    expect(study.hours).toEqual([120, 90, 0, 0, 0, 0, 45]);
    expect(study.reviews).toBe(false);
    expect(hoursOf(study, "2027-03-15")).toEqual([0, 90, 0, 0, 0, 60, 45]);
    expect(hoursOf(study, "2027-03-22")).toEqual([120, 90, 0, 0, 0, 0, 45]);
    expect(study.weeks["2027-03-15"].wishes).toEqual([
      { kind: "avoid", what: "reading", weekday: 4 },
      { kind: "first", what: "Essay 2" },
    ]);
  });

  it("writes what it read, and keeps the rest of the file", () => {
    expect(writeStudy(SOURCE, readStudy(SOURCE), TODAY)).toBe(SOURCE);
  });

  it("has no hours until they are set, and reviews by default", () => {
    const study = readStudy("---\nwaypoint: 1\n---\n");
    expect(study).toEqual({ hours: null, reviews: true, weeks: {} });
    const none = { ...study, hours: [0, 0, 0, 0, 0, 0, 0] };
    expect(readStudy(writeStudy(undefined, none, TODAY)).hours).toEqual(none.hours);
  });

  it("drops days as in a normal week, and weeks of more than a month ago", () => {
    const study = readStudy(SOURCE);
    const same = withWeek(study, "2027-03-15", () => ({
      hours: { 0: 120, 5: 0 },
      wishes: [],
    }));
    expect(same.weeks).toEqual({});
    expect(readStudy(writeStudy(SOURCE, study, "2027-06-01")).weeks).toEqual({});
  });
});
