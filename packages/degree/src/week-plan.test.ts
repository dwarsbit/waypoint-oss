import { describe, expect, it } from "vitest";
import { FIRST_HOURS, type Wish } from "./study-hours";
import { itemsOf } from "./tracker";
import {
  changeSitting,
  finishes,
  kindAsked,
  LONGEST_SITTING,
  missedIn,
  movedBetween,
  plannedIn,
  plannedOf,
  placeSitting,
  planWeek,
  takesFor,
  takesOf,
  thingsOn,
  unplanned,
  withoutSteps,
  withPlan,
  withStep,
  withTakes,
  workOf,
  type PlanOptions,
  type Work,
} from "./week-plan";
import { addDays, dateOf, readCourse, writeCourse, type Course } from "./year";

// Monday 15 March 2027.
const MONDAY = "2027-03-15";
const TODAY = MONDAY;
const HOURS = FIRST_HOURS;

const course = (body: string, title = "Statistics") =>
  readCourse(`Year 2/${title}.md`, `---\ntitle: ${title}\n---\n\n${body}`);

const STATISTICS = course(`## Deadlines

### Problem set 4

- Kind: hand-in
- Due: 2027-03-18 23:59
- Status: in progress

#### Plan

- [x] Questions 1 to 3 · 2027-03-12
- [ ] Check the R output · 45 min · 2027-03-18

### Midterm exam

- Kind: exam
- Due: 2027-03-26 09:00
- Status: not started

## Tracker

### Problem set 4, questions 4 to 6

- Kind: exercise
- On: 2027-03-16
- Takes: 1 h 30 min
- For: Problem set 4

### Field, chapter 9

- Kind: reading
- On: 2027-03-17
- Pages: 10 of 30

### Field, chapter 8

- Kind: reading
- On: 2027-03-11
- Takes: 1 h

### Lecture 7

- Kind: lecture
- On: 2027-03-15 09:00

### Lecture 6

- Kind: lecture
- On: 2027-03-08 09:00
- Recording: yes

### Done already

- Kind: reading
- On: 2027-03-16
- Done: 2027-03-15

### Next week

- Kind: reading
- On: 2027-03-23

## Topics

### Power analysis

- For: Midterm exam
`);

const options = (more: Partial<PlanOptions> = {}): PlanOptions => ({
  hours: HOURS,
  monday: MONDAY,
  today: TODAY,
  ...more,
});
const plan = (courses: Course[], more: Partial<PlanOptions> = {}) => {
  const at = options(more);
  return planWeek(workOf(courses, at.monday, at.today), at);
};
/** The courses with a plan written to their files and read again. */
const planned = (courses: Course[], more: Partial<PlanOptions> = {}) => {
  const at = options(more);
  const changed = withPlan(courses, at.monday, at.today, plan(courses, more));
  return courses.map((one) => {
    const next = changed.find((other) => other.path === one.path);
    return next ? readCourse(next.path, writeCourse(next)) : one;
  });
};
const titles = (work: Array<{ title: string }>) => work.map((one) => one.title).sort();

