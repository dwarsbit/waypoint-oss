import { useState } from "react";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { t, tn } from "@scholarkit/i18n";
import { findCourses, typedCourses, type FoundCourse } from "./find-courses";
import { platformEvents, type PlatformEvent } from "./ics";
import { platformName } from "./platform";
import type { SetUpCourses } from "./setup";
import type { CalendarFetcher } from "./use-platform";
import type { CoursePeriods, Year } from "./year";

/** A course on the list to check: found in the calendar, or added by hand. */
export interface CourseRow {
  id: string;
  title: string;
  periods: CoursePeriods | null;
  /** Whether it is added. */
  on: boolean;
  /** What the calendar said of it; null for one added by hand. */
  found: FoundCourse | null;
}

/** Where step 2 is: the ways to add courses, typing them, or the list the calendar gave. */
type Stage =
  | { kind: "ways" }
  | { kind: "type" }
  | { kind: "found"; platform: string | null; rows: CourseRow[] };

/** Step 2 of the setup, "Where are your courses?", for the computer and the phone. */
export function useFindCourses({
  year,
  calendar,
  link: startLink = "",
}: {
  year: Year;
  /** Reads a calendar link through our server; undefined while signed out. */
  calendar?: CalendarFetcher;
  /** The link the study plan has already. */
  link?: string;
}) {
  const [stage, setStage] = useState<Stage>({ kind: "ways" });
  const [link, setLink] = useState(startLink);
  const [events, setEvents] = useState<PlatformEvent[]>([]);
  // A calendar that was read stays connected, also when the courses are typed after all.
  const [read, setRead] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState("");

  const find = async () => {
    if (!calendar || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const url = link.trim();
      const text = await calendar(url);
      const platform = platformName(url);
      const found = platformEvents(text, year, platform);
      const courses = findCourses(found, year);
      setEvents(found);
      setRead(url);
      if (courses.length > 0)
        setStage({
          kind: "found",
          platform,
          rows: courses.map((course) => ({
            id: course.label,
            title: course.title,
            periods: course.periods,
            on: course.likely,
            found: course,
          })),
        });
      else
        setProblem(
          found.length === 0
            ? t(
                "This calendar has nothing in this year yet. Type your courses for now, and new deadlines still come in.",
              )
            : t(
                "This calendar doesn't say which courses its events belong to. Type your courses, and Waypoint adds the events that name one.",
              ),
        );
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const rows = stage.kind === "found" ? stage.rows : [];
  const setRows = (next: (rows: CourseRow[]) => CourseRow[]) =>
    setStage((now) => (now.kind === "found" ? { ...now, rows: next(now.rows) } : now));
  const names = typedCourses(typed);
  const chosen = rows.filter((row) => row.on && row.title.trim());
  const count = stage.kind === "type" ? names.length : chosen.length;

  return {
    stage,
    busy,
    problem,
    link,
    setLink: (next: string) => {
      setLink(next);
      setProblem(null);
    },
    find,
    typed,
    setTyped,
    type: () => {
      setProblem(null);
      setStage({ kind: "type" });
    },
    /** Back to the ways. */
    back: () => setStage({ kind: "ways" }),
    change: (id: string, change: Partial<CourseRow>) =>
      setRows((all) => all.map((row) => (row.id === id ? { ...row, ...change } : row))),
    addRow: () =>
      setRows((all) => [
        ...all,
        { id: `added-${all.length}`, title: "", periods: null, on: true, found: null },
      ]),
    /** How many courses the button adds. */
    count,
    addLabel: tn(count, "Add {count} course", "Add {count} courses"),
    /** What the button adds. */
    result: (): SetUpCourses => ({
      add:
        stage.kind === "type"
          ? names.map((title) => ({ title, periods: null, label: "" }))
          : chosen.map(({ title, periods, found }) => ({
              title,
              periods,
              label: found?.label ?? "",
            })),
      events,
      link: read,
      skip: rows.flatMap((row) => (!row.on && row.found ? [row.found.label] : [])),
    }),
  };
}

export type FindCourses = ReturnType<typeof useFindCourses>;

/** "PSY4012 · 4 deadlines, 7 lectures and readings": what the calendar has of a course. */
export function foundText({ code, title, deadlines, items, likely }: FoundCourse) {
  const counts = [
    deadlines && tn(deadlines, "{count} deadline", "{count} deadlines"),
    items && tn(items, "{count} other event", "{count} other events"),
  ].filter(Boolean);
  if (!likely)
    return t("{events}, nothing to hand in: probably not a course", {
      events: tn(items, "{count} event", "{count} events"),
    });
  return [code !== title && code, counts.join(", ")].filter(Boolean).join(" · ");
}

/** The choices of when a course runs: each period, spans of two, and all year. */
export const WHOLE_YEAR = "\u0000all";
export function periodChoices(year: Year, row: CourseRow) {
  const names = year.periods.map((period) => period.name);
  const { periods } = row;
  const span = periods && periods.from !== periods.to ? periods : null;
  return {
    value: periods ? (span ? `${span.from}\n${span.to}` : periods.from) : WHOLE_YEAR,
    options: [
      ...names.map((name) => ({ value: name, label: name })),
      ...(span
        ? [
            {
              value: `${span.from}\n${span.to}`,
              label: t("{from} to {to}", { from: span.from, to: span.to }),
            },
          ]
        : []),
      { value: WHOLE_YEAR, label: t("All year") },
    ],
    of: (value: string): CoursePeriods | null => {
      if (value === WHOLE_YEAR) return null;
      const [from, to = from] = value.split("\n");
      return { from, to };
    },
  };
}

/** "We found 5 courses on Canvas". */
export function foundTitle({ stage }: { stage: Stage }): string {
  if (stage.kind !== "found") return "";
  const count = stage.rows.filter((row) => row.found?.likely).length;
  if (count === 0) return t("Which of these are your courses?");
  return stage.platform
    ? tn(
        count,
        "We found {count} course on {platform}",
        "We found {count} courses on {platform}",
        { platform: stage.platform },
      )
    : tn(count, "We found {count} course", "We found {count} courses");
}

/** What to do with the list: give codes a name, or check it. */
export const foundHint = (platform: string | null, rows: CourseRow[]) =>
  rows.some(({ found }) => found && found.code && found.code === found.title)
    ? platform
      ? t(
          "{platform} only gives codes for some courses. Give them the names you use. What was due before today comes in as handed in.",
          { platform },
        )
      : t(
          "Your calendar only gives codes for some courses. Give them the names you use. What was due before today comes in as handed in.",
        )
    : t(
        "Change a name or leave a course out. What was due before today comes in as handed in.",
      );
