import { describe, expect, it } from "vitest";
import { splitWorkId } from "@/components/ItemDialog";
import { linkedRefs, refKey } from "./binder-links";
import { doiIn } from "./ics";
import { AssistantError } from "@scholarkit/assistant";
import {
  canDraft,
  PlanError,
  planFound,
  planMessages,
  planNeedsPlan,
  planTask,
  readPlan,
} from "./plan";
import {
  newCourse,
  readBinderRef,
  readCourse,
  writeCourse,
  type Course,
  type Deadline,
  type TrackerItem,
} from "./year";

const deadline = (more: Partial<Deadline> = {}): Deadline => ({
  id: "Literature review",
  title: "Literature review",
  kind: "hand-in",
  due: "2027-03-26",
  time: "17:00",
  weight: "25%",
  status: "not-started",
  length: "2,500 words",
  handIn: "",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
  ...more,
});

const reading = (more: Partial<TrackerItem> = {}): TrackerItem => ({
  id: "Clark (2013)",
  title: "Clark (2013)",
  kind: "reading",
  on: "2027-03-16",
  time: null,
  progress: null,
  takes: null,
  where: "",
  recording: "",
  for: "",
  done: null,
  notes: "",
  otherLines: [],
  ...more,
});

describe("readings in Binder", () => {
  const ref = {
    binder: "aBcDeFgHiJkLmNoPqRsTuV",
    item: "0f8fad5b-d9cb-469f-a165-70867728950e",
    path: "items/Clark 2013 · Whatever next.md",
  };

  it("reads and writes the Binder item of a reading", () => {
    const course: Course = {
      ...newCourse("Year 2/Neuro.md", "Neuro", "violet"),
      items: [reading({ binder: ref })],
    };
    const written = writeCourse(course);
    expect(written).toContain(
      `- Binder: ${ref.binder}/${ref.item} · items/Clark 2013 · Whatever next.md`,
    );
    expect(readCourse(course.path, written).items[0].binder).toEqual(ref);
    expect(readBinderRef("not a link")).toBeNull();
    expect(readBinderRef(`${ref.binder}/${ref.item}`)).toEqual({ ...ref, path: "" });
  });

  it("reads and writes a reading's DOI and ISBN", () => {
    const course: Course = {
      ...newCourse("Year 2/Neuro.md", "Neuro", "violet"),
      items: [
        reading({ doi: "10.1017/S0140525X12000477" }),
        reading({
          id: "Being You",
          title: "Being You",
          isbn: "9780571337705",
          binder: ref,
        }),
      ],
    };
    const written = writeCourse(course);
    expect(written).toContain("- DOI: 10.1017/S0140525X12000477");
    expect(written).toContain("- ISBN: 9780571337705\n- Binder:");
    expect(readCourse(course.path, written).items).toEqual(course.items);
    expect(splitWorkId(" 978-0-571-33770-5 ")).toEqual({ isbn: "9780571337705" });
    expect(splitWorkId("ISBN 019968273X".toLowerCase())).toEqual({
      isbn: "019968273X",
    });
    expect(splitWorkId("10.1038/nrn2787")).toEqual({ doi: "10.1038/nrn2787" });
    expect(splitWorkId(" ")).toEqual({});
    expect(doiIn("Read: Friston, doi:10.1038/nrn2787.")).toBe("10.1038/nrn2787");
    expect(doiIn("Chapter 3")).toBe("");
  });

  it("lists each linked item once", () => {
    const course: Course = {
      ...newCourse("Year 2/Neuro.md", "Neuro", "violet"),
      items: [
        reading({ binder: ref }),
        reading({ title: "Again", binder: ref }),
        reading(),
      ],
    };
    expect(linkedRefs([course]).map(refKey)).toEqual([`${ref.binder}/${ref.item}`]);
  });
});

describe("drafting a plan", () => {
  const course = newCourse("Year 2/Neuro.md", "Cognitive neuroscience", "violet");
  const reply = (steps: unknown) => ({
    role: "assistant" as const,
    content: "",
    tool_calls: [
      {
        id: "1",
        type: "function" as const,
        function: { name: "write_plan", arguments: JSON.stringify({ steps }) },
      },
    ],
  });

  it("asks with the deadline, its days and what else is due before it", () => {
    const other = {
      course,
      deadline: deadline({ title: "Problem set 4", due: "2027-03-18" }),
    };
    const later = {
      course,
      deadline: deadline({ title: "Final exam", due: "2027-06-16" }),
    };
    const [system, user] = planMessages(course, deadline(), "2027-03-01", "nl", [
      other,
      later,
    ]);
    expect(system.content).toContain("Write the steps in Dutch.");
    expect(user.content).toContain("Today: 2027-03-01");
    expect(user.content).toContain("Due: 2027-03-26 17:00");
    expect(user.content).toContain(
      "- 2027-03-18: Problem set 4 (Cognitive neuroscience, 25%)",
    );
    expect(user.content).not.toContain("Final exam");
  });

  it("keeps the steps between today and the due day, in order", () => {
    const steps = readPlan(
      reply([
        { text: "Full draft", by: "2027-03-23" },
        { text: "Pick sources · ten to fifteen", by: "2027-02-20" },
        { text: "Hand in", by: "2027-04-02" },
        { text: "  ", by: "2027-03-10" },
        { text: "Waypoint the sections", by: "next week" },
      ]),
      "2027-03-01",
      "2027-03-26",
    );
    expect(steps).toEqual([
      { text: "Pick sources - ten to fifteen", by: "2027-03-01", done: false },
      { text: "Full draft", by: "2027-03-23", done: false },
      { text: "Hand in", by: "2027-03-26", done: false },
      { text: "Waypoint the sections", by: null, done: false },
    ]);
    expect(() =>
      readPlan({ role: "assistant", content: "Sorry" }, "2027-03-01", "2027-03-26"),
    ).toThrow(PlanError);
  });

  it("finds the deadline again when the background is done", () => {
    const task = planTask(
      { project: "p1" },
      course,
      deadline(),
      "2027-03-01",
      "en",
      [],
    );
    const result = {
      data: task.data ?? {},
      answers: [{ reply: reply([{ text: "Full draft", by: "2027-03-23" }]) }],
    };
    const now = { ...course, deadlines: [deadline({ due: "2027-03-20" })] };
    const found = planFound(result, [now], "2027-03-01");
    expect(found.deadline).toBe(now.deadlines[0]);
    // The deadline moved while the plan was drafted: no step comes after it.
    expect(found.steps).toEqual([
      { text: "Full draft", by: "2027-03-20", done: false },
    ]);
    expect(() => planFound(result, [course], "2027-03-01")).toThrow("is gone");
  });

  it("drafts only for what isn't handed in or past", () => {
    expect(canDraft(deadline(), "2027-03-01")).toBe(true);
    expect(canDraft(deadline({ status: "handed-in" }), "2027-03-01")).toBe(false);
    expect(canDraft(deadline(), "2027-03-26")).toBe(false);
  });
});

describe("planNeedsPlan", () => {
  it("is true only where the plan has no assistant", () => {
    expect(planNeedsPlan(new AssistantError("plus_needed", "x"))).toBe(true);
    expect(planNeedsPlan(new AssistantError("used_up", "x"))).toBe(false);
    expect(planNeedsPlan(new PlanError())).toBe(false);
  });
});