describe("the work of a week", () => {
  it("holds what is left to read, make, watch and review", () => {
    const work = workOf([STATISTICS], MONDAY, TODAY);
    expect(titles(work)).toEqual([
      "Check the R output",
      "Field, chapter 8",
      "Field, chapter 9",
      "Lecture 6",
      "Power analysis",
      "Problem set 4, questions 4 to 6",
    ]);
    const of = (title: string) => work.find((one) => one.title === title)!;
    // 20 pages left, at 3 minutes a page.
    expect(of("Field, chapter 9")).toMatchObject({ minutes: 60, guess: true });
    expect(of("Field, chapter 8")).toMatchObject({ wanted: null, guess: false });
    // The deadline has a time: its own day still counts.
    expect(of("Problem set 4, questions 4 to 6").last).toBe("2027-03-18");
    expect(of("Check the R output")).toMatchObject({ minutes: 45, guess: false });
    expect(of("Power analysis")).toMatchObject({ kind: "review", minutes: 30 });
  });

  it("leaves out reviews when they are off, and what slipped long ago", () => {
    expect(
      titles(workOf([STATISTICS], MONDAY, TODAY, { reviews: false })),
    ).not.toContain("Power analysis");
    const old = course("## Tracker\n\n### Old\n\n- Kind: reading\n- On: 2027-02-01\n");
    expect(workOf([old], MONDAY, TODAY)).toEqual([]);
  });

  it("doesn't count a step that the tracker already has", () => {
    const twice = course(`## Deadlines

### Essay

- Kind: hand-in
- Due: 2027-03-25

#### Plan

- [ ] Final check · 2027-03-17

## Tracker

### Essay: final check

- Kind: exercise
- On: 2027-03-17
- For: Essay
`);
    expect(titles(workOf([twice], MONDAY, TODAY))).toEqual(["Essay: final check"]);
  });

  it("takes off what is ticked, and leaves this week's work out of the next", () => {
    const [half] = planned([
      course(
        "## Tracker\n\n### Long\n\n- Kind: reading\n- On: 2027-03-16\n- Takes: 3 h\n",
      ),
    ]);
    expect(half.sittings).toHaveLength(2);
    const ticked = {
      ...half,
      sittings: half.sittings!.map((one, n) => ({ ...one, done: n === 0 })),
    };
    expect(workOf([ticked], MONDAY, TODAY)[0].minutes).toBe(90);
    expect(workOf([half], "2027-03-22", TODAY)).toEqual([]);
    expect(titles(workOf([STATISTICS], "2027-03-22", TODAY))).toContain("Next week");
    expect(titles(workOf([STATISTICS], "2027-03-22", TODAY))).not.toContain(
      "Field, chapter 9",
    );
  });
});

