import {
  addDays,
  FORMAT,
  FRONT_MATTER,
  isDay,
  mondayOf,
  newDegreeFile,
  readMinutes,
  unquote,
  writeMinutes,
  type Day,
} from "./year";

/** Minutes to study on each day of a week, Monday first. */
export type Hours = number[];

/**
 * What one week asks of its plan, in words the file keeps: `no reading on Fri` keeps work off a
 * day, `Essay 2 first` puts work before the rest. `what` is a kind of work, or the name of a
 * course, a deadline or a thing to do.
 */
export type Wish =
  { kind: "avoid"; what: string; weekday: number } | { kind: "first"; what: string };

/** What one week does differently. */
export interface StudyWeek {
  /** Minutes by weekday (0 is Monday), only for the days that differ. */
  hours: Partial<Record<number, number>>;
  wishes: Wish[];
}

/** How someone studies, in `degree.md`: for Plan my week. */
export interface StudySettings {
  /** A normal week; null until it is set. */
  hours: Hours | null;
  /** Whether weak spots before an exam get time to review them. */
  reviews: boolean;
  /** The weeks that differ, by their Monday. */
  weeks: Record<Day, StudyWeek>;
}

/** What the hours start from the first time: two hours on weekdays, one on Sunday. */
export const FIRST_HOURS: Hours = [120, 120, 120, 120, 120, 0, 60];

/** Weeks this long ago are left out when the settings are written. */
export const KEPT_WEEKS = 4;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LINE = /^study (hours|reviews|wishes)(?:[ \t]+(\d{4}-\d{2}-\d{2}))?:[ \t]*(.*)$/i;

/** `Mon 2 h, Sat 0`, as minutes by weekday. */
function readDays(value: string): Partial<Record<number, number>> {
  const days: Partial<Record<number, number>> = {};
  for (const part of value.split(",")) {
    const found = /^([a-z]{3})[a-z]*[ \t]+(.+)$/i.exec(part.trim());
    const weekday = found
      ? WEEKDAYS.findIndex((name) => name.toLowerCase() === found[1].toLowerCase())
      : -1;
    if (!found || weekday < 0) continue;
    const minutes = found[2].trim() === "0" ? 0 : readMinutes(found[2]);
    if (minutes !== null) days[weekday] = Math.min(minutes, 24 * 60);
  }
  return days;
}

const writeDays = (days: Partial<Record<number, number>>) =>
  WEEKDAYS.flatMap((name, n) => {
    const minutes = days[n];
    return minutes === undefined
      ? []
      : [`${name} ${minutes > 0 ? writeMinutes(minutes) : "0"}`];
  }).join(", ");

function readWish(text: string): Wish | null {
  const avoid = /^no[ \t]+(.+)[ \t]+on[ \t]+([a-z]{3})[a-z]*$/i.exec(text.trim());
  if (avoid) {
    const weekday = WEEKDAYS.findIndex(
      (name) => name.toLowerCase() === avoid[2].toLowerCase(),
    );
    return weekday < 0 ? null : { kind: "avoid", what: avoid[1].trim(), weekday };
  }
  const first = /^(.+)[ \t]+first$/i.exec(text.trim());
  return first ? { kind: "first", what: first[1].trim() } : null;
}

const writeWish = (wish: Wish) =>
  wish.kind === "avoid"
    ? `no ${wish.what} on ${WEEKDAYS[wish.weekday]}`
    : `${wish.what} first`;

/** The study hours in `degree.md`. */
export function readStudy(source: string | undefined): StudySettings {
  const front = source ? (FRONT_MATTER.exec(source)?.[1] ?? "") : "";
  const study: StudySettings = { hours: null, reviews: true, weeks: {} };
  const weekOf = (monday: Day) => (study.weeks[monday] ??= { hours: {}, wishes: [] });
  for (const line of front.split(/\r?\n/)) {
    const found = LINE.exec(line);
    if (!found) continue;
    const [, key, day, raw] = found;
    const what = key.toLowerCase();
    const value = unquote(raw);
    if (day !== undefined && !isDay(day)) continue;
    if (what === "reviews") study.reviews = !/^(off|no|false)$/i.test(value);
    else if (what === "hours" && day) weekOf(mondayOf(day)).hours = readDays(value);
    else if (what === "hours") {
      const days = readDays(value);
      study.hours = WEEKDAYS.map((_, n) => days[n] ?? 0);
    } else if (day)
      weekOf(mondayOf(day)).wishes = [...raw.matchAll(/"((?:[^"\\]|\\.)*)"/g)].flatMap(
        (one) => readWish(unquote(`"${one[1]}"`)) ?? [],
      );
  }
  return study;
}

/** `degree.md` with these study hours, and everything else in it as it was. */
export function writeStudy(
  source: string | undefined,
  study: StudySettings,
  today: Day,
): string {
  const text = source ?? newDegreeFile();
  const match = FRONT_MATTER.exec(text);
  const front = (match?.[1] ?? `waypoint: ${FORMAT}`)
    .split(/\r?\n/)
    .filter((line) => !LINE.test(line));
  if (study.hours) {
    const set = study.hours.flatMap((minutes, n) =>
      minutes > 0 ? [[n, minutes]] : [],
    );
    front.push(
      `study hours: ${set.length > 0 ? writeDays(Object.fromEntries(set) as Record<number, number>) : "Mon 0"}`,
    );
  }
  if (!study.reviews) front.push("study reviews: off");
  const since = addDays(mondayOf(today), -7 * KEPT_WEEKS);
  for (const [monday, week] of Object.entries(study.weeks).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (monday < since) continue;
    const hours = writeDays(week.hours);
    if (hours) front.push(`study hours ${monday}: ${hours}`);
    if (week.wishes.length > 0)
      front.push(
        `study wishes ${monday}: ${week.wishes
          .map((wish) => JSON.stringify(writeWish(wish)))
          .join(", ")}`,
      );
  }
  const rest = match ? text.slice(match[0].length) : text;
  return `---\n${front.join("\n")}\n---\n${rest}`;
}

/** The minutes of each day of the week that starts on `monday`, Monday first. */
export const hoursOf = (study: StudySettings, monday: Day): Hours => {
  const base = study.hours ?? FIRST_HOURS;
  const week = study.weeks[monday]?.hours ?? {};
  return base.map((minutes, n) => week[n] ?? minutes);
};

/** These settings with one week changed; days as in a normal week are left out. */
export function withWeek(
  study: StudySettings,
  monday: Day,
  change: (week: StudyWeek) => StudyWeek,
): StudySettings {
  const next = change(study.weeks[monday] ?? { hours: {}, wishes: [] });
  const base = study.hours ?? FIRST_HOURS;
  const hours = Object.fromEntries(
    Object.entries(next.hours).filter(([n, minutes]) => minutes !== base[Number(n)]),
  );
  const weeks = { ...study.weeks };
  if (Object.keys(hours).length > 0 || next.wishes.length > 0)
    weeks[monday] = { hours, wishes: next.wishes };
  else delete weeks[monday];
  return { ...study, weeks };
}

export const sameWish = (a: Wish, b: Wish) =>
  a.kind === b.kind &&
  a.what.toLowerCase() === b.what.toLowerCase() &&
  (a.kind === "avoid" ? a.weekday : null) === (b.kind === "avoid" ? b.weekday : null);
