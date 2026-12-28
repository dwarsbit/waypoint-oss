import { describe, expect, it } from "vitest";
import { courseTitle, coursesToAdd, findCourses, typedCourses } from "./find-courses";
import { platformEvents } from "./ics";
import { syncPlatform } from "./platform";
import { readCourse, writeCourse, type Year } from "./year";

const year: Year = {
  folder: "Year 2",
  name: "Year 2",
  starts: "2026-09-01",
  ends: "2027-07-04",
  periods: [
    { name: "Semester 1", starts: "2026-09-01", ends: "2027-01-31" },
    { name: "Semester 2", starts: "2027-02-01", ends: "2027-07-04" },
  ],
};

const calendar = (...events: string[]) =>
  [
    "BEGIN:VCALENDAR",
    ...events.flatMap((event, n) => [
      "BEGIN:VEVENT",
      `UID:event-${n}`,
      ...event.split("\n"),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");

const canvas = calendar(
  "SUMMARY:Problem set 4 [PSY4012 Statistics with R]\nDTSTART;VALUE=DATE:20270318",
  "SUMMARY:Midterm exam [PSY4012 Statistics with R]\nDTSTART:20270329T090000",
  "SUMMARY:Essay 2 [2026-2027 PHIL201 Philosophy of mind (S2)]\nDTSTART;VALUE=DATE:20270401",
  "SUMMARY:Portfolio 1 [Study skills]\nDTSTART;VALUE=DATE:20261113",
  "SUMMARY:Portfolio 2 [Study skills]\nDTSTART;VALUE=DATE:20270402",
  "SUMMARY:Board games [Study association]\nDTSTART:20270410T190000",
);

const moodle = calendar(
  "SUMMARY:Essay 2 is due\nCATEGORIES:PHIL201-2027\nDTSTART:20270401T120000",
  "SUMMARY:Quiz 2 closes\nCATEGORIES:PSY4012\nDTSTART:20270427T110000",
  "SUMMARY:Lecture\nCATEGORIES:PSY4012\nDTSTART:20270201T090000\nRRULE:FREQ=WEEKLY;COUNT=6",
  "SUMMARY:Dentist\nDTSTART:20270301T090000",
);

const brightspace = calendar(
  "SUMMARY:Research report - Due\nLOCATION:Research methods II 2026-2027\nDTSTART:20270521T170000",
  "SUMMARY:Seminar 1\nLOCATION:Developmental psychology 2026-2027\nDTSTART:20270312T110000",
);

const found = (text: string, platform: string | null = null) =>
  findCourses(platformEvents(text, year, platform), year);

describe("finding courses", () => {
  it("takes code, year and term out of a name", () => {
    expect(courseTitle("2026-2027 PSY4012 Statistics with R (S2)")).toBe(
      "Statistics with R",
    );
    expect(courseTitle("PHIL-201: Philosophy of mind")).toBe("Philosophy of mind");
    expect(courseTitle("Calculus - Fall 2026")).toBe("Calculus");
    // A code alone stays: it is all there is.
    expect(courseTitle("PSY4012")).toBe("PSY4012");
    expect(courseTitle("Études françaises")).toBe("Études françaises");
  });

  it("finds a Canvas calendar's courses, with their periods and counts", () => {
    expect(found(canvas)).toEqual([
      {
        label: "PSY4012 Statistics with R",
        title: "Statistics with R",
        code: "PSY4012",
        periods: { from: "Semester 2", to: "Semester 2" },
        deadlines: 2,
        items: 0,
        likely: true,
      },
      {
        label: "Study skills",
        title: "Study skills",
        code: "",
        periods: null,
        deadlines: 2,
        items: 0,
        likely: true,
      },
      {
        label: "2026-2027 PHIL201 Philosophy of mind (S2)",
        title: "Philosophy of mind",
        code: "PHIL201",
        periods: { from: "Semester 2", to: "Semester 2" },
        deadlines: 1,
        items: 0,
        likely: true,
      },
      // One evening, no code and nothing due: probably not a course.
      {
        label: "Study association",
        title: "Study association",
        code: "",
        periods: { from: "Semester 2", to: "Semester 2" },
        deadlines: 0,
        items: 1,
        likely: false,
      },
    ]);
  });

  it("finds a Moodle calendar's codes, and leaves what names no course", () => {
    expect(
      found(moodle).map(({ title, deadlines, items }) => [title, deadlines, items]),
    ).toEqual([
      ["PSY4012", 1, 6],
      ["PHIL201-2027", 1, 0],
    ]);
  });

  it("reads Brightspace's courses from the place, also where nothing is due", () => {
    expect(
      found(brightspace, "Brightspace").map(({ title, likely }) => [title, likely]),
    ).toEqual([
      ["Research methods II", true],
      ["Developmental psychology", false],
    ]);
    // Elsewhere a seminar's place is a room.
    expect(found(brightspace).map(({ title }) => title)).toEqual([
      "Research methods II",
    ]);
    const [seminar] = platformEvents(brightspace, year);
    expect(seminar.where).toBe("Developmental psychology 2026-2027");
  });

  it("keeps apart two groups of one course", () => {
    expect(
      found(
        calendar(
          "SUMMARY:Test [MATH101 Calculus (Lecture)]\nDTSTART;VALUE=DATE:20270318",
          "SUMMARY:Report [MATH101 Calculus (Lab)]\nDTSTART;VALUE=DATE:20270319",
        ),
      ).map(({ title }) => title),
    ).toEqual(["MATH101 Calculus (Lab)", "MATH101 Calculus (Lecture)"]);
  });

  it("finds nothing in a calendar without course names, or of another year", () => {
    expect(found(calendar("SUMMARY:Essay 2\nDTSTART:20270401T120000"))).toEqual([]);
    expect(
      found(calendar("SUMMARY:Essay 2 [Logic]\nDTSTART;VALUE=DATE:20250401")),
    ).toEqual([]);
  });
});

describe("adding the found courses", () => {
  const events = platformEvents(canvas, year);
  const today = "2027-03-20";
  const taken = { "degree.md": "", "Year 2/year.md": "" };
  const add = findCourses(events, year)
    .filter((one) => one.likely)
    .map(({ label, title, periods }) => ({ label, title, periods }));

  it("fills each course with its events, without New marks", () => {
    const courses = coursesToAdd({ add, events, year, taken, today });
    expect(
      courses.map(({ path, color, deadlines }) => [path, color, deadlines.length]),
    ).toEqual([
      ["Year 2/Statistics with R.md", "blue", 2],
      ["Year 2/Study skills.md", "violet", 2],
      ["Year 2/Philosophy of mind.md", "pink", 1],
    ]);
    // Over before today: handed in. Still to come: not started.
    expect(courses[0].deadlines.map(({ status }) => status)).toEqual([
      "handed-in",
      "not-started",
    ]);
    expect(
      courses[0].deadlines.every(({ calendar: ref }) => ref?.id && !ref.change),
    ).toBe(true);
  });

  it("leaves nothing for the first check to change, also after a new name", () => {
    const renamed = add.map((one, n) => (n === 0 ? { ...one, title: "Stats" } : one));
    const courses = coursesToAdd({ add: renamed, events, year, taken, today }).map(
      (course) => readCourse(course.path, writeCourse(course)),
    );
    const again = syncPlatform({
      years: [year],
      courses,
      events,
      today,
      skip: ["Study association"],
    });
    expect(again).toMatchObject({ added: 0, moved: 0, removed: 0, unplaced: [] });
  });

  it("marks lectures that were as done", () => {
    const lectures = platformEvents(moodle, year);
    const [course] = coursesToAdd({
      add: [{ title: "Statistics", label: "PSY4012", periods: null }],
      events: lectures,
      year,
      taken,
      today: "2027-02-16",
    });
    expect(course.items.map(({ done }) => done)).toEqual([
      "2027-02-01",
      "2027-02-08",
      "2027-02-15",
      null,
      null,
      null,
    ]);
  });

  it("gives typed courses their own file and color, next to what is there", () => {
    const courses = coursesToAdd({
      add: ["Logic", "Ethics"].map((title) => ({ title, label: "", periods: null })),
      events: [],
      year,
      taken: { ...taken, "Year 2/Logic.md": "" },
      today,
    });
    expect(courses.map(({ path, color }) => [path, color])).toEqual([
      ["Year 2/Logic 2.md", "violet"],
      ["Year 2/Ethics.md", "pink"],
    ]);
  });

  it("reads typed names, one a line", () => {
    expect(typedCourses(" Logic \n\n- Ethics\n• Logic\nHistory  of art")).toEqual([
      "Logic",
      "Ethics",
      "History of art",
    ]);
  });
});
