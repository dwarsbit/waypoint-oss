import { firstYearDays } from "@scholarkit/account-menu/starts";
import { t } from "@scholarkit/i18n";
import { OTHER, planName } from "./degrees";
import { coursesToAdd, type CourseToAdd } from "./find-courses";
import type { PlatformEvent } from "./ics";
import { writeChecked } from "./use-platform";
import {
  DEGREE_FILE,
  currentPeriod,
  newDegreeFile,
  readDegree,
  weekOf,
  writeCourse,
  writeDegree,
  writeYear,
  YEAR_FILE,
  yearFolderFor,
  type Day,
  type Period,
  type Split,
  type Year,
} from "./year";

/**
 * Setting up a study plan, in two steps: what someone studies, and their courses. The screens
 * are in components/Setup.tsx, and in components/phone/PhoneSetup.tsx for the phone.
 */

/** Step 1 as filled in. */
export interface Studies {
  /** A degree's name, OTHER, or empty while none is chosen. */
  degree: string;
  ownDegree: string;
  subject: string;
  /** The number of the year, or OTHER. */
  year: string;
  ownYear: string;
  /** How the periods were made; "custom" once one was changed. */
  split: Split | "custom";
  starts: Day;
  ends: Day;
  periods: Period[];
}

/** Step 1 as it opens: the first year, on the days of the year that runs now. */
export function firstStudies(split: (starts: Day, ends: Day) => Period[]): Studies {
  const { starts, ends } = firstYearDays();
  return {
    degree: "",
    ownDegree: "",
    subject: "",
    year: "1",
    ownYear: "",
    split: "semesters",
    starts,
    ends,
    periods: split(starts, ends),
  };
}

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

/** What the study plan is called: "Psychology BSc". */
export const nameOf = ({ degree, ownDegree, subject }: Studies) =>
  planName(tidy(subject), degree === OTHER ? tidy(ownDegree) : degree).slice(0, 120);

/** What the year is called: "Year 2", or a name of one's own. */
export const yearNameOf = ({ year, ownYear }: Studies) =>
  year === OTHER ? tidy(ownYear) : t("Year {number}", { number: Number(year) });

/** The year of step 1, in the folder it gets. */
export function yearOf(studies: Studies): Year {
  const name = yearNameOf(studies);
  return {
    folder: yearFolderFor(name, []),
    name,
    starts: studies.starts,
    ends: studies.ends,
    periods: studies.periods
      .map((period) => ({
        name: tidy(period.name),
        starts: period.starts,
        ends: period.ends,
      }))
      .sort((a, b) => a.starts.localeCompare(b.starts)),
  };
}

/** Where today falls in the year, to check its days by. */
export function todayIn(year: Year, today: Day): string {
  if (today < year.starts) return t("This year hasn't started yet.");
  if (today > year.ends) return t("This year is over.");
  const period = currentPeriod(year, today);
  if (year.periods.length === 0)
    return t("Today is in week {week}.", { week: weekOf(year, today) });
  if (!period || today < period.starts || today > period.ends)
    return t("Today is between two periods.");
  return t("Today is in week {week} of {period}.", {
    week: weekOf(period, today),
    period: period.name,
  });
}

/** The first files of a study plan with this year. */
export const yearFiles = (year: Year): Record<string, string> => ({
  [DEGREE_FILE]: newDegreeFile(),
  [`${year.folder}/${YEAR_FILE}`]: writeYear(undefined, year),
});

/** What step 2 gives: the courses, and the calendar they came from. */
export interface SetUpCourses {
  add: CourseToAdd[];
  events: PlatformEvent[];
  /** The calendar link to keep in step with; empty for none. */
  link: string;
  /** What the calendar names that is no course of theirs. */
  skip: string[];
}

/** The files that step 2 adds to a study plan or changes in it, by path. */
export function courseFiles(
  files: Record<string, string>,
  year: Year,
  { add, events, link, skip }: SetUpCourses,
  today: Day,
): Record<string, string> {
  const made: Record<string, string> = {};
  for (const course of coursesToAdd({ add, events, year, taken: files, today }))
    made[course.path] = writeCourse(course);
  if (link) {
    const settings = readDegree(files[DEGREE_FILE]);
    const before = settings.calendar === link ? settings.skip : [];
    made[DEGREE_FILE] = writeDegree(files[DEGREE_FILE], {
      calendar: link,
      skip: [...new Set([...before, ...skip])],
    });
    writeChecked(link, Date.now());
  }
  return made;
}

/**
 * What Waypoint shows when a study plan that was just made opens: the courses still to add, the
 * dialog that was chosen instead, or what else there is to set up.
 */
export type SetupNext = "courses" | "import" | "template" | "left";
const NEXT: SetupNext[] = ["courses", "import", "template", "left"];

const nextKey = (plan: string) => `waypoint.setup.${plan}`;

/** What is next for a study plan, by its id or folder; null once it is set up. */
export function readSetupNext(plan: string | undefined): SetupNext | null {
  if (!plan) return null;
  try {
    const next = localStorage.getItem(nextKey(plan));
    return NEXT.find((one) => one === next) ?? null;
  } catch {
    return null;
  }
}

export function writeSetupNext(plan: string | undefined, next: SetupNext | null) {
  if (!plan) return;
  try {
    if (next) localStorage.setItem(nextKey(plan), next);
    else localStorage.removeItem(nextKey(plan));
  } catch {
    // Without storage the study plan opens as any other.
  }
}
