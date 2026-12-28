import { beforeEach, describe, expect, it } from "vitest";
import { degreeChoices, OTHER, planName, yearChoices } from "./degrees";
import {
  courseFiles,
  firstStudies,
  nameOf,
  readSetupNext,
  todayIn,
  writeSetupNext,
  yearFiles,
  yearOf,
  type Studies,
} from "./setup";
import { readCourse, readDegree } from "./year";

const labels = (choices: Array<{ label: string }>) => choices.map(({ label }) => label);

const studies: Studies = {
  ...firstStudies(() => []),
  degree: "Bachelor of Science",
  subject: " Psychology ",
  year: "2",
  starts: "2026-09-01",
  ends: "2027-07-04",
  periods: [
    { name: "Semester 2", starts: "2027-02-01", ends: "2027-07-04" },
    { name: "Semester 1", starts: "2026-09-01", ends: "2027-01-31" },
  ],
};

describe("degrees and years", () => {
  it("ends the list of degrees with Other", () => {
    const choices = degreeChoices();
    expect(choices[0]).toMatchObject({ label: "Bachelor of Arts", note: "BA" });
    expect(choices.at(-1)).toMatchObject({ value: OTHER, pinned: true });
  });

  it("gives a degree its years, two extra ones and a name of one's own", () => {
    expect(labels(yearChoices("Master of Arts"))).toEqual([
      "Year 1",
      "Year 2",
      "Year 3",
      "Year 4",
      "Another name…",
    ]);
    expect(yearChoices("Master of Arts")[2]?.heading).toBe("Extra years");
    expect(yearChoices("")).toHaveLength(7);
  });

  it("keeps a year that was chosen before a shorter degree", () => {
    expect(labels(yearChoices("Master of Arts", "6"))).toContain("Year 6");
  });

  it("names the study plan after the subject and degree", () => {
    expect(planName("Psychology", "Bachelor of Science")).toBe("Psychology BSc");
    expect(planName("Law", "Pre-master")).toBe("Pre-master in Law");
    expect(planName("Law", "")).toBe("Law");
    expect(planName("", "Doctor of Medicine")).toBe("Doctor of Medicine");
  });
});

describe("setting up a study plan", () => {
  const year = yearOf(studies);

  it("makes the year with its periods in order", () => {
    expect(nameOf(studies)).toBe("Psychology BSc");
    expect(year).toMatchObject({ folder: "Year 2", name: "Year 2" });
    expect(year.periods.map(({ name }) => name)).toEqual(["Semester 1", "Semester 2"]);
    expect(yearOf({ ...studies, year: OTHER, ownYear: "Exchange year" }).name).toBe(
      "Exchange year",
    );
  });

  it("says where today is in the year", () => {
    expect(todayIn(year, "2027-02-09")).toBe("Today is in week 2 of Semester 2.");
    expect(todayIn(year, "2026-08-01")).toBe("This year hasn't started yet.");
    expect(todayIn(year, "2027-08-01")).toBe("This year is over.");
    expect(todayIn({ ...year, periods: [] }, "2026-09-08")).toBe("Today is in week 2.");
  });

  it("adds the courses and keeps the calendar connected", () => {
    const files = yearFiles(year);
    const made = courseFiles(
      files,
      year,
      {
        add: [{ title: "Statistics", periods: null, label: "PSY4012 Statistics" }],
        events: [],
        link: "https://canvas.example.edu/feeds/calendars/user_abc.ics",
        skip: ["Study association"],
      },
      "2027-02-09",
    );
    expect(readDegree(made["degree.md"])).toMatchObject({
      calendar: "https://canvas.example.edu/feeds/calendars/user_abc.ics",
      skip: ["Study association"],
    });
    const path = "Year 2/Statistics.md";
    expect(readCourse(path, made[path] ?? "")).toMatchObject({ title: "Statistics" });
  });

  it("changes no settings without a calendar", () => {
    const made = courseFiles(
      yearFiles(year),
      year,
      {
        add: [{ title: "Statistics", periods: null, label: "" }],
        events: [],
        link: "",
        skip: [],
      },
      "2027-02-09",
    );
    expect(Object.keys(made)).toEqual(["Year 2/Statistics.md"]);
  });
});

describe("what is next", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
        removeItem: (key: string) => void kept.delete(key),
      },
    });
  });

  it("remembers it for one study plan until it is done", () => {
    writeSetupNext("a", "courses");
    expect(readSetupNext("a")).toBe("courses");
    expect(readSetupNext("b")).toBeNull();
    writeSetupNext("a", null);
    expect(readSetupNext("a")).toBeNull();
  });
});
