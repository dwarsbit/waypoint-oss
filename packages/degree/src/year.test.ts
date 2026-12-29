import { describe, expect, it } from "vitest";
import {
  busyWeeks,
  coursePathFor,
  coursesOf,
  deadlinesOf,
  groupOf,
  isBehind,
  isDay,
  isGraded,
  newCourse,
  readCourse,
  readMinutes,
  writeMinutes,
  courseSpan,
  currentPeriod,
  currentYear,
  yearFolderFor,
  yearsOf,
  periodOn,
  readYear,
  runsIn,
  splitYear,
  weekOf,
  weeksIn,
  writeCourse,
  writeYear,
  type Deadline,
  type Year,
} from "./year";

const COURSE = `---
title: Cognitive neuroscience
color: violet
periods: Semester 2
teacher: Dr. Vos
---

Room C1.12, Tuesdays.

## Deadlines

### Literature review

- Kind: hand-in
- Due: 2027-03-26 17:00
- Weight: 25%
- Status: in progress
- Length: 2,500 to 3,000 words, APA 7
- Hand in: PDF via the course page
- Group: alone

Ask about the word limit.

#### Plan

- [x] Pick 10 to 15 sources · 2027-03-05
- [ ] Draft sections 1 and 2 · 2027-03-16
- [ ] Revise
Some note in the plan

### Quiz 2

- kind: EXAM
- due: 2027-04-27
- weight: 10%

### Someday

- Kind: exam

## Lectures

Kept as written.

## Tracker

### Clark (2013), Whatever next?

- Kind: reading
- On: 2027-03-16
- Pages: 12 of 24
- Takes: 40 min
- For: Literature review

### Lecture 7

- kind: Lecture
- on: 2027-03-16 09:00
- where: Room C1.12
- recording: yes
- takes: 1 h 35 min
- done: 2027-03-16
- Slides: on the course page

Bring the reader.

### Lecture 7

- Kind: lecture
- On: 2027-03-23 09:00

### Unplanned

- Kind: exercise
`;

const YEAR = `---
title: Year 1
starts: 2026-09-01
ends: 2027-07-04
mine: yes
---

## Periods

- Semester 2 · 2027-02-01 to 2027-07-04
- Semester 1 · 2026-09-01 to 2027-01-31
- Broken · 2027-03-01 to 2027-02-01

## Notes

My notes.
`;

