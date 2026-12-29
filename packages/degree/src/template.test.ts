import { describe, expect, it } from "vitest";
import {
  addTemplate,
  defaultPeriods,
  diffTemplates,
  makeTemplate,
  markTemplateSeen,
  matchCourse,
  mergeCourse,
  readTemplateInfo,
  shiftCourse,
  shiftDay,
  templateCourse,
  templateYears,
  unseenTemplateChanges,
  updateCourse,
  withTemplateIds,
  writeTemplateInfo,
  TEMPLATE_FILE,
  type Shift,
  followTemplate,
  templateAddress,
} from "./template";
import { readCourse, readYear, writeCourse, type Course } from "./year";

const TEACHER_YEAR = `---
title: 2026–27
starts: 2026-08-31
ends: 2027-07-04
---

## Periods

- Semester 1 · 2026-08-31 to 2027-01-31
- Semester 2 · 2027-02-01 to 2027-06-27
`;

const STUDENT_YEAR = `---
title: Year 2
starts: 2026-09-07
ends: 2027-07-11
---

## Periods

- Semester 1 · 2026-09-07 to 2027-02-07
- Semester 2 · 2027-02-08 to 2027-07-04
`;

const TEACHER_COURSE = `---
title: Cognitive neuroscience
color: violet
periods: Semester 2
credits: 6
goal: 8
notes: cursive/9pQr2LmXv4TbK8sWnA1ZcE
---

Room C1.12, Tuesdays.

## Deadlines

### Lab report 1

- Kind: hand-in
- Due: 2027-02-26 17:00
- Weight: 15%
- Grade: 7.5
- Status: handed in
- Document: cursive/3yRk0TqPz8VbX2mLwA9cHd

Marked with the rubric.

### Literature review

- Kind: hand-in
- Due: 2027-03-26 17:00
- Weight: 25%
- Status: in progress
- Length: 2,500 to 3,000 words

#### Plan

- [x] Pick sources · 2027-03-05
- [ ] Full draft · 2027-03-19

### Final exam

- Kind: exam
- Due: 2027-06-16 09:00
- Weight: 30%
- Status: not started

## Tracker

### Lecture 1: What is cognitive neuroscience?

- Kind: lecture
- On: 2027-02-01 09:00
- Where: Room C1.12
- Done: 2027-02-01

### Gazzaniga, ch. 1 and 2

- Kind: reading
- On: 2027-02-03
- Pages: 12 of 48
- ISBN: 9780393603170
- Binder: 3fGq0yB6TnW2dXk9LmPa1Q/0f8fad5b · items/Gazzaniga.md

## Topics

### Predictive coding

- Lecture: 7
- Covers: Prediction errors, precision

#### Checks

- 2027-03-09 · Self · getting there
`;

const TEACHER: Record<string, string> = {
  "degree.md": "---\nwaypoint: 1\n---\n",
  "2026–27/year.md": TEACHER_YEAR,
  "2026–27/Cognitive neuroscience.md": TEACHER_COURSE,
  "2026–27/Neuroimaging lab.md":
    "---\ntitle: Neuroimaging lab\ncolor: blue\n---\n\n## Deadlines\n",
};

/** Ids in order, so tests can name them. */
function ids() {
  let n = 0;
  return (taken: Set<string>) => {
    const id = `t${++n}`;
    taken.add(id);
    return id;
  };
}

const INFO = {
  name: "Cognitive neuroscience",
  for: "PSY3104, semester 2",
  by: "@a-jansen",
  version: 1,
  primer: "",
};

function made() {
  return makeTemplate(TEACHER, ["2026–27/Cognitive neuroscience.md"], INFO, {
    newId: ids(),
  });
}

describe("template.md", () => {
  it("reads what it writes", () => {
    expect(readTemplateInfo(writeTemplateInfo({ ...INFO, primer: "deck1" }))).toEqual({
      ...INFO,
      primer: "deck1",
    });
  });

  it("isn't a template without its format version", () => {
    expect(readTemplateInfo("---\nname: x\n---\n")).toBeNull();
    expect(readTemplateInfo(undefined)).toBeNull();
  });
});

describe("a thesis in a template", () => {
  it("leaves the student's plan out, and keeps the milestones", () => {
    const path = "2026–27/Bachelor thesis.md";
    const source = `---
title: Bachelor thesis
color: blue
---

## Deadlines

### Proposal

- Kind: hand-in
- Due: 2027-03-12
- Status: handed in

## Thesis

- Starts: 2027-02-01

## Chapters

### Methods

- Words: 620 of 1800
`;
    const { template } = makeTemplate({ ...TEACHER, [path]: source }, [path], INFO, {
      newId: ids(),
    });
    expect(template[path]).toContain("### Proposal");
    expect(template[path]).not.toMatch(/Thesis\n|Chapters|Methods/);
  });
});

