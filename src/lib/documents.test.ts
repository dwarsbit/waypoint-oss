import { describe, expect, it } from "vitest";
import { courseBinder } from "@/components/YourWork";
import { documentAddress, linkedDocuments, wordTarget } from "./documents";
import {
  newCourse,
  readCourse,
  readDocumentRef,
  writeCourse,
  type Course,
} from "./year";

const deadline = (more: Partial<Course["deadlines"][number]> = {}) => ({
  id: "Essay",
  title: "Essay",
  kind: "hand-in" as const,
  due: "2027-03-26",
  time: "17:00",
  weight: "25%",
  status: "not-started" as const,
  length: "2,500 to 3,000 words, APA 7",
  handIn: "PDF via the course page",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
  ...more,
});

describe("Start writing", () => {
  it("reads and writes a deadline's document", () => {
    const ref = { app: "cursive" as const, project: "3yRk0TqPz8VbX2mLwA9cHd" };
    const course: Course = {
      ...newCourse("Year 1/Neuro.md", "Neuro", "violet"),
      deadlines: [deadline({ document: ref })],
    };
    const written = writeCourse(course);
    expect(written).toContain(
      "- Hand in: PDF via the course page\n- Document: cursive/3yRk0TqPz8VbX2mLwA9cHd\n",
    );
    expect(readCourse(course.path, written).deadlines[0].document).toEqual(ref);
    expect(readDocumentRef("Polemic/abc_-1")).toEqual({
      app: "polemic",
      project: "abc_-1",
    });
    expect(readDocumentRef("binder/abc")).toBeNull();
    expect(readDocumentRef("cursive/a b")).toBeNull();
    // A document Waypoint can't read is kept as written.
    const kept = writeCourse(
      readCourse(course.path, written.replace("cursive/", "word/")),
    );
    expect(kept).toContain("- Document: word/3yRk0TqPz8VbX2mLwA9cHd");
    expect(linkedDocuments([course, course])).toEqual([ref.project]);
    expect(documentAddress(ref)).toBe("/cursive/projects/3yRk0TqPz8VbX2mLwA9cHd");
  });

  it("reads the most words a length asks for", () => {
    expect(wordTarget("2,500 to 3,000 words, APA 7")).toBe(3000);
    expect(wordTarget("max 1500 words")).toBe(1500);
    expect(wordTarget("2.000 woorden of 2.500 words")).toBe(2500);
    expect(wordTarget("10 slides")).toBeNull();
    expect(wordTarget("")).toBeNull();
    expect(wordTarget("words: 7")).toBeNull();
  });

  it("finds the course's binder among its linked readings", () => {
    const course = newCourse("Year 1/Neuro.md", "Neuro", "violet");
    expect(courseBinder(course)).toBeUndefined();
    const item = (binder: string) =>
      ({ binder: { binder, item: "i", path: "" } }) as Course["items"][number];
    expect(courseBinder({ ...course, items: [item("a"), item("b"), item("b")] })).toBe(
      "b",
    );
  });
});