describe("a week's plan", () => {
  it("fits everything, on days that have the hours", () => {
    const made = plan([STATISTICS]);
    expect(made.left).toEqual([]);
    for (const { work, day } of made.placed) {
      expect(day <= work.last).toBe(true);
      if (work.wanted) expect(day <= work.wanted).toBe(true);
    }
  });

  it("is written to the files and read back", () => {
    const [after] = planned([STATISTICS]);
    const week = plannedIn([after], MONDAY);
    expect(week).toHaveLength(6);
    expect(unplanned(workOf([after], MONDAY, TODAY), week, TODAY)).toEqual([]);
    expect(writeCourse(after)).toMatch(
      /- \[ \] 2027-03-\d\d · 45 min · step · Check the R output · for Problem set 4/,
    );
  });

  it("changes nothing when planned again with nothing new", () => {
    const courses = planned([STATISTICS]);
    const again = planned(courses, { now: plannedIn(courses, MONDAY) });
    expect(again).toEqual(courses);
  });

  it("keeps a day someone chose, and moves only what no longer fits", () => {
    const courses = planned([STATISTICS]);
    const sitting = courses[0].sittings!.find((one) => one.of === "Field, chapter 9")!;
    const dragged = [
      {
        ...courses[0],
        sittings: courses[0].sittings!.map((one) =>
          one === sitting ? { ...one, day: "2027-03-19" } : one,
        ),
      },
    ];
    const now = plannedIn(dragged, MONDAY);
    const kept = plannedIn(planned(dragged, { now }), MONDAY);
    expect(movedBetween(now, kept)).toEqual([]);
    const free = [...HOURS];
    free[4] = 0;
    const moved = movedBetween(
      now,
      plannedIn(planned(dragged, { now, hours: free }), MONDAY),
    );
    expect(moved.map((one) => one.planned.title)).toContain("Field, chapter 9");
    for (const one of moved) expect(one.from).toEqual(["2027-03-19"]);
  });

  it("plans what was missed again, and leaves what is done where it was", () => {
    const courses = planned([STATISTICS]);
    const wednesday = "2027-03-17";
    const [first, ...others] = courses[0].sittings!;
    const ticked = [{ ...courses[0], sittings: [{ ...first, done: true }, ...others] }];
    const now = plannedIn(ticked, MONDAY);
    const missed = missedIn(now, wednesday);
    expect(missed.length).toBeGreaterThan(0);
    const after = plannedIn(planned(ticked, { today: wednesday, now }), MONDAY);
    expect(missedIn(after, wednesday)).toEqual([]);
    expect(after.filter((one) => one.done).map((one) => one.sitting)).toEqual([
      { ...first, done: true },
    ]);
  });

  it("does what a week asks for", () => {
    const wishes: Wish[] = [
      { kind: "avoid", what: "reading", weekday: 0 },
      { kind: "first", what: "Field, chapter 9" },
    ];
    const made = plan([STATISTICS], { wishes });
    for (const { work, day } of made.placed)
      if (work.kind === "reading") expect(day).not.toBe(MONDAY);
    expect(made.placed.find((one) => one.work.title === "Field, chapter 9")!.day).toBe(
      "2027-03-16",
    );
  });

  it("says what doesn't fit, after the work a deadline needs", () => {
    const made = plan([STATISTICS], { hours: [60, 30, 30, 60, 0, 0, 0] });
    expect(made.left.length).toBeGreaterThan(0);
    expect(made.left.map((one) => one.work.towards?.title ?? "")).not.toContain(
      "Problem set 4",
    );
  });

  it("puts nothing in a week that is over", () => {
    expect(workOf([STATISTICS], "2027-03-08", TODAY)).toEqual([]);
  });

  it("shows planned work on the days it is planned for, and lectures on theirs", () => {
    const courses = planned([STATISTICS]);
    const week = plannedIn(courses, MONDAY);
    const all = itemsOf(courses);
    const monday = thingsOn(all, week, MONDAY);
    expect(monday.items.map((one) => one.item.title)).toEqual(["Lecture 7"]);
    expect(monday.planned.length).toBeGreaterThan(0);
    // Without a plan, the tracker's own days.
    expect(thingsOn(all, [], "2027-03-17").items.map((one) => one.item.title)).toEqual([
      "Field, chapter 9",
    ]);
  });

  it("holds in thousands of random weeks", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const upTo = (n: number) => Math.floor(random() * n);
    const kinds = ["reading", "exercise", "step", "review"] as const;
    // One `expect` for each rule in each week takes longer than planning them all.
    const broken: string[] = [];
    for (let i = 0; i < 3000; i++) {
      const rule = (holds: boolean, what: string) => {
        if (!holds) broken.push(`${i}: ${what}`);
      };
      const start = upTo(7);
      const today = addDays(MONDAY, start);
      const hours = Array.from({ length: 7 }, () => upTo(7) * 30);
      const work = Array.from({ length: upTo(16) }, (_, n): Work => {
        const last = upTo(7 - start);
        return {
          key: String(n),
          course: STATISTICS,
          kind: kinds[upTo(4)],
          of: String(n),
          deadline: "",
          title: String(n),
          towards: null,
          minutes: 5 * (3 + upTo(30)),
          guess: false,
          wanted: random() < 0.3 ? null : addDays(today, upTo(last + 1)),
          last: addDays(today, last),
        };
      });
      const check = (now: PlanOptions["now"], at: number[]) => {
        const made = planWeek(work, { hours: at, monday: MONDAY, today, now });
        const used = new Map<string, number>();
        for (const { work: one, day, minutes } of made.placed) {
          used.set(day, (used.get(day) ?? 0) + minutes);
          rule(day >= today && day <= one.last, "work is on a day it can be");
          rule(minutes <= LONGEST_SITTING + 20, "no sitting is too long");
        }
        for (const [day, minutes] of used)
          rule(minutes <= at[(dateOf(day).getDay() + 6) % 7], "a day has the hours");
        for (const one of work) {
          const placed = made.placed
            .filter((sitting) => sitting.work === one)
            .reduce((sum, sitting) => sum + sitting.minutes, 0);
          const left = made.left.find((other) => other.work === one)?.minutes ?? 0;
          rule(placed + left === one.minutes, "no minute is lost");
        }
        return made;
      };
      const first = check([], hours);
      const now = first.placed.map((one) => ({
        key: one.work.key,
        course: STATISTICS,
        title: one.work.title,
        done: false,
        guess: false,
        part: 1,
        parts: 1,
        sitting: {
          day: one.day,
          minutes: one.minutes,
          kind: one.work.kind,
          of: one.work.of,
          deadline: "",
          done: false,
        },
      }));
      check(
        now,
        hours.map((minutes) => (random() < 0.3 ? upTo(7) * 30 : minutes)),
      );
    }
    expect(broken).toEqual([]);
  });
});