describe("the template keys of a course", () => {
  it("read and write back as they were", () => {
    const source = `---
title: Cognitive neuroscience
color: violet
template: "scholark.it/@a-jansen/cog-neuro"
template version: 4
template course: "2026–27/Cognitive neuroscience.md"
template periods: "Semester 2 = Block 3"
template updates: off
---

## Deadlines

### Literature review

- Kind: hand-in
- Due: 2027-04-02 17:00
- Status: not started
- Template: k3f9
- Template change: moved from 2027-03-26 17:00

## Topics

### Predictive coding

- Lecture: 7
- Template: z0a1
- Template change: removed, seen
`;
    const course = readCourse("Year 2/Cognitive neuroscience.md", source);
    expect(course.template).toEqual({
      source: "scholark.it/@a-jansen/cog-neuro",
      version: 4,
      course: "2026–27/Cognitive neuroscience.md",
      periods: { "Semester 2": "Block 3" },
      updates: false,
    });
    expect(course.deadlines[0].template).toEqual({
      id: "k3f9",
      change: { kind: "moved", from: "2027-03-26", time: "17:00" },
    });
    expect(course.topics[0].template).toEqual({
      id: "z0a1",
      change: { kind: "removed", seen: true },
    });
    expect(writeCourse(course)).toBe(source);
  });

  it("keeps a template line it can't read as written", () => {
    const course = readCourse(
      "a/b.md",
      "---\ntitle: B\n---\n\n## Deadlines\n\n### X\n\n- Due: 2027-01-01\n- Template: not an id!\n",
    );
    expect(course.deadlines[0].template).toBeUndefined();
    expect(course.deadlines[0].otherLines).toEqual(["- Template: not an id!"]);
  });
});

describe("making a template", () => {
  it("gives every entry an id and keeps the ids", () => {
    const course = withTemplateIds(
      readCourse("2026–27/Cognitive neuroscience.md", TEACHER_COURSE),
      ids(),
    );
    expect(course.deadlines.map((one) => one.template?.id)).toEqual(["t1", "t2", "t3"]);
    expect(course.items.map((one) => one.template?.id)).toEqual(["t4", "t5"]);
    expect(withTemplateIds(course, ids())).toEqual(course);
  });

  it("leaves out what is the teacher's own", () => {
    const course = templateCourse(
      withTemplateIds(
        readCourse(
          "2026–27/Cognitive neuroscience.md",
          `${TEACHER_COURSE}\n## Week plan\n\n- [ ] 2027-02-02 · 1 h · review · Reward\n`,
        ),
        ids(),
      ),
    );
    const text = writeCourse(course);
    for (const gone of [
      "Week plan",
      "Grade:",
      "handed in",
      "in progress",
      "Document:",
      "Binder:",
      "Done:",
      "Checks",
      "goal:",
      "notes:",
      "[x]",
      "rubric",
    ])
      expect(text).not.toContain(gone);
    expect(course.items[1].progress).toEqual({ done: 0, total: 48 });
    expect(text).toContain("Room C1.12, Tuesdays.");
    expect(text).toContain("- Template: t2");
  });

  it("brings the picked courses with their years, and ids back to the teacher's files", () => {
    const { template, own } = made();
    expect(Object.keys(template).sort()).toEqual([
      "2026–27/Cognitive neuroscience.md",
      "2026–27/year.md",
      TEMPLATE_FILE,
    ]);
    expect(Object.keys(own)).toEqual(["2026–27/Cognitive neuroscience.md"]);
    expect(own["2026–27/Cognitive neuroscience.md"]).toContain("- Grade: 7.5");
    expect(own["2026–27/Cognitive neuroscience.md"]).toContain("- Template: t1");
    const years = templateYears(template);
    expect(years).toHaveLength(1);
    expect(years[0].courses.map((one) => one.title)).toEqual([
      "Cognitive neuroscience",
    ]);
  });
});