describe("year.md", () => {
  it("reads the days and the periods, in order", () => {
    expect(readYear("2026-2027", YEAR)).toEqual({
      folder: "2026-2027",
      name: "Year 1",
      starts: "2026-09-01",
      ends: "2027-07-04",
      periods: [
        { name: "Semester 1", starts: "2026-09-01", ends: "2027-01-31" },
        { name: "Semester 2", starts: "2027-02-01", ends: "2027-07-04" },
      ],
    });
  });

  it("has no days without front matter, with a wrong day or ending before it starts", () => {
    expect(readYear("Y", undefined)).toBeNull();
    expect(readYear("Y", "Just text")).toBeNull();
    expect(
      readYear("Y", "---\nstarts: 2027-02-30\nends: 2027-06-20\n---\n"),
    ).toBeNull();
    expect(
      readYear("Y", "---\nstarts: 2027-06-01\nends: 2027-02-01\n---\n"),
    ).toBeNull();
    expect(
      readYear("Y", "---\nstarts: 2027-02-01\nends: 2027-06-20\n---\n")?.name,
    ).toBe("Y");
  });

  it("writes the year and keeps the rest", () => {
    const year: Year = {
      folder: "2026-2027",
      name: "First year",
      starts: "2026-09-01",
      ends: "2027-07-04",
      periods: [{ name: "Block 1", starts: "2026-09-01", ends: "2026-11-08" }],
    };
    const written = writeYear(YEAR, year);
    expect(written).toBe(
      "---\ntitle: First year\nstarts: 2026-09-01\nends: 2027-07-04\nmine: yes\n---\n\n## Periods\n\n- Block 1 · 2026-09-01 to 2026-11-08\n\n## Notes\n\nMy notes.\n",
    );
    expect(readYear("2026-2027", written)).toEqual(year);
    expect(writeYear(undefined, { ...year, periods: [] })).toBe(
      "---\ntitle: First year\nstarts: 2026-09-01\nends: 2027-07-04\n---\n",
    );
  });

  it("finds the period of a day", () => {
    const year = readYear("Y", YEAR)!;
    expect(periodOn(year, "2027-03-16")?.name).toBe("Semester 2");
    expect(periodOn(year, "2027-08-01")).toBeNull();
    expect(currentPeriod(year, "2026-08-01")?.name).toBe("Semester 1");
    expect(currentPeriod(year, "2027-08-01")?.name).toBe("Semester 2");
    expect(currentPeriod({ ...year, periods: [] }, "2027-03-16")).toBeNull();
  });

  it("splits a year into periods of whole weeks", () => {
    const span = { starts: "2026-09-01", ends: "2027-07-04" };
    expect(splitYear(span, "none")).toEqual([]);
    expect(splitYear(span, "semesters")).toEqual([
      { name: "Semester 1", starts: "2026-09-01", ends: "2027-01-31" },
      { name: "Semester 2", starts: "2027-02-01", ends: "2027-07-04" },
    ]);
    const blocks = splitYear(span, "blocks", {
      semesters: "Semester",
      trimesters: "Trimester",
      blocks: "Blok",
    });
    expect(blocks.map((block) => block.name)).toEqual([
      "Blok 1",
      "Blok 2",
      "Blok 3",
      "Blok 4",
    ]);
    expect(blocks[0].starts).toBe(span.starts);
    expect(blocks[3].ends).toBe(span.ends);
    // Each one starts the day after the one before ends.
    for (let i = 1; i < blocks.length; i++)
      expect(blocks[i].starts > blocks[i - 1].ends).toBe(true);
  });
});

describe("weeks", () => {
  const period = { starts: "2027-02-01", ends: "2027-06-20" };

  it("counts from the week of the first day, Monday to Sunday", () => {
    expect(weekOf(period, "2027-02-01")).toBe(1);
    expect(weekOf(period, "2027-02-07")).toBe(1);
    expect(weekOf(period, "2027-02-08")).toBe(2);
    expect(weekOf(period, "2027-03-16")).toBe(7);
    expect(weekOf(period, "2027-01-31")).toBe(0);
    expect(weeksIn(period)).toBe(20);
  });

  it("starts week 1 on the Monday before a period that starts midweek", () => {
    const midweek = { starts: "2027-02-03", ends: "2027-02-15" };
    expect(weekOf(midweek, "2027-02-01")).toBe(1);
    expect(weeksIn(midweek)).toBe(3);
  });

  it("knows which days exist", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("2027-2-1")).toBe(false);
  });
});

