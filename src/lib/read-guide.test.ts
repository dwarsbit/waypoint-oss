import { describe, expect, it, vi } from "vitest";
import type { Syllabus } from "@scholarkit/contracts";
import { ServerError } from "@scholarkit/editor/lib/account";
import { foundText, guideTask } from "./read-guide";
import type { Year } from "./year";

const syllabus = (found: Partial<Syllabus>): Syllabus => ({
  course: { title: "Statistics", code: "", credits: null },
  deadlines: [],
  readings: [],
  lectures: [],
  topics: [],
  ...found,
});
const topic = { title: "t-tests", lecture: "" };
const year = {
  starts: "2026-09-01",
  ends: "2027-07-02",
  periods: [],
} as unknown as Year;

function task(found: Syllabus) {
  const onReview = vi.fn();
  const onNeedsPlan = vi.fn();
  const made = guideTask({
    read: () =>
      Promise.resolve({ kind: "syllabus", syllabus: found, pages: 3, usedPercent: 4 }),
    guide: { source: { kind: "link", url: "https://example.org" }, name: "Guide" },
    year,
    today: "2026-12-28",
    onReview,
    onNeedsPlan,
  });
  return { made, onReview, onNeedsPlan };
}

describe("reading a guide in a toast", () => {
  it("says what was found, and Review opens it", async () => {
    const { made, onReview } = task(syllabus({ topics: [topic, topic] }));
    const found = await made.run();
    const end = made.done(found);
    expect(end.detail).toBe("Found 2 topics. Nothing is added until you confirm.");
    end.action?.onSelect();
    expect(onReview).toHaveBeenCalledWith(found);
  });

  it("has nothing to review when nothing was found", async () => {
    const { made } = task(syllabus({}));
    const found = await made.run();
    expect(foundText(found)).toBeNull();
    expect(made.done(found).action).toBeUndefined();
  });

  it("offers the plan in place of the toast", () => {
    const { made, onNeedsPlan } = task(syllabus({}));
    expect(made.failed(new ServerError(403, "plus_needed", ""))).toBeNull();
    expect(onNeedsPlan).toHaveBeenCalled();
    expect(made.failed(new Error("Oops"))?.title).toBe("Couldn't read “Guide”");
  });
});
