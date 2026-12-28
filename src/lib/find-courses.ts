import type { PlatformEvent } from "./ics";
import { markSeen, plain, syncPlatform } from "./platform";
import {
  coursePathFor,
  newCourse,
  type Course,
  type CourseColor,
  type CoursePeriods,
  type Day,
  type Year,
} from "./year";

/**
 * The courses a learning platform's calendar names, for a study plan that has none yet, and
 * the course files made of the ones a student keeps.
 */

/** A course as a calendar names it. */
export interface FoundCourse {
  /** What the platform calls it: the course's `platform`. */
  label: string;
  /** The name to suggest: the label without code, year and term. */
  title: string;
  /** The code in the label, such as "PSY4012"; empty when it has none. */
  code: string;
  /** The periods its events fall in; null for the whole year. */
  periods: CoursePeriods | null;
  deadlines: number;
  /** Its readings and lectures. */
  items: number;
  /** Whether it looks like a course: it has a code, or something is due. */
  likely: boolean;
}

/** A course code: "PSY4012", "PHIL-201", or a label of digits alone. */
const CODE = /\b[A-Z]{2,}[-_ ]?\d{2,}[A-Z0-9]*\b|^\d{4,}[A-Z0-9_-]*$/;

/** "2026-2027 PSY4012 Statistics with R (S2)" becomes "Statistics with R". */
export function courseTitle(label: string): string {
  const title = label
    .replace(/\b20\d\d\s*[-/–]\s*(?:20)?\d\d\b/g, " ")
    .replace(
      /\b(?:fall|spring|autumn|winter|summer|semester|sem|term|block|s)\s*\d?\s*20\d\d\b/gi,
      " ",
    )
    .replace(/\b20\d\d\b/g, " ")
    .replace(/\([^)]{0,12}\)\s*$/, " ")
    .replace(/\b[A-Z]{2,}[-_ ]?\d{2,}[A-Z0-9]*(?:[-_.]\d+)*\b/g, " ")
    .replace(/^[\s:·|_–-]+|[\s:·|_–-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return title.length >= 3 ? title : label.trim();
}

/** The courses in a calendar's events, the likely ones first, then the fullest. */
export function findCourses(
  events: PlatformEvent[],
  year: Pick<Year, "periods">,
): FoundCourse[] {
  const groups = new Map<string, { label: string; events: PlatformEvent[] }>();
  for (const event of events) {
    const label = event.labels[0];
    if (!label) continue;
    const group = groups.get(plain(label)) ?? { label, events: [] };
    group.events.push(event);
    groups.set(plain(label), group);
  }
  // An event with no label of its own can still say a course's name.
  for (const event of events) {
    if (event.labels[0]) continue;
    const text = plain(event.text);
    const fits = [...groups.values()].filter((one) => text.includes(plain(one.label)));
    if (fits.length === 1) fits[0].events.push(event);
  }

  const titles = new Map<string, number>();
  for (const { label } of groups.values()) {
    const title = plain(courseTitle(label));
    titles.set(title, (titles.get(title) ?? 0) + 1);
  }
  return [...groups.values()]
    .map(({ label, events: mine }): FoundCourse => {
      const title = courseTitle(label);
      const code = CODE.exec(label)?.[0] ?? "";
      const deadlines = mine.filter(
        (one) => one.kind !== "lecture" && one.kind !== "reading",
      ).length;
      return {
        label,
        // Two groups of one course, such as a lecture and its lab, keep what tells them apart.
        title: titles.get(plain(title)) === 1 ? title : label,
        code,
        periods: periodsOf(
          mine.map((one) => one.on),
          year,
        ),
        deadlines,
        items: mine.length - deadlines,
        likely: code !== "" || deadlines > 0,
      };
    })
    .sort(
      (a, b) =>
        Number(b.likely) - Number(a.likely) ||
        b.deadlines + b.items - (a.deadlines + a.items) ||
        a.title.localeCompare(b.title),
    );
}

/** The periods days fall in, from the first to the last; null for all of them, or none. */
function periodsOf(days: Day[], { periods }: Pick<Year, "periods">) {
  const at = periods.flatMap(({ starts, ends }, n) =>
    days.some((day) => day >= starts && day <= ends) ? [n] : [],
  );
  if (at.length === 0) return null;
  const [first, last] = [at[0], at[at.length - 1]];
  if (periods.length > 1 && first === 0 && last === periods.length - 1) return null;
  return { from: periods[first].name, to: periods[last].name };
}

/** A course a student sets up: found in a calendar, or typed. */
export interface CourseToAdd {
  title: string;
  periods: CoursePeriods | null;
  /** What the platform calls it; empty for one the calendar doesn't name. */
  label: string;
}

/** The colors in the order new courses get them. */
export const COURSE_COLORS: CourseColor[] = [
  "blue",
  "violet",
  "pink",
  "green",
  "orange",
  "teal",
  "red",
];

/**
 * The course files of a year that is being set up, with the calendar's events in them. They
 * carry no New mark, and what was before today is handed in or done: someone who starts
 * halfway through a year has no use for a list of everything that is over.
 */
export function coursesToAdd({
  add,
  events,
  year,
  taken,
  today,
}: {
  add: CourseToAdd[];
  events: PlatformEvent[];
  year: Year;
  /** The files the study plan has already. */
  taken: Record<string, string>;
  today: Day;
}): Course[] {
  const paths = Object.keys(taken);
  const inYear = paths.filter((path) => path.startsWith(`${year.folder}/`)).length - 1;
  const made = add
    .filter(({ title }) => title.trim())
    .map(({ title, periods, label }, n) => {
      const path = coursePathFor(year.folder, title, paths);
      paths.push(path);
      const color = COURSE_COLORS[(Math.max(0, inYear) + n) % COURSE_COLORS.length];
      const course = newCourse(path, title.trim().replace(/\s+/g, " "), color, periods);
      return label ? { ...course, platform: label } : course;
    });
  const { courses } = syncPlatform({
    years: [year],
    courses: made,
    events,
    today,
    skip: [],
  });
  return made.map((course) => {
    const filled = courses.get(course.path) ?? course;
    const seen = markSeen(filled) ?? filled;
    return {
      ...seen,
      deadlines: seen.deadlines.map((one) =>
        one.due < today ? { ...one, status: "handed-in" as const } : one,
      ),
      items: seen.items.map((one) => (one.on < today ? { ...one, done: one.on } : one)),
    };
  });
}

/** The names in a text with one on each line, each once. */
export function typedCourses(text: string): string[] {
  const seen = new Set<string>();
  return text.split(/\r?\n/).flatMap((line) => {
    const title = line
      .replace(/^\s*[-*•]\s+/, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    if (!title || seen.has(plain(title))) return [];
    seen.add(plain(title));
    return [title];
  });
}