describe("a course", () => {
  it("reads its deadlines, plan and properties", () => {
    const course = readCourse("courses/Cognitive neuroscience.md", COURSE);
    expect(course.title).toBe("Cognitive neuroscience");
    expect(course.color).toBe("violet");
    expect(course.periods).toEqual({ from: "Semester 2", to: "Semester 2" });
    expect(course.properties).toBe("teacher: Dr. Vos");
    expect(course.intro).toBe("Room C1.12, Tuesdays.");
    expect(course.sections).toEqual([
      { kind: "deadlines" },
      { kind: "other", text: "## Lectures\n\nKept as written." },
      { kind: "tracker" },
    ]);
    expect(course.deadlines.map((deadline) => deadline.title)).toEqual([
      "Literature review",
      "Quiz 2",
    ]);
    const [review, quiz] = course.deadlines;
    expect(review).toMatchObject({
      id: "Literature review",
      kind: "hand-in",
      due: "2027-03-26",
      time: "17:00",
      weight: "25%",
      status: "in-progress",
      length: "2,500 to 3,000 words, APA 7",
      handIn: "PDF via the course page",
      notes: "Ask about the word limit.",
      otherLines: ["- Group: alone"],
      otherPlanLines: ["Some note in the plan"],
    });
    expect(review.steps).toEqual([
      { text: "Pick 10 to 15 sources", by: "2027-03-05", done: true },
      { text: "Draft sections 1 and 2", by: "2027-03-16", done: false },
      { text: "Revise", by: null, done: false },
    ]);
    expect(quiz).toMatchObject({ kind: "exam", due: "2027-04-27", time: null });
    // A deadline without a day is kept as written.
    expect(course.otherDeadlines).toBe("### Someday\n\n- Kind: exam");
  });

  it("writes what it read, in the format's order", () => {
    const course = readCourse("courses/Cognitive neuroscience.md", COURSE);
    const written = writeCourse(course);
    expect(readCourse(course.path, written)).toEqual(course);
    expect(written).toContain(
      "### Quiz 2\n\n- Kind: exam\n- Due: 2027-04-27\n- Weight: 10%\n- Status: not started\n\n### Someday",
    );
    expect(written).toContain("teacher: Dr. Vos");
    expect(written).toContain("Kept as written.\n\n## Tracker\n\n### Clark (2013)");
    expect(written).toContain(
      "### Lecture 7\n\n- Kind: lecture\n- On: 2027-03-16 09:00\n- Takes: 1 h 35 min\n- Where: Room C1.12\n- Recording: yes\n- Done: 2027-03-16\n- Slides: on the course page\n\nBring the reader.",
    );
    expect(written.endsWith("### Unplanned\n\n- Kind: exercise\n")).toBe(true);
  });

  it("reads and writes the subject Quiz me asks in, and keeps one it doesn't know", () => {
    const withSubject = COURSE.replace("teacher: Dr. Vos", "subject: Social");
    const course = readCourse("courses/Cognitive neuroscience.md", withSubject);
    expect(course.subject).toBe("social");
    expect(writeCourse(course)).toContain("subject: social\n");
    expect(
      readCourse(course.path, writeCourse({ ...course, subject: null })).subject,
    ).toBe(null);
    const unknown = readCourse(
      course.path,
      COURSE.replace("teacher: Dr. Vos", "subject: astrology"),
    );
    expect(unknown.subject).toBe(null);
    expect(unknown.properties).toBe("subject: astrology");
  });

  it("reads its tracker: readings, exercises and lectures", () => {
    const course = readCourse("courses/Cognitive neuroscience.md", COURSE);
    expect(course.items.map((item) => item.id)).toEqual([
      "Clark (2013), Whatever next?",
      "Lecture 7",
      "Lecture 7 2",
    ]);
    expect(course.items[0]).toMatchObject({
      kind: "reading",
      on: "2027-03-16",
      time: null,
      progress: { done: 12, total: 24 },
      takes: 40,
      for: "Literature review",
      done: null,
    });
    expect(course.items[1]).toMatchObject({
      kind: "lecture",
      time: "09:00",
      where: "Room C1.12",
      recording: "yes",
      takes: 95,
      done: "2027-03-16",
      notes: "Bring the reader.",
      otherLines: ["- Slides: on the course page"],
    });
    // An item without a day is kept as written.
    expect(course.otherItems).toBe("### Unplanned\n\n- Kind: exercise");
  });

  it("adds a tracker after the deadlines once it has an item", () => {
    const course = readCourse(
      "courses/A.md",
      "---\ntitle: A\n---\n\n## Notes\n\nMine.\n",
    );
    expect(writeCourse(course)).toBe(
      "---\ntitle: A\ncolor: gray\n---\n\n## Deadlines\n\n## Notes\n\nMine.\n",
    );
    const written = writeCourse({
      ...course,
      items: [
        {
          id: "Read",
          title: "Read",
          kind: "reading",
          on: "2027-03-16",
          time: null,
          progress: { done: 0, total: 12 },
          takes: 120,
          where: "",
          recording: "",
          for: "",
          done: null,
          notes: "",
          otherLines: [],
        },
      ],
    });
    expect(written).toBe(
      "---\ntitle: A\ncolor: gray\n---\n\n## Deadlines\n\n## Tracker\n\n### Read\n\n- Kind: reading\n- On: 2027-03-16\n- Pages: 0 of 12\n- Takes: 2 h\n\n## Notes\n\nMine.\n",
    );
  });

  it("reads its topics and their checks, and writes them back", () => {
    const source = `---
title: Statistics with R
---

## Deadlines

## Topics

Kept above the topics.

### Regression assumptions

- lecture: 5
- For: Midterm exam
- Covers: Linearity, equal variance
- Source: the reader

My notes.

#### Checks

- 2027-03-12 · Problem set 3 · 2 of 5 · Mixed up two terms · again
- 2027-03-09 · Self · Getting There · QQ plot: what counts as bad?
- 2027-03-10 · Someone · great
- [ ] Not a check

### Power analysis
`;
    const course = readCourse("Y/Statistics with R.md", source);
    expect(course.topics.map((topic) => topic.id)).toEqual([
      "Regression assumptions",
      "Power analysis",
    ]);
    const [topic] = course.topics;
    expect(topic).toMatchObject({
      lecture: "5",
      for: "Midterm exam",
      covers: "Linearity, equal variance",
      notes: "My notes.",
      otherLines: ["- Source: the reader"],
      otherCheckLines: ["- 2027-03-10 · Someone · great", "- [ ] Not a check"],
    });
    expect(topic.checks).toEqual([
      {
        on: "2027-03-09",
        source: "Self",
        score: null,
        rating: "getting-there",
        note: "QQ plot: what counts as bad?",
      },
      {
        on: "2027-03-12",
        source: "Problem set 3",
        score: { done: 2, total: 5 },
        rating: null,
        note: "Mixed up two terms · again",
      },
    ]);
    const written = writeCourse(course);
    expect(written).toContain(
      "## Topics\n\nKept above the topics.\n\n### Regression assumptions\n\n- Lecture: 5\n- For: Midterm exam\n- Covers: Linearity, equal variance\n- Source: the reader\n\nMy notes.\n\n#### Checks\n\n- 2027-03-09 · Self · getting there · QQ plot: what counts as bad?\n- 2027-03-12 · Problem set 3 · 2 of 5 · Mixed up two terms · again\n- 2027-03-10 · Someone · great\n- [ ] Not a check\n\n### Power analysis\n",
    );
    expect(readCourse(course.path, written).topics).toEqual(course.topics);
  });

  it("adds topics after the tracker once it has one", () => {
    const course = readCourse("Y/A.md", "---\ntitle: A\n---\n\n## Notes\n\nMine.\n");
    const written = writeCourse({
      ...course,
      topics: [
        {
          id: "t-tests",
          title: "t-tests",
          lecture: "",
          for: "",
          covers: "",
          notes: "",
          checks: [
            {
              on: "2027-03-02",
              source: "Quiz me",
              score: { done: 4, total: 5 },
              rating: null,
              note: "",
            },
          ],
          otherLines: [],
          otherCheckLines: [],
        },
      ],
    });
    expect(written).toBe(
      "---\ntitle: A\ncolor: gray\n---\n\n## Deadlines\n\n## Topics\n\n### t-tests\n\n#### Checks\n\n- 2027-03-02 · Quiz me · 4 of 5\n\n## Notes\n\nMine.\n",
    );
  });

  it("reads and writes the week plan, and how long a step takes", () => {
    const source = `---
title: Statistics
color: blue
---

## Deadlines

### Essay

- Kind: hand-in
- Due: 2027-03-26
- Status: not started

#### Plan

- [ ] Draft · 1 h 30 min · 2027-03-16

## Tracker

### Field · chapter 9

- Kind: reading
- On: 2027-03-16

## Topics

### Power

## Week plan

- [x] 2027-03-15 · 40 min · reading · Field · chapter 9
- [ ] 2027-03-16 · 1 h 30 min · step · Draft · for Essay
- [ ] 2027-03-17 · 30 min · review · Power

## Mine

Kept.
`;
    const course = readCourse("Year 2/Statistics.md", source);
    expect(course.deadlines[0].steps[0]).toEqual({
      text: "Draft",
      by: "2027-03-16",
      takes: 90,
      done: false,
    });
    expect(course.sittings).toEqual([
      {
        day: "2027-03-15",
        minutes: 40,
        kind: "reading",
        of: "Field · chapter 9",
        deadline: "",
        done: true,
      },
      {
        day: "2027-03-16",
        minutes: 90,
        kind: "step",
        of: "Draft",
        deadline: "Essay",
        done: false,
      },
      {
        day: "2027-03-17",
        minutes: 30,
        kind: "review",
        of: "Power",
        deadline: "",
        done: false,
      },
    ]);
    expect(writeCourse(course)).toBe(source);
    // What is renamed keeps its sittings, and what is gone takes them along.
    const changed = writeCourse({
      ...course,
      items: [],
      deadlines: [{ ...course.deadlines[0], title: "Essay 1" }],
    });
    expect(changed).toContain("step · Draft · for Essay 1");
    expect(changed).not.toContain("40 min");
    expect(writeCourse({ ...course, sittings: [] })).not.toContain("Week plan");
  });

  it("reads how long something takes and how far it is", () => {
    expect(readMinutes("1 h 35 min")).toBe(95);
    expect(readMinutes("2h")).toBe(120);
    expect(readMinutes("40 minutes")).toBe(40);
    expect(readMinutes("1 hour")).toBe(60);
    expect(readMinutes("soon")).toBeNull();
    expect(readMinutes("")).toBeNull();
    expect(writeMinutes(95)).toBe("1 h 35 min");
    expect(writeMinutes(45)).toBe("45 min");
    const pages = (value: string) =>
      readCourse("A.md", `## Tracker\n\n### R\n\n- On: 2027-01-01\n- Pages: ${value}\n`)
        .items[0].progress;
    expect(pages("24")).toEqual({ done: 0, total: 24 });
    expect(pages("30 of 24")).toEqual({ done: 24, total: 24 });
    expect(pages("none")).toBeNull();
  });

  it("takes its name from the file and is gray without a known color", () => {
    const course = readCourse("courses/Ethics.md", "---\ncolor: purple\n---\n");
    expect(course).toMatchObject({
      title: "Ethics",
      color: "gray",
      periods: null,
      deadlines: [],
    });
  });

  it("runs over its periods, or all year", () => {
    const year = readYear("Y", YEAR)!;
    const read = (periods: string) =>
      readCourse("courses/A.md", `---\nperiods: ${periods}\n---\n`);
    const both = read("Semester 1 to Semester 2");
    expect(both.periods).toEqual({ from: "Semester 1", to: "Semester 2" });
    expect(courseSpan(both, year)).toEqual({
      starts: "2026-09-01",
      ends: "2027-07-04",
    });
    const second = read("Semester 2");
    expect(courseSpan(second, year)).toEqual({
      starts: "2027-02-01",
      ends: "2027-07-04",
    });
    expect(runsIn(second, year, year.periods[0])).toBe(false);
    expect(runsIn(second, year, year.periods[1])).toBe(true);
    expect(read("all year").periods).toBeNull();
    // A period the year doesn't have: all year.
    expect(courseSpan(read("Block 9"), year)).toEqual(year);
    expect(writeCourse(both)).toContain("periods: Semester 1 to Semester 2");
    expect(writeCourse(second)).toContain("periods: Semester 2\n");
  });

  it("gives deadlines with the same name ids of their own", () => {
    const source =
      "## Deadlines\n\n### Quiz\n\n- Due: 2027-03-01\n\n### Quiz\n\n- Due: 2027-04-01\n";
    expect(readCourse("courses/A.md", source).deadlines.map((d) => d.id)).toEqual([
      "Quiz",
      "Quiz 2",
    ]);
  });

  it("finds a free file name", () => {
    expect(coursePathFor("Y1", "Stats: part 1/2", [])).toBe("Y1/Stats part 1 2.md");
    expect(coursePathFor("Y1", "Ethics", ["Y1/ethics.md"])).toBe("Y1/Ethics 2.md");
    expect(coursePathFor("Y1", "   ", [])).toBe("Y1/Course.md");
    expect(yearFolderFor("Year 1", ["year 1/year.md"])).toBe("Year 1 2");
    expect(yearFolderFor("2026/2027", [])).toBe("2026 2027");
  });
});

