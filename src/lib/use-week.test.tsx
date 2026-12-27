// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DegreeStore } from "./store";
import { toggleDone } from "./tracker";
import { useDegree, type OpenDegree } from "./use-degree";
import { useWeek, type WeekControl } from "./use-week";
import { FIRST_HOURS } from "./week-plan";
import { coursesOf, type Year } from "./year";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Monday 15 March 2027.
const TODAY = "2027-03-15";
const FILE = "Year 2/Statistics.md";
const STATISTICS = `---
title: Statistics
color: gray
---

## Deadlines

### Problem set 4

- Kind: hand-in
- Due: 2027-03-19 23:59
- Status: in progress

#### Plan

- [ ] Check the R output · 45 min · 2027-03-18

## Tracker

### Field, chapter 9

- Kind: reading
- On: 2027-03-17
- Takes: 2 h 30 min
`;

let files: Record<string, string>;
let root: Root;
let degree: OpenDegree;
let week: WeekControl;

const store: DegreeStore = {
  place: "browser",
  load: () => Promise.resolve(files),
  subscribe: () => () => {},
  writePage: (path, source) => {
    files = { ...files, [path]: source };
    return Promise.resolve();
  },
  remove: () => Promise.resolve(),
  saved: () => true,
  onSaved: () => () => {},
  close: () => {},
};

function Harness({
  onRender,
}: {
  onRender: (degree: OpenDegree, week: WeekControl) => void;
}) {
  const degree = useDegree(store);
  const year: Year | null = degree.years[0] ?? null;
  const week = useWeek({
    degree,
    courses: degree.pages && year ? coursesOf(degree.pages, year.folder) : [],
    year,
    today: TODAY,
    onToggleItem: ({ course, item }) =>
      degree.changeItem(course.path, item.id, (now) => toggleDone(now, TODAY)),
  });
  useLayoutEffect(() => onRender(degree, week));
  return null;
}

/** Does something, and waits until it is saved. */
const run = (what: () => void) => act(async () => what());
const planFirst = () =>
  run(() => {
    week.plan(TODAY, { study: { ...week.study, hours: FIRST_HOURS } });
  });
const course = () => degree.allCourses()[0];
const reading = () => week.shown.planned.filter((one) => one.item);
const step = () => week.shown.planned.find((one) => one.step)!;

beforeEach(async () => {
  files = {
    "degree.md": "---\nwaypoint: 1\n---\n\n# Psychology\n",
    "Year 2/year.md": "---\nstarts: 2026-09-01\nends: 2027-06-30\n---\n\n# Year 2\n",
    [FILE]: STATISTICS,
  };
  root = createRoot(document.createElement("div"));
  await act(async () =>
    root.render(
      <Harness
        onRender={(nowDegree, nowWeek) => {
          degree = nowDegree;
          week = nowWeek;
        }}
      />,
    ),
  );
});
afterEach(() => act(() => root.unmount()));

describe("useWeek", () => {
  it("plans the week into the files, and takes that back", async () => {
    expect(week.shown.left).toHaveLength(2);
    await planFirst();
    expect(week.shown.left).toHaveLength(0);
    expect(reading().map(({ parts }) => parts)).toEqual([2, 2]);
    expect(files[FILE]).toContain("## Week plan");
    expect(files["degree.md"]).toContain("study hours: Mon 2 h");
    await run(() => week.change!.undo());
    expect(files[FILE]).toBe(STATISTICS);
    expect(files["degree.md"]).not.toContain("study hours");
    expect(week.change).toBeNull();
  });

  it("ticks a thing off with its last sitting, and opens it again", async () => {
    await planFirst();
    await run(() => week.toggle(reading()[0]));
    expect(course().items[0].done).toBeNull();
    await run(() => week.toggle(reading()[1]));
    expect(course().items[0].done).toBe(TODAY);
    // The first one after all not: the other stays ticked.
    await run(() => week.toggle(reading()[0]));
    expect(course().items[0].done).toBeNull();
    expect(reading().map(({ done }) => done)).toEqual([false, true]);

    await run(() => week.toggle(step()));
    expect(course().deadlines[0].steps[0].done).toBe(true);
    await run(() => week.toggle(step()));
    expect(course().deadlines[0].steps[0].done).toBe(false);
    expect(step().done).toBe(false);
  });

  it("opens the last sitting again when the tracker opens the thing", async () => {
    await planFirst();
    await run(() => week.toggle(reading()[0]));
    await run(() => week.toggle(reading()[1]));
    await run(() =>
      degree.changeItem(FILE, "Field, chapter 9", (now) => toggleDone(now, TODAY)),
    );
    expect(reading().map(({ done }) => done)).toEqual([true, false]);
  });

  it("moves, takes off and gives back a day, and sets the time", async () => {
    await planFirst();
    await run(() => week.move(step(), "2027-03-20"));
    expect(step().sitting.day).toBe("2027-03-20");
    expect(week.change).toBeNull();
    await run(() => week.setMinutes(step(), 30));
    expect(course().deadlines[0].steps[0].takes).toBe(30);
    await run(() => week.remove(step()));
    expect(week.shown.left.map(({ work, minutes }) => [work.of, minutes])).toEqual([
      ["Check the R output", 30],
    ]);
    expect(week.shown.fits).toBe(true);
    await run(() => week.place(week.shown.left[0].work, 30, "2027-03-16"));
    expect(step().sitting).toMatchObject({ day: "2027-03-16", minutes: 30 });
  });

  it("changes the hours of one week only", async () => {
    await planFirst();
    await run(() => week.setHours(3, 0));
    expect(week.shown.hours[3]).toBe(0);
    await run(() => week.show("2027-03-22"));
    expect(week.shown.hours[3]).toBe(120);
    expect(files["degree.md"]).toContain("study hours 2027-03-15: Thu 0");
  });

  it("plans with other times, and puts the old ones back", async () => {
    await planFirst();
    await run(() => {
      week.plan(TODAY, { times: [{ work: week.shown.work[0], minutes: 60 }] });
    });
    expect(course().items[0].takes).toBe(60);
    expect(reading()).toHaveLength(1);
    await run(() => week.change!.undo());
    expect(course().items[0].takes).toBe(150);
    expect(reading()).toHaveLength(2);
  });
});
