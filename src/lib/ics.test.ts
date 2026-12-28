import { describe, expect, it } from "vitest";
import { isCalendarFile, kindOf, readCalendar, repeatsOf } from "./ics";
import { addRows, chosenCount, importRows } from "./syllabus";
import { newCourse, readCourse, writeCourse, type Course } from "./year";

const year = { starts: "2027-02-01", ends: "2027-06-20" };

const calendar = (...events: string[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "X-WR-CALNAME:PSY4012 Statistics with R",
    ...events.flatMap((event) => ["BEGIN:VEVENT", ...event.split("\n"), "END:VEVENT"]),
    "END:VCALENDAR",
  ].join("\r\n");

describe("calendars", () => {
  it("knows a calendar by its name or its first line", () => {
    expect(isCalendarFile("course.ics", "")).toBe(true);
    expect(isCalendarFile("export", "\uFEFFBEGIN:VCALENDAR\r\n")).toBe(true);
    expect(isCalendarFile("guide.pdf", "%PDF-1.7")).toBe(false);
  });

  it("tells exams, hand-ins, presentations, readings and lectures apart", () => {
    expect(kindOf("Midterm exam", "", false)).toEqual({
      kind: "deadline",
      deadline: "exam",
    });
    expect(kindOf("Tentamen Statistiek", "", true)).toEqual({
      kind: "deadline",
      deadline: "exam",
    });
    expect(kindOf("Essay due", "", true)).toEqual({
      kind: "deadline",
      deadline: "hand-in",
    });
    expect(kindOf("Group presentation", "", false)).toEqual({
      kind: "deadline",
      deadline: "presentation",
    });
    expect(kindOf("Read chapter 3", "", true)).toEqual({ kind: "reading" });
    expect(kindOf("Übung 4", "", false)).toEqual({ kind: "lecture" });
    // "Final" and "paper" name classes too.
    expect(kindOf("Final lecture", "", false)).toEqual({ kind: "lecture" });
    expect(kindOf("Lab report 2", "", true)).toEqual({
      kind: "deadline",
      deadline: "hand-in",
    });
    expect(kindOf("Lab 2", "", false)).toEqual({ kind: "lecture" });
    expect(kindOf("Paper seminar", "", false)).toEqual({ kind: "lecture" });
    expect(kindOf("Final", "", false)).toEqual({ kind: "deadline", deadline: "exam" });
    // Nothing to go by: a time is a class, a whole day something due.
    expect(kindOf("PSY4012", "", false)).toEqual({ kind: "lecture" });
    expect(kindOf("PSY4012", "", true)).toEqual({
      kind: "deadline",
      deadline: "hand-in",
    });
  });

  it("repeats daily and weekly rules", () => {
    expect(repeatsOf("2027-02-01", "FREQ=WEEKLY;COUNT=3", "2027-06-20")).toEqual([
      "2027-02-01",
      "2027-02-08",
      "2027-02-15",
    ]);
    expect(
      repeatsOf(
        "2027-02-01",
        "FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270212T235959Z",
        "2027-06-20",
      ),
    ).toEqual(["2027-02-01", "2027-02-04", "2027-02-08", "2027-02-11"]);
    expect(
      repeatsOf("2027-02-01", "FREQ=WEEKLY;INTERVAL=2;COUNT=2", "2027-06-20"),
    ).toEqual(["2027-02-01", "2027-02-15"]);
    expect(repeatsOf("2027-02-01", "FREQ=DAILY;COUNT=2", "2027-06-20")).toEqual([
      "2027-02-01",
      "2027-02-02",
    ]);
    expect(repeatsOf("2027-02-01", "FREQ=MONTHLY;COUNT=4", "2027-06-20")).toEqual([
      "2027-02-01",
    ]);
  });

  it("reads a calendar as deadlines, readings and numbered lectures", () => {
    const syllabus = readCalendar(
      calendar(
        [
          "UID:lecture",
          "SUMMARY:Statistics lecture",
          "DTSTART;TZID=Europe/Amsterdam:20270201T110000",
          "DTEND;TZID=Europe/Amsterdam:20270201T124500",
          "LOCATION:Room 2.14\\, Langeveld",
          "RRULE:FREQ=WEEKLY;COUNT=4",
          "EXDATE;TZID=Europe/Amsterdam:20270215T110000",
          "BEGIN:VALARM",
          "SUMMARY:Reminder",
          "TRIGGER:-PT15M",
          "END:VALARM",
        ].join("\n"),
        // The repeat of 8 February moved to the afternoon.
        [
          "UID:lecture",
          "RECURRENCE-ID;TZID=Europe/Amsterdam:20270208T110000",
          "SUMMARY:Statistics lecture",
          "DTSTART;TZID=Europe/Amsterdam:20270208T150000",
        ].join("\n"),
        ["UID:midterm", "SUMMARY:Midterm exam", "DTSTART;VALUE=DATE:20270329"].join(
          "\n",
        ),
        [
          "UID:essay",
          "SUMMARY:Essay 1",
          "DESCRIPTION:Hand in on the\\n platform",
          "DTSTART:20270312T225900Z",
        ].join("\n"),
        [
          "UID:read",
          "SUMMARY:Read Field ch",
          " apter 8",
          "DTSTART;VALUE=DATE:20270203",
        ].join("\n"),
        ["UID:gone", "SUMMARY:Lab", "STATUS:CANCELLED", "DTSTART:20270205T090000"].join(
          "\n",
        ),
        ["UID:later", "SUMMARY:Resit", "DTSTART;VALUE=DATE:20270805"].join("\n"),
      ),
      year,
    );
    expect(syllabus.course.title).toBe("PSY4012 Statistics with R");
    expect(syllabus.deadlines.map((one) => [one.title, one.kind, one.on])).toEqual([
      // A time in UTC is read on the computer's clock.
      ["Essay 1", "hand-in", syllabus.deadlines[0].on],
      ["Midterm exam", "exam", "2027-03-29"],
    ]);
    expect(syllabus.deadlines[0].on).toMatch(/^2027-03-1[23]$/);
    expect(syllabus.readings).toEqual([
      {
        title: "Read Field chapter 8",
        on: "2027-02-03",
        time: "",
        unsure: false,
        when: "",
        pages: 0,
        doi: "",
        isbn: "",
      },
    ]);
    expect(
      syllabus.lectures.map((one) => [one.title, one.on, one.time, one.where]),
    ).toEqual([
      ["Statistics lecture 1", "2027-02-01", "11:00", "Room 2.14, Langeveld"],
      ["Statistics lecture 2", "2027-02-08", "15:00", ""],
      ["Statistics lecture 3", "2027-02-22", "11:00", "Room 2.14, Langeveld"],
    ]);
  });
});

describe("the review of an import", () => {
  const syllabus = readCalendar(
    calendar(
      ["SUMMARY:Midterm exam", "DTSTART;VALUE=DATE:20270329"].join("\n"),
      ["SUMMARY:Statistics lecture 1", "DTSTART:20270201T110000"].join("\n"),
    ),
    year,
  );
  const withTopics = {
    ...syllabus,
    deadlines: [
      ...syllabus.deadlines,
      {
        title: "Lab presentation",
        on: "2027-04-19",
        time: "",
        unsure: true,
        when: "Week 12, date to confirm",
        kind: "presentation" as const,
        weight: "Pass or fail",
      },
      {
        title: "Poster",
        on: "",
        time: "",
        unsure: true,
        when: "End of term",
        kind: "hand-in" as const,
        weight: "",
      },
    ],
    topics: [{ title: "Regression assumptions", lecture: "5" }],
  };

  it("ticks what's new and has a day, and leaves what the course has", () => {
    let course: Course = newCourse(
      "2027/Statistics with R.md",
      "Statistics with R",
      "blue",
    );
    course = {
      ...course,
      topics: [{ ...addRows(course, importRows(withTopics, null)).topics[0] }],
    };
    const rows = importRows(withTopics, course);
    expect(rows.map((row) => [row.title, row.include, row.known])).toEqual([
      ["Midterm exam", true, false],
      ["Lab presentation", true, false],
      ["Poster", false, false],
      ["Statistics lecture 1", true, false],
      ["Regression assumptions", false, true],
    ]);
    expect(chosenCount(rows)).toBe(3);
    // A day for the poster ticks it, and it is no longer a guess.
    const poster = importRows(withTopics, course, { d2: { on: "2027-06-01" } })[2];
    expect(poster).toMatchObject({ on: "2027-06-01", unsure: false, include: true });
  });

  it("adds the ticked rows to the course, as the file writes them", () => {
    const course = newCourse("2027/Statistics with R.md", "Statistics with R", "blue");
    const rows = importRows(withTopics, null, { l0: { include: false } });
    const added = readCourse(course.path, writeCourse(addRows(course, rows)));
    expect(
      added.deadlines.map((one) => [one.title, one.kind, one.due, one.weight]),
    ).toEqual([
      ["Midterm exam", "exam", "2027-03-29", ""],
      ["Lab presentation", "presentation", "2027-04-19", "Pass or fail"],
    ]);
    expect(added.deadlines[1].notes).toBe(
      "The day is a guess: Week 12, date to confirm.",
    );
    expect(added.items).toEqual([]);
    expect(added.topics.map((one) => [one.title, one.lecture])).toEqual([
      ["Regression assumptions", "5"],
    ]);
  });
});