describe("moving days", () => {
  const from = readYear("2026–27", TEACHER_YEAR)!;
  const to = readYear("Year 2", STUDENT_YEAR)!;
  const shift: Shift = { from, to, periods: defaultPeriods(from, to) };

  it("matches periods by name", () => {
    expect(defaultPeriods(from, to)).toEqual({
      "Semester 1": "Semester 1",
      "Semester 2": "Semester 2",
    });
  });

  it("keeps the week and weekday of the period", () => {
    expect(shiftDay("2027-02-01", shift)).toEqual({ day: "2027-02-08", check: false });
    expect(shiftDay("2027-06-16", shift)).toEqual({ day: "2027-06-23", check: false });
  });

  it("puts a day past the end of a shorter period in its last week, to check", () => {
    const short = {
      ...to,
      periods: [
        to.periods[0],
        { name: "Semester 2", starts: "2027-02-08", ends: "2027-06-13" },
      ],
    };
    expect(shiftDay("2027-06-16", { from, to: short, periods: shift.periods })).toEqual(
      {
        day: "2027-06-09",
        check: true,
      },
    );
  });

  it("leaves days as they are on the same calendar", () => {
    expect(
      shiftDay("2027-03-26", { from, to: from, periods: defaultPeriods(from, from) }),
    ).toEqual({
      day: "2027-03-26",
      check: false,
    });
  });

  it("moves a plan with its deadline", () => {
    const course = readCourse("2026–27/Cognitive neuroscience.md", TEACHER_COURSE);
    const shifted = shiftCourse(course, shift).course;
    const review = shifted.deadlines[1];
    expect(review.due).toBe("2027-04-02");
    expect(review.steps.map((step) => step.by)).toEqual(["2027-03-12", "2027-03-26"]);
  });
});

describe("adding a template", () => {
  const template = made().template;
  const student: Record<string, string> = {
    "study-plan.md": "---\nwaypoint: 1\n---\n",
    "Year 2/year.md": STUDENT_YEAR,
    "Year 2/Statistics with R.md":
      "---\ntitle: Statistics with R\ncolor: blue\n---\n\n## Deadlines\n",
  };

  it("adds a new course with its days on the student's calendar", () => {
    const added = addTemplate(template, student, {
      source: "scholark.it/@a-jansen/cog-neuro",
      version: 1,
      years: [
        {
          from: "2026–27",
          to: "Year 2",
          periods: {},
          courses: { "2026–27/Cognitive neuroscience.md": { action: "new" } },
        },
      ],
    });
    expect(Object.keys(added.pages)).toEqual(["Year 2/Cognitive neuroscience.md"]);
    const course = readCourse(
      "Year 2/Cognitive neuroscience.md",
      added.pages["Year 2/Cognitive neuroscience.md"],
    );
    expect(course.template).toMatchObject({
      source: "scholark.it/@a-jansen/cog-neuro",
      version: 1,
      course: "2026–27/Cognitive neuroscience.md",
      periods: {},
    });
    expect(course.deadlines.map((one) => one.due)).toEqual([
      "2027-03-05",
      "2027-04-02",
      "2027-06-23",
    ]);
    expect(course.items[0].on).toBe("2027-02-08");
    expect(added.added).toEqual({ deadlines: 3, items: 2, topics: 1 });
    expect(added.courses).toEqual(["Cognitive neuroscience"]);
  });

  it("makes a year with the template's days when the student has none", () => {
    const added = addTemplate(
      template,
      { "study-plan.md": "" },
      {
        source: "file.zip",
        version: 1,
        years: [
          {
            from: "2026–27",
            to: null,
            periods: {},
            courses: { "2026–27/Cognitive neuroscience.md": { action: "new" } },
          },
        ],
      },
    );
    expect(Object.keys(added.pages).sort()).toEqual([
      "2026–27/Cognitive neuroscience.md",
      "2026–27/year.md",
    ]);
    expect(
      readCourse("x/y.md", added.pages["2026–27/Cognitive neuroscience.md"])
        .deadlines[2].due,
    ).toBe("2027-06-16");
  });

  it("merges into the student's course without changing what they wrote", () => {
    const own = `---
title: cognitive neuroscience
color: pink
---

## Deadlines

### Literature review

- Kind: hand-in
- Due: 2027-04-01 23:59
- Status: in progress
- Hand in: Brightspace

My own notes.

## Tracker

### My reading group

- Kind: reading
- On: 2027-02-10
`;
    const added = addTemplate(
      template,
      { ...student, "Year 2/Cog neuro.md": own },
      {
        source: "scholark.it/@a-jansen/cog-neuro",
        version: 1,
        years: [
          {
            from: "2026–27",
            to: "Year 2",
            periods: {},
            courses: {
              "2026–27/Cognitive neuroscience.md": {
                action: "merge",
                into: "Year 2/Cog neuro.md",
              },
            },
          },
        ],
      },
    );
    const course = readCourse(
      "Year 2/Cog neuro.md",
      added.pages["Year 2/Cog neuro.md"],
    );
    const review = course.deadlines.find((one) => one.title === "Literature review")!;
    expect(review).toMatchObject({
      due: "2027-04-01",
      time: "23:59",
      status: "in-progress",
      handIn: "Brightspace",
      notes: "My own notes.",
      weight: "25%",
      length: "2,500 to 3,000 words",
    });
    expect(review.template?.id).toBe("t2");
    expect(review.steps).toHaveLength(2);
    expect(course.color).toBe("pink");
    expect(course.credits).toBe(6);
    expect(course.items.map((one) => one.title)).toContain("My reading group");
    expect(added.matched).toEqual({ deadlines: 1, items: 0, topics: 0 });
    expect(added.added).toEqual({ deadlines: 2, items: 2, topics: 1 });
    expect(added.merged).toEqual(["cognitive neuroscience"]);
  });

  it("finds the student's course by name or platform code", () => {
    const mine = [
      { title: "Statistics", platform: "PSY4012" },
      { title: "COGNITIVE NEUROSCIENCE", platform: "" },
    ] as Course[];
    expect(
      matchCourse({ title: "Cognitive neuroscience", platform: "" } as Course, mine)
        ?.title,
    ).toBe("COGNITIVE NEUROSCIENCE");
    expect(
      matchCourse({ title: "Stats with R", platform: "psy4012" } as Course, mine)
        ?.title,
    ).toBe("Statistics");
    expect(matchCourse({ title: "Other", platform: "" } as Course, mine)).toBeNull();
  });

  it("merges twice without adding twice", () => {
    const incoming = templateCourse(
      withTemplateIds(readCourse("a/b.md", TEACHER_COURSE), ids()),
    );
    const once = mergeCourse(
      readCourse("x/y.md", "---\ntitle: B\n---\n"),
      incoming,
    ).course;
    const twice = mergeCourse(once, incoming);
    expect(twice.added).toEqual({ deadlines: 0, items: 0, topics: 0 });
    expect(twice.course.deadlines).toHaveLength(3);
  });
});