const deadline = (changes: Partial<Deadline>): Deadline => ({
  id: "x",
  title: "x",
  kind: "hand-in",
  due: "2027-03-18",
  time: null,
  weight: "",
  status: "not-started",
  length: "",
  handIn: "",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
  ...changes,
});

describe("what Waypoint works out", () => {
  it("groups deadlines from today", () => {
    const today = "2027-03-16"; // A Tuesday.
    expect(groupOf(deadline({ due: "2027-03-15" }), today)).toBe("overdue");
    expect(groupOf(deadline({ due: "2027-03-16" }), today)).toBe("this-week");
    expect(groupOf(deadline({ due: "2027-03-21" }), today)).toBe("this-week");
    expect(groupOf(deadline({ due: "2027-03-30" }), today)).toBe("next-two-weeks");
    expect(groupOf(deadline({ due: "2027-03-31" }), today)).toBe("later");
    expect(groupOf(deadline({ due: "2027-03-15", status: "handed-in" }), today)).toBe(
      "done",
    );
  });

  it("knows graded deadlines and plans that fell behind", () => {
    expect(isGraded(deadline({ weight: "25%" }))).toBe(true);
    expect(isGraded(deadline({ weight: "7,5 %" }))).toBe(true);
    expect(isGraded(deadline({ weight: "pass or fail" }))).toBe(false);
    expect(isGraded(deadline({ weight: "0%" }))).toBe(false);
    const late = deadline({
      steps: [{ text: "Draft", by: "2027-03-15", done: false }],
    });
    expect(isBehind(late, "2027-03-16")).toBe(true);
    expect(isBehind(late, "2027-03-15")).toBe(false);
    expect(isBehind({ ...late, status: "ready" }, "2027-03-16")).toBe(false);
  });

  it("finds busy weeks", () => {
    const period = { starts: "2027-02-01", ends: "2027-06-20" };
    const course = readCourse("courses/A.md", "");
    const entries = [
      deadline({ title: "a", due: "2027-03-26", weight: "25%" }), // Week 8.
      deadline({ title: "b", due: "2027-03-29", weight: "30%" }), // Week 9.
      deadline({ title: "c", due: "2027-04-01", weight: "40%" }), // Week 9.
      deadline({ title: "d", due: "2027-04-02", weight: "pass or fail" }),
      deadline({ title: "e", due: "2027-05-03", weight: "10%" }), // Week 14.
      deadline({ title: "f", due: "2027-05-05", weight: "10%" }), // Week 14.
      deadline({ title: "g", due: "2027-05-20", weight: "10%", status: "handed-in" }),
      deadline({ title: "h", due: "2027-05-21", weight: "10%" }), // Week 16.
    ].map((d) => ({ course, deadline: d }));
    const busy = busyWeeks(period, entries);
    expect(busy.map((found) => found.weeks)).toEqual([[8, 9], [14]]);
    expect(busy[0].deadlines.map((entry) => entry.deadline.title)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("finds the years and lists every deadline of a year, soonest first", () => {
    const pages = {
      "degree.md": "---\nwaypoint: 1\n---\n",
      "Year 2/year.md": "---\nstarts: 2027-09-01\nends: 2028-07-01\n---\n",
      "Year 1/year.md": "---\nstarts: 2026-09-01\nends: 2027-07-01\n---\n",
      "Broken/year.md": "---\nstarts: never\n---\n",
      "Year 1/B.md": "## Deadlines\n\n### Late\n\n- Due: 2027-05-01\n",
      "Year 2/C.md": "## Deadlines\n\n### Other year\n\n- Due: 2028-05-01\n",
      "Year 1/A.md":
        "## Deadlines\n\n### Noon\n\n- Due: 2027-04-01 12:00\n\n### Day\n\n- Due: 2027-04-01\n\n### Morning\n\n- Due: 2027-04-01 09:00\n",
      "Year 1/notes/Not a course.md": "## Deadlines\n\n### X\n\n- Due: 2027-01-01\n",
    };
    const years = yearsOf(pages);
    expect(years.map((year) => year.name)).toEqual(["Year 1", "Year 2"]);
    expect(currentYear(years, "2027-03-16")?.name).toBe("Year 1");
    expect(currentYear(years, "2027-08-01")?.name).toBe("Year 2");
    expect(currentYear(years, "2030-01-01")?.name).toBe("Year 2");
    expect(currentYear([], "2030-01-01")).toBeNull();
    const courses = coursesOf(pages, "Year 1");
    expect(courses.map((course) => course.title)).toEqual(["A", "B"]);
    expect(deadlinesOf(courses).map((entry) => entry.deadline.title)).toEqual([
      "Morning",
      "Noon",
      "Day",
      "Late",
    ]);
  });
});

describe("an internship", () => {
  const source = `---
title: Research internship
color: orange
---

## Deadlines

### Internship report

- Kind: hand-in
- Due: 2027-06-25
- Status: not started

## Internship

- Where: Donders Institute
- Starts: 2027-02-08
- Ends: 2027-06-25
- Days a week: 4
- Supervisor: Dr. Bakker
- Desk: 2.14

Bring the signed agreement on the first day.

## Reflections

Week 1 went well.
`;

  it("reads its place, days, days a week and supervisor", () => {
    const course = readCourse("Y/Research internship.md", source);
    expect(course.internship).toEqual({
      where: "Donders Institute",
      starts: "2027-02-08",
      ends: "2027-06-25",
      days: 4,
      supervisor: "Dr. Bakker",
      notes: "Bring the signed agreement on the first day.",
      otherLines: ["- Desk: 2.14"],
    });
    expect(course.deadlines.map((one) => one.title)).toEqual(["Internship report"]);
  });

  it("writes the file back as it was, with what it doesn't know", () => {
    const course = readCourse("Y/Research internship.md", source);
    expect(writeCourse(course)).toBe(source);
  });

  it("writes a new internship right after Deadlines", () => {
    const course = {
      ...newCourse("Y/Internship.md", "Internship", "teal" as const),
      internship: {
        where: "",
        starts: "2027-02-08",
        ends: "2027-04-30",
        days: null,
        supervisor: "",
        notes: "",
        otherLines: [],
      },
    };
    const written = writeCourse(course);
    expect(written).toContain(
      "## Deadlines\n\n## Internship\n\n- Starts: 2027-02-08\n- Ends: 2027-04-30\n",
    );
    expect(readCourse(course.path, written).internship).toEqual(course.internship);
  });

  it("leaves a section of that name without days as it is", () => {
    const own = "## Deadlines\n\n## Internship\n\nStill looking for a place.\n";
    const course = readCourse("Y/Course.md", own);
    expect(course.internship).toBeUndefined();
    expect(writeCourse(course)).toContain(
      "## Internship\n\nStill looking for a place.",
    );
  });

  it("runs on its own days, whatever its periods are", () => {
    const year = readYear("Y", YEAR)!;
    const course = readCourse("Y/Research internship.md", source);
    expect(courseSpan(course, year)).toEqual({
      starts: "2027-02-08",
      ends: "2027-06-25",
    });
    expect(runsIn(course, year, { starts: "2027-06-20", ends: "2027-06-26" })).toBe(
      true,
    );
    expect(runsIn(course, year, { starts: "2027-01-04", ends: "2027-01-10" })).toBe(
      false,
    );
  });
});
