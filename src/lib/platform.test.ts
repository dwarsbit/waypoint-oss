import { describe, expect, it } from "vitest";
import { cleanEventTitle, platformEvents } from "./ics";
import {
  courseOf,
  markSeen,
  platformName,
  syncPlatform,
  unseenChanges,
} from "./platform";
import {
  newCourse,
  readCourse,
  readDegree,
  writeCourse,
  writeDegree,
  type Course,
  type Year,
} from "./year";

const years: Year[] = [
  {
    folder: "Year 2",
    name: "Year 2",
    starts: "2027-02-01",
    ends: "2027-06-20",
    periods: [],
  },
];

const calendar = (...events: string[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...events.flatMap((event) => ["BEGIN:VEVENT", ...event.split("\n"), "END:VEVENT"]),
    "END:VCALENDAR",
  ].join("\r\n");

const essay = (day: string) =>
  `UID:essay-2@canvas\nSUMMARY:Essay 2 [Philosophy of mind]\nDTSTART;VALUE=DATE:${day}`;
const quiz =
  "UID:quiz-2@canvas\nSUMMARY:Quiz 2 [Statistics with R]\nDTSTART:20270427T090000";
const club =
  "UID:club@canvas\nSUMMARY:Board games [Study association]\nDTSTART:20270410T190000";
const lectures =
  "UID:lec@moodle\nSUMMARY:Lecture\nCATEGORIES:PSY4012\nDTSTART:20270201T090000\nRRULE:FREQ=WEEKLY;COUNT=3\nLOCATION:A0.21";

const courses = (): Course[] => [
  newCourse("Year 2/Philosophy of mind.md", "Philosophy of mind", "pink"),
  newCourse("Year 2/Statistics with R.md", "Statistics with R", "blue"),
];

/** A course as its file has it: written and read back, as the app keeps it. */
const reread = (course: Course) => readCourse(course.path, writeCourse(course));

describe("learning platform sync", () => {
  it("tells the platform by its link, and the course in an event's name", () => {
    expect(
      platformName("https://school.brightspace.com/d2l/le/calendar/feed/user/feed.ics"),
    ).toBe("Brightspace");
    expect(platformName("https://canvas.uni.edu/feeds/calendars/user_x.ics")).toBe(
      "Canvas",
    );
    expect(platformName("https://example.org/cal.ics")).toBeNull();
    expect(cleanEventTitle("Essay 2 [Philosophy of mind]")).toEqual({
      title: "Essay 2",
      labels: ["Philosophy of mind"],
    });
    expect(cleanEventTitle("PSY4012: Problem set 4 - Due")).toEqual({
      title: "Problem set 4",
      labels: ["PSY4012"],
    });
  });

  it("adds new events, marks moved ones and flags removed ones", () => {
    const events = platformEvents(calendar(essay("20270330"), quiz, club), years[0]);
    const first = syncPlatform({
      years,
      courses: courses(),
      events,
      today: "2027-03-01",
      skip: [],
    });
    expect(first.added).toBe(2);
    expect(first.unplaced).toEqual([
      { label: "Study association", count: 1, examples: ["Board games"] },
    ]);
    const philosophy = reread(first.courses.get("Year 2/Philosophy of mind.md")!);
    expect(philosophy.deadlines[0]).toMatchObject({
      title: "Essay 2",
      kind: "hand-in",
      due: "2027-03-30",
      calendar: { id: "essay-2@canvas", change: { kind: "new" } },
    });
    const statistics = reread(first.courses.get("Year 2/Statistics with R.md")!);
    expect(statistics.deadlines[0]).toMatchObject({ kind: "exam", time: "09:00" });

    // Seen, then the essay moves and the quiz is gone.
    const seen = [markSeen(philosophy)!, markSeen(statistics)!];
    expect(unseenChanges(seen).added).toBe(0);
    const second = syncPlatform({
      years,
      courses: seen,
      events: platformEvents(calendar(essay("20270401")), years[0]),
      today: "2027-03-01",
      skip: ["Study association"],
    });
    expect([second.added, second.moved, second.removed]).toEqual([0, 1, 1]);
    const moved = reread(second.courses.get("Year 2/Philosophy of mind.md")!);
    expect(moved.deadlines[0]).toMatchObject({
      due: "2027-04-01",
      calendar: { change: { kind: "moved", from: "2027-03-30", time: null } },
    });
    expect(writeCourse(moved)).toContain(
      "- Calendar: essay-2@canvas\n- Calendar change: moved from 2027-03-30\n",
    );
    const gone = reread(second.courses.get("Year 2/Statistics with R.md")!);
    expect(gone.deadlines).toHaveLength(1);
    expect(gone.deadlines[0].calendar?.change).toEqual({ kind: "removed" });
    // Seen, it stays marked as removed, and isn't counted again.
    const goneSeen = reread(markSeen(gone)!);
    expect(goneSeen.deadlines[0].calendar?.change).toEqual({
      kind: "removed",
      seen: true,
    });
    expect(unseenChanges([goneSeen]).removed).toBe(0);

    // Moved back: nothing changed after all.
    const back = syncPlatform({
      years,
      courses: [moved, goneSeen],
      events: platformEvents(calendar(essay("20270330"), quiz), years[0]),
      today: "2027-03-01",
      skip: [],
    });
    expect(
      reread(back.courses.get("Year 2/Philosophy of mind.md")!).deadlines[0].calendar,
    ).toEqual({ id: "essay-2@canvas", change: null });
    expect(
      reread(back.courses.get("Year 2/Statistics with R.md")!).deadlines[0].calendar,
    ).toEqual({ id: "quiz-2@canvas", change: null });
  });

  it("keeps notes and status, and leaves past events the platform dropped", () => {
    const [philosophy] = courses();
    const course: Course = {
      ...philosophy,
      deadlines: [
        {
          id: "Essay 1",
          title: "Essay 1",
          kind: "hand-in",
          due: "2027-02-12",
          time: null,
          weight: "20%",
          status: "handed-in",
          length: "",
          handIn: "",
          notes: "Got good feedback.",
          steps: [],
          otherLines: [],
          otherPlanLines: [],
          calendar: { id: "essay-1@canvas", change: null },
        },
      ],
    };
    const result = syncPlatform({
      years,
      courses: [course],
      events: [],
      today: "2027-03-01",
      skip: [],
    });
    expect(result.courses.size).toBe(0);
    expect(result.removed).toBe(0);
  });

  it("places repeating lectures by their course's platform name, and links an import's", () => {
    const statistics: Course = {
      ...courses()[1],
      platform: "PSY4012",
      items: [
        {
          id: "Lecture 1",
          title: "Lecture 1",
          kind: "lecture",
          on: "2027-02-01",
          time: "09:00",
          progress: null,
          takes: null,
          where: "",
          recording: "yes",
          for: "",
          done: null,
          notes: "",
          otherLines: [],
        },
      ],
    };
    const events = platformEvents(calendar(lectures), years[0]);
    expect(events.map((one) => [one.id, one.title, one.on])).toEqual([
      ["lec@moodle/2027-02-01", "Lecture 1", "2027-02-01"],
      ["lec@moodle/2027-02-08", "Lecture 2", "2027-02-08"],
      ["lec@moodle/2027-02-15", "Lecture 3", "2027-02-15"],
    ]);
    expect(courseOf(events[0], [courses()[0], statistics])?.path).toBe(statistics.path);
    const result = syncPlatform({
      years,
      courses: [statistics],
      events,
      today: "2027-01-20",
      skip: [],
    });
    expect(result.added).toBe(2);
    const items = reread(result.courses.get(statistics.path)!).items;
    expect(
      items.map((one) => [one.title, one.recording, one.where, one.calendar]),
    ).toEqual([
      ["Lecture 1", "yes", "", { id: "lec@moodle/2027-02-01", change: null }],
      [
        "Lecture 2",
        "",
        "A0.21",
        { id: "lec@moodle/2027-02-08", change: { kind: "new" } },
      ],
      [
        "Lecture 3",
        "",
        "A0.21",
        { id: "lec@moodle/2027-02-15", change: { kind: "new" } },
      ],
    ]);
    expect(writeCourse(statistics)).toContain('platform: "PSY4012"\n');
  });

  it("keeps the link and the answers in degree.md", () => {
    const source = "---\nwaypoint: 1\n---\n\nMy notes.\n";
    const written = writeDegree(source, {
      calendar: "https://canvas.uni.edu/feeds/calendars/user_x.ics",
      skip: ["Study association", 'The "club"'],
    });
    expect(written).toBe(
      '---\nwaypoint: 1\ncalendar: https://canvas.uni.edu/feeds/calendars/user_x.ics\ncalendar skip: "Study association", "The \\"club\\""\n---\n\nMy notes.\n',
    );
    expect(readDegree(written)).toEqual({
      calendar: "https://canvas.uni.edu/feeds/calendars/user_x.ics",
      skip: ["Study association", 'The "club"'],
    });
    expect(writeDegree(written, { calendar: "", skip: [] })).toBe(source);
  });
});