describe("versions", () => {
  const v1 = made().template;
  const teacherV2 = (() => {
    const own = { ...TEACHER, ...made().own };
    const text = own["2026–27/Cognitive neuroscience.md"]
      .replace("- Due: 2027-03-26 17:00", "- Due: 2027-04-02 17:00")
      .replace("- Weight: 30%", "- Weight: 40%")
      .replace(
        "## Topics",
        "### Clark (2013), Whatever next?\n\n- Kind: reading\n- On: 2027-03-16\n\n## Topics",
      )
      .replace(/### Predictive coding[\s\S]*$/, "");
    return { ...own, "2026–27/Cognitive neuroscience.md": text };
  })();
  const v2 = makeTemplate(
    teacherV2,
    ["2026–27/Cognitive neuroscience.md"],
    { ...INFO, version: 2 },
    {
      newId: () => "new1",
    },
  ).template;

  it("lists what changed", () => {
    const changes = diffTemplates(v1, v2).map((one) => [
      one.change,
      one.title,
      one.fields ?? one.to?.day ?? "",
    ]);
    expect(changes).toEqual([
      ["moved", "Literature review", "2027-04-02"],
      ["changed", "Final exam", ["weight"]],
      ["new", "Clark (2013), Whatever next?", ""],
      ["removed", "Predictive coding", ""],
    ]);
  });

  it("brings the student's copy along, and what they changed stays", () => {
    const from = readYear("2026–27", TEACHER_YEAR)!;
    const to = readYear("Year 2", STUDENT_YEAR)!;
    const shift: Shift = { from, to, periods: defaultPeriods(from, to) };
    const path = "2026–27/Cognitive neuroscience.md";
    const before = shiftCourse(readCourse(path, v1[path]), shift).course;
    const after = shiftCourse(readCourse(path, v2[path]), shift).course;
    // The student ticked a step, marked the final exam's weight as 35%, and moved Lab report 1.
    const mine: Course = {
      ...before,
      template: { source: "s", version: 1, course: path, periods: {}, updates: true },
      deadlines: before.deadlines.map((one) =>
        one.title === "Literature review"
          ? { ...one, steps: one.steps.map((step, i) => ({ ...step, done: i === 0 })) }
          : one.title === "Final exam"
            ? { ...one, weight: "35%" }
            : { ...one, due: "2027-03-06" },
      ),
    };
    const { course, changes } = updateCourse(mine, before, after, 2);
    const review = course.deadlines.find((one) => one.title === "Literature review")!;
    expect(review.due).toBe("2027-04-09");
    expect(review.template?.change).toEqual({
      kind: "moved",
      from: "2027-04-02",
      time: "17:00",
    });
    expect(review.steps.map((step) => [step.by, step.done])).toEqual([
      ["2027-03-12", true],
      ["2027-03-26", false],
    ]);
    expect(course.deadlines.find((one) => one.title === "Final exam")!.weight).toBe(
      "35%",
    );
    expect(course.deadlines.find((one) => one.title === "Lab report 1")!.due).toBe(
      "2027-03-06",
    );
    const clark = course.items.find((one) => one.title.startsWith("Clark"))!;
    expect(clark).toMatchObject({
      on: "2027-03-23",
      template: { id: "new1", change: { kind: "new" } },
    });
    expect(course.topics[0].template?.change).toEqual({ kind: "removed" });
    expect(course.template?.version).toBe(2);
    expect(changes).toBe(3);
    expect(unseenTemplateChanges(course)).toBe(3);

    const seen = markTemplateSeen(course);
    expect(unseenTemplateChanges(seen)).toBe(0);
    expect(seen.topics[0].template?.change).toEqual({ kind: "removed", seen: true });
    // A second run changes nothing.
    expect(updateCourse(course, before, after, 2).changes).toBe(0);
  });

  it("doesn't bring back what the student deleted", () => {
    const path = "2026–27/Cognitive neuroscience.md";
    const before = readCourse(path, v1[path]);
    const after = readCourse(path, v2[path]);
    const mine = {
      ...before,
      deadlines: before.deadlines.filter((one) => one.title !== "Final exam"),
    };
    const { course } = updateCourse(mine, before, after, 2);
    expect(course.deadlines.map((one) => one.title)).not.toContain("Final exam");
  });

  it("marks everything removed when the course left the template", () => {
    const path = "2026–27/Cognitive neuroscience.md";
    const before = readCourse(path, v1[path]);
    const { course } = updateCourse(before, before, null, 2);
    expect(
      [...course.deadlines, ...course.items, ...course.topics].every(
        (one) => one.template?.change?.kind === "removed",
      ),
    ).toBe(true);
  });

  it("follows a later version on the student's own year", () => {
    const path = "2026–27/Cognitive neuroscience.md";
    const to = readYear("Year 2", STUDENT_YEAR)!;
    const added = addTemplate(
      v1,
      { "Year 2/year.md": STUDENT_YEAR },
      {
        source: "scholark.it/@a-jansen/cog-neuro",
        version: 1,
        years: [
          {
            from: "2026–27",
            to: "Year 2",
            periods: {},
            courses: { [path]: { action: "new" } },
          },
        ],
      },
    );
    const ownPath = Object.keys(added.pages).find(
      (one) => one.endsWith(".md") && !one.endsWith("year.md"),
    )!;
    const own = readCourse(ownPath, added.pages[ownPath]);
    const followed = followTemplate(own, to, v1, v2, 2)!;
    const review = followed.course.deadlines.find(
      (one) => one.title === "Literature review",
    )!;
    expect(review.due).toBe("2027-04-09");
    expect(followed.course.template?.version).toBe(2);
    expect(
      followTemplate(
        { ...own, template: { ...own.template!, updates: false } },
        to,
        v1,
        v2,
        2,
      ),
    ).toBeNull();
  });

  it("knows a template's address from where it came from", () => {
    expect(templateAddress("scholark.it/@a-jansen/cog-neuro")).toBe(
      "@a-jansen/cog-neuro",
    );
    expect(templateAddress("https://scholark.it/@a-jansen/cog-neuro/")).toBe(
      "@a-jansen/cog-neuro",
    );
    expect(templateAddress("cog-neuro.zip")).toBeNull();
  });
});

describe("an internship in a template", () => {
  it("leaves the student's place and days out", () => {
    const path = "2026–27/Internship.md";
    const source = `---
title: Internship
color: orange
---

## Deadlines

### Internship report

- Kind: hand-in
- Due: 2027-06-25

## Internship

- Where: Donders Institute
- Starts: 2027-02-08
- Ends: 2027-06-25
`;
    const { template } = makeTemplate({ ...TEACHER, [path]: source }, [path], INFO, {
      newId: ids(),
    });
    expect(template[path]).toContain("### Internship report");
    expect(template[path]).not.toMatch(/^## Internship$|Donders/m);
  });
});