describe("changing a planned week by hand", () => {
  const exercise = {
    kind: "exercise" as const,
    of: "Problem set 4, questions 4 to 6",
    deadline: "",
  };
  const on = (day: string, minutes: number, done = false) => ({
    ...exercise,
    day,
    minutes,
    done,
  });

  it("puts two sittings of a thing on one day together", () => {
    const planned = placeSitting(
      placeSitting(STATISTICS, on("2027-03-15", 60)),
      on("2027-03-16", 30),
    );
    const moved = changeSitting(planned, on("2027-03-16", 30), on("2027-03-15", 30));
    expect(moved.sittings).toEqual([on("2027-03-15", 90)]);
    expect(changeSitting(moved, on("2027-03-15", 90), null).sittings).toEqual([]);
  });

  it("knows which sitting is the last of a thing", () => {
    const one = placeSitting(STATISTICS, on("2027-03-15", 60));
    const [first] = plannedIn([one], MONDAY);
    // Half an hour of it has no day yet.
    expect(finishes([one], first, TODAY)).toBe(false);
    const both = placeSitting(one, on("2027-03-16", 30));
    expect(finishes([both], first, TODAY)).toBe(false);
    const ticked = changeSitting(
      both,
      on("2027-03-15", 60),
      on("2027-03-15", 60, true),
    );
    const last = plannedIn([ticked], MONDAY).find(({ done }) => !done)!;
    expect(finishes([ticked], last, TODAY)).toBe(true);
    // Also when it was missed, last week too.
    const missed = placeSitting(STATISTICS, on("2027-03-12", 90));
    const [late] = plannedIn([missed], "2027-03-08");
    expect(finishes([missed], late, TODAY)).toBe(true);
  });

  it("sets how long a thing takes, with what is already read on top", () => {
    const reading = { kind: "reading" as const, of: "Field, chapter 9", deadline: "" };
    const takes = takesFor(STATISTICS, reading, 60);
    expect(takes).toBe(90);
    const set = withTakes(STATISTICS, reading, takes);
    expect(takesOf(set, reading)).toBe(90);
    expect(
      workOf([set], MONDAY, TODAY).find(({ of }) => of === reading.of),
    ).toMatchObject({ minutes: 60, guess: false });
    const step = {
      kind: "step" as const,
      of: "Check the R output",
      deadline: "Problem set 4",
    };
    expect(takesOf(withTakes(STATISTICS, step, 20), step)).toBe(20);
  });

  it("puts a thing on the day that was asked for, where the day has room", () => {
    const work = workOf([STATISTICS], MONDAY, TODAY);
    const reading = work.find(({ of }) => of === "Field, chapter 9")!;
    const now = plannedIn(
      withPlan(
        [STATISTICS],
        MONDAY,
        TODAY,
        planWeek(work, { hours: HOURS, monday: MONDAY, today: TODAY }),
      ),
      MONDAY,
    );
    const onDay = (day: string, hours = HOURS) =>
      planWeek(work, {
        hours,
        monday: MONDAY,
        today: TODAY,
        now,
        pins: [{ key: reading.key, day }],
      })
        .placed.filter((one) => one.work.key === reading.key)
        .map((one) => one.day);
    expect(onDay("2027-03-17")).toContain("2027-03-17");
    expect(onDay("2027-03-19")).toContain("2027-03-19");
    // Saturday has no hours.
    expect(onDay("2027-03-20")).not.toContain("2027-03-20");
  });

  it("finds the kinds a wish names, and the deadlines without steps", () => {
    expect(kindAsked("Readings")).toBe("reading");
    expect(kindAsked("Essay 2")).toBeNull();
    const essay = course(
      "## Deadlines\n\n### Essay 2\n\n- Kind: hand-in\n- Due: 2027-04-01\n- Status: not started\n",
      "Philosophy",
    );
    expect(
      withoutSteps([STATISTICS, essay], TODAY, 21).map(
        ({ deadline }) => deadline.title,
      ),
    ).toEqual(["Essay 2"]);
  });
});

describe("the week of a thesis", () => {
  const THESIS = course(
    `## Deadlines

### Thesis

- Kind: hand-in
- Due: 2027-06-18 17:00
- Status: in progress

## Thesis

- Starts: 2027-02-01
- Hand in: Thesis
- Supervisor: Dr. Bakker
- Reads in: 7 days
- Kind: own data

## Chapters

### Theory

- Phase: prepare
- Words: 2400 of 2500
- Draft: 2027-03-05
- Revised: 2027-03-19
- Sent: 2027-03-05
- Back: 2027-03-12

### Methods

- Phase: research
- Words: 620 of 1800
- Starts: 2027-03-14
- Draft: 2027-04-23

#### Plan

- [ ] Participants and procedure · 2 h · 2027-03-18

### Results

- Phase: write
- Words: 0 of 2000
- Starts: 2027-04-23
- Draft: 2027-05-06

## Meetings

### 2027-03-18 14:00

#### Agreed

- [ ] Send the analysis plan · 2027-03-19
`,
    "Bachelor thesis",
  );
  const week = (courses: Course[], today = TODAY) =>
    workOf(courses, MONDAY, today).map(({ kind, title, minutes, words }) => [
      kind,
      title,
      minutes,
      ...(words ? [words] : []),
    ]);

  it("has the chapter's words, what came back, tasks and the meeting", () => {
    expect(week([THESIS])).toEqual([
      ["step", "Participants and procedure", 120],
      ["step", "Send the analysis plan", 60],
      ["revise", "Theory", 150],
      ["write", "Methods", 50, 210],
      ["meeting", "Dr. Bakker", 30],
    ]);
    expect(withoutSteps([THESIS], TODAY, 120)).toEqual([]);
  });

  it("plans the meeting's preparation before the meeting", () => {
    const plan = planWeek(workOf([THESIS], MONDAY, TODAY), {
      hours: HOURS,
      monday: MONDAY,
      today: TODAY,
    });
    expect(plan.left).toEqual([]);
    const meeting = plan.placed.find(({ work }) => work.kind === "meeting")!;
    expect(meeting.day < "2027-03-18").toBe(true);
    const [planned] = withPlan([THESIS], MONDAY, TODAY, plan);
    const again = readCourse(planned.path, writeCourse(planned));
    expect(again.sittings).toEqual(planned.sittings);
    expect(new Set(plannedOf([again]).map(({ title }) => title)).size).toBe(5);
  });

  it("takes off what is ticked, and never finishes a chapter with it", () => {
    const written: Course = {
      ...THESIS,
      sittings: [
        {
          day: MONDAY,
          minutes: 30,
          kind: "write",
          of: "Methods",
          deadline: "",
          done: true,
        },
        {
          day: "2027-03-17",
          minutes: 30,
          kind: "meeting",
          of: "2027-03-18 14:00",
          deadline: "",
          done: true,
        },
      ],
    };
    expect(week([written])).toContainEqual(["write", "Methods", 20, 80]);
    expect(week([written]).some(([kind]) => kind === "meeting")).toBe(false);
    // Tomorrow the words say what was written.
    expect(week([written], "2027-03-16")).toContainEqual(["write", "Methods", 45, 190]);
  });

  it("changes a step of a chapter and of a meeting", () => {
    const thing = (deadline: string, of: string) => ({
      kind: "step" as const,
      deadline,
      of,
    });
    const chapter = thing("Methods", "Participants and procedure");
    expect(takesOf(THESIS, chapter)).toBe(120);
    expect(takesOf(withTakes(THESIS, chapter, 90), chapter)).toBe(90);
    const done = withStep(
      THESIS,
      thing("2027-03-18 14:00", "Send the analysis plan"),
      (step) => ({ ...step, done: true }),
    );
    expect(done.thesis?.meetings[0].agreed[0].done).toBe(true);
    expect(week([done]).some(([, title]) => title === "Send the analysis plan")).toBe(
      false,
    );
  });
});
