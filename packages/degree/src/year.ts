import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { quizSubjects, type QuizSubject } from "@scholarkit/contracts";
import {
  addDays,
  daysBetween,
  isDay,
  mondayOf,
  PROPERTY,
  readMinutes,
  readNotesPageRef,
  readStep,
  TIME,
  withIds,
  writeMinutes,
  writeNotesPageRef,
  writeStep,
  type Day,
  type NotesPageRef,
  type Span,
  type Step,
} from "./parts";
import {
  meetingHeading,
  meetingsByDay,
  readChapter,
  readMeeting,
  readThesis,
  withChapterIds,
  withMeetingIds,
  writeChapter,
  writeMeeting,
  writeThesis,
  type Chapter,
  type Meeting,
  type Thesis,
} from "./thesis";
import { readInternship, writeInternship, type Internship } from "./internship";

export {
  addDays,
  dateOf,
  daysBetween,
  dayOf,
  isDay,
  mondayOf,
  readMinutes,
  readNotesPageRef,
  writeMinutes,
  writeNotesPageRef,
  type Day,
  type NotesPageRef,
  type Span,
  type Step,
} from "./parts";

/**
 * A degree as files, as docs/format.md specifies: `degree.md`, and a folder
 * a year with `year.md` (its days and periods) and one Markdown file a
 * course with its deadlines. Reading keeps what Waypoint doesn't know, so
 * writing it back changes only what was changed.
 */

/** The version of the format this Waypoint writes. */
export const FORMAT = 1;
export const DEGREE_FILE = "degree.md";
export const YEAR_FILE = "year.md";

/** A semester, trimester, block or quarter of the year. */
export interface Period extends Span {
  name: string;
}

export interface Year extends Span {
  /** Its folder: the year's courses are in it. */
  folder: string;
  /** Such as "Year 1": the title in `year.md`, or the folder's name. */
  name: string;
  /** In order; none for a year that isn't split up. */
  periods: Period[];
}

// ---------- Weeks ----------

/** The week of a span a day falls in: 1 for the first, 0 or less before it. */
export function weekOf(span: Span, day: Day): number {
  return Math.floor(daysBetween(mondayOf(span.starts), mondayOf(day)) / 7) + 1;
}

/** How many weeks a span has. */
export function weeksIn(span: Span): number {
  return Math.max(1, weekOf(span, span.ends));
}

/** The Monday of a week of a span. */
export const mondayOfWeek = (span: Span, week: number): Day =>
  addDays(mondayOf(span.starts), (week - 1) * 7);

// ---------- year.md ----------

export const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/;
const PERIOD =
  /^[-*][ \t]+(.+?)[ \t]+·[ \t]+(\d{4}-\d{2}-\d{2})[ \t]+to[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*$/;
const PERIODS_HEADING = /^##[ \t]+periods[ \t]*$/i;

/** `degree.md` for a new degree: it says the project is one, and in which version of the format. */
export const newDegreeFile = () => `---\nwaypoint: ${FORMAT}\n---\n`;

/** A front matter value without its quotes: `"a b"` and `'a b'` are `a b`. */
export function unquote(value: string): string {
  const text = value.trim();
  if (text.startsWith('"')) {
    try {
      return String(JSON.parse(text));
    } catch {
      return text.slice(1, -1);
    }
  }
  return text.replace(/^'(.*)'$/, "$1");
}

/** What `degree.md` holds besides the version: the learning platform's calendar. */
export interface DegreeSettings {
  /** The calendar link of the learning platform; empty for none. */
  calendar: string;
  /** The platform's labels whose events belong to no course, as answered once. */
  skip: string[];
}

/** `"a", "b"`: quoted values, one after another. */
const readList = (value: string) =>
  [...value.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((found) => unquote(`"${found[1]}"`));

/** The settings in `degree.md`. */
export function readDegree(source: string | undefined): DegreeSettings {
  const front = source ? (FRONT_MATTER.exec(source)?.[1] ?? "") : "";
  const settings: DegreeSettings = { calendar: "", skip: [] };
  for (const line of front.split(/\r?\n/)) {
    const calendar = /^calendar:[ \t]*(.*)$/i.exec(line);
    const skip = /^calendar skip:[ \t]*(.*)$/i.exec(line);
    if (skip) settings.skip = readList(skip[1]);
    else if (calendar) settings.calendar = unquote(calendar[1]);
  }
  return settings;
}

/** `degree.md` with these settings, and everything else in it as it was. */
export function writeDegree(
  source: string | undefined,
  settings: DegreeSettings,
): string {
  const text = source ?? newDegreeFile();
  const match = FRONT_MATTER.exec(text);
  const front = (match?.[1] ?? `waypoint: ${FORMAT}`)
    .split(/\r?\n/)
    .filter((line) => !/^calendar( skip)?:/i.test(line));
  if (settings.calendar.trim()) front.push(`calendar: ${settings.calendar.trim()}`);
  if (settings.skip.length)
    front.push(
      `calendar skip: ${settings.skip.map((one) => JSON.stringify(one)).join(", ")}`,
    );
  const rest = match ? text.slice(match[0].length) : text;
  return `---\n${front.join("\n")}\n---\n${rest}`;
}

/** The year in a folder, from its `year.md`, or null when it has no days Waypoint can read. */
export function readYear(folder: string, source: string | undefined): Year | null {
  if (source === undefined) return null;
  const match = FRONT_MATTER.exec(source);
  if (!match) return null;
  const value = (key: string) =>
    new RegExp(`^${key}:[ \\t]*["']?([^"'\\s]*)["']?[ \\t]*$`, "m").exec(match[1])?.[1];
  const title = readPage(source).title.trim();
  const starts = value("starts");
  const ends = value("ends");
  if (!starts || !ends || !isDay(starts) || !isDay(ends) || ends < starts) return null;

  const periods: Period[] = [];
  let inPeriods = false;
  for (const line of source.slice(match[0].length).split(/\r?\n/)) {
    if (/^#{1,2}[ \t]/.test(line)) inPeriods = PERIODS_HEADING.test(line);
    else if (inPeriods) {
      const found = PERIOD.exec(line);
      if (found && isDay(found[2]) && isDay(found[3]) && found[2] <= found[3])
        periods.push({ name: found[1].trim(), starts: found[2], ends: found[3] });
    }
  }
  periods.sort((a, b) => a.starts.localeCompare(b.starts));
  return { folder, name: title || folder, starts, ends, periods };
}

/** `year.md` with this year, keeping its other lines and sections. */
export function writeYear(source: string | undefined, year: Year): string {
  const match = source === undefined ? null : FRONT_MATTER.exec(source);
  const known = /^(waypoint|title|starts|ends):/;
  const others = match
    ? match[1].split(/\r?\n/).filter((line) => line.trim() && !known.test(line))
    : [];
  const body = match ? source!.slice(match[0].length) : (source ?? "");
  // The body without its periods section, which is written anew.
  const kept: string[] = [];
  let inPeriods = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^#{1,2}[ \t]/.test(line)) inPeriods = PERIODS_HEADING.test(line);
    if (!inPeriods) kept.push(line);
  }
  const rest = kept.join("\n").trim();
  const title = writePage({ title: year.name.trim(), properties: "", markdown: "" })
    .split("\n")
    .find((line) => line.startsWith("title:"));
  const lines = [
    ...(title ? [title] : []),
    `starts: ${year.starts}`,
    `ends: ${year.ends}`,
    ...others,
  ];
  const sections = [
    ...(year.periods.length > 0
      ? [
          [
            "## Periods",
            "",
            ...year.periods.map(
              (period) =>
                `- ${period.name.trim()} · ${period.starts} to ${period.ends}`,
            ),
          ].join("\n"),
        ]
      : []),
    ...(rest ? [rest] : []),
  ];
  return `---\n${lines.join("\n")}\n---\n${sections.length ? `\n${sections.join("\n\n")}\n` : ""}`;
}

/** The period a day falls in, or null: between periods, or in a year without them. */
export function periodOn(year: Year, day: Day): Period | null {
  return (
    year.periods.find((period) => period.starts <= day && day <= period.ends) ?? null
  );
}

/** The period to show on a day: the one it falls in, else the next, else the last. */
export function currentPeriod(year: Year, day: Day): Period | null {
  return (
    periodOn(year, day) ??
    year.periods.find((period) => period.starts > day) ??
    year.periods[year.periods.length - 1] ??
    null
  );
}

export type Split = "none" | "semesters" | "trimesters" | "blocks";

const SPLITS: Record<Exclude<Split, "none">, { count: number; name: string }> = {
  semesters: { count: 2, name: "Semester" },
  trimesters: { count: 3, name: "Trimester" },
  blocks: { count: 4, name: "Block" },
};

/**
 * A year's days split into periods of whole weeks, as near equal as they come:
 * a start to change by hand where the real calendar differs. `names` gives the
 * word for a period in the reader's language, such as "Semester".
 */
export function splitYear(
  span: Span,
  split: Split,
  names: Record<Exclude<Split, "none">, string> = {
    semesters: SPLITS.semesters.name,
    trimesters: SPLITS.trimesters.name,
    blocks: SPLITS.blocks.name,
  },
): Period[] {
  if (split === "none") return [];
  const { count } = SPLITS[split];
  const weeks = weeksIn(span);
  const periods: Period[] = [];
  let week = 1;
  for (let n = 1; n <= count; n++) {
    const length = Math.round((weeks - week + 1) / (count - n + 1));
    const starts = n === 1 ? span.starts : mondayOfWeek(span, week);
    week += Math.max(1, length);
    const ends = n === count ? span.ends : addDays(mondayOfWeek(span, week), -1);
    if (starts > span.ends) break;
    periods.push({
      name: `${names[split]} ${n}`,
      starts,
      ends: ends < starts ? starts : ends,
    });
  }
  return periods;
}

// ---------- Courses ----------

export const COLORS = [
  "blue",
  "violet",
  "pink",
  "green",
  "orange",
  "teal",
  "red",
  "gray",
] as const;
export type CourseColor = (typeof COLORS)[number];

export type DeadlineKind = "exam" | "hand-in" | "presentation";
export const KINDS: DeadlineKind[] = ["exam", "hand-in", "presentation"];

export type DeadlineStatus = "not-started" | "in-progress" | "ready" | "handed-in";
export const STATUSES: DeadlineStatus[] = [
  "not-started",
  "in-progress",
  "ready",
  "handed-in",
];

export interface Deadline {
  /** Unique in its course: the name, with a number after it when two share one. */
  id: string;
  title: string;
  kind: DeadlineKind;
  due: Day;
  /** `HH:MM`, or null for the whole day. */
  time: string | null;
  /** As written: "25%", "pass or fail". */
  weight: string;
  /** The grade it got, as written: "7.5", "82%", "B+", "2:1". Empty until it is marked. */
  grade?: string;
  status: DeadlineStatus;
  length: string;
  handIn: string;
  /** The document it is written in, in Cursive or Polemic in the account; absent for none. */
  document?: DocumentRef | null;
  /** The learning platform's event it comes from, and what changed until it is seen. */
  calendar?: CalendarRef | null;
  /** The template it comes from, by its id there, and what the teacher changed until it is seen. */
  template?: TemplateRef | null;
  /** The paragraphs after the list, as Markdown. */
  notes: string;
  steps: Step[];
  /** Lines of the list Waypoint doesn't know, kept as written. */
  otherLines: string[];
  /** Lines of the plan that aren't steps, kept as written. */
  otherPlanLines: string[];
}

/** How a course's grades are given: 1 to 10, a percentage, US letters or UK classes. */
export type Scale = "ten" | "percent" | "letters" | "uk";
export const SCALES: Scale[] = ["ten", "percent", "letters", "uk"];

const SCALE_TEXT: Record<Scale, string> = {
  ten: "1 to 10",
  percent: "percentage",
  letters: "letters",
  uk: "uk classes",
};

/** A scale as `grading` names it: "1 to 10", "percentage", "letters" or "uk classes". */
export function readScale(value: string): Scale | null {
  const text = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (/^(1 ?(to|-) ?10|10)$/.test(text)) return "ten";
  if (/^(percentage|percent|%)$/.test(text)) return "percent";
  if (/^((us )?letters?|letter grades)$/.test(text)) return "letters";
  if (/^(uk( classes)?|classes|uk marks)$/.test(text)) return "uk";
  return null;
}

export const writeScale = (scale: Scale) => SCALE_TEXT[scale];

/** The periods a course runs in: from one to another, both included. One period has both the same. */
export interface CoursePeriods {
  from: string;
  to: string;
}

export interface Course {
  path: string;
  title: string;
  color: CourseColor;
  /** By the periods' names; null when it runs all year. */
  periods: CoursePeriods | null;
  /** How its grades are given; null or absent for the scale its grades suggest. */
  scale?: Scale | null;
  /** The lowest grade that passes, as written in its scale; empty for the scale's own. */
  pass?: string;
  /** The grade someone aims for, as written; empty for none. */
  goal?: string;
  /** What passing it is worth, such as 6 (ECTS); null or absent when unknown. */
  credits?: number | null;
  /** Its notes: a Cursive project in the account, by id, with a page per lecture. */
  notes?: string | null;
  /** The learning platform's name for it, as its calendar labels its events; empty for none. */
  platform?: string;
  /** How Primer's Practice asks its questions: a subject pack; null or absent picks it from the names. */
  subject?: QuizSubject | null;
  /** The template it was added from; null or absent for none. */
  template?: CourseTemplate | null;
  /** The quizzes a teacher gave with that template which Waypoint put in; absent for none. */
  quizzes?: CourseQuiz[];
  deadlines: Deadline[];
  /** Its readings, exercises and lectures, as the file has them. */
  items: TrackerItem[];
  /** Front matter lines Waypoint doesn't know. */
  properties: string;
  /** What comes before the first `##` section. */
  intro: string;
  /** The `##` sections in the file's order: Waypoint's own, and others as written. */
  sections: CourseSection[];
  /** Headings under `## Deadlines` that aren't deadlines Waypoint can read, kept as written. */
  otherDeadlines: string;
  /** Headings under `## Tracker` that aren't items Waypoint can read, kept as written. */
  otherItems: string;
  /** What its exams ask about, with how each went when it was checked. */
  topics: Topic[];
  /** What comes under `## Topics` before its first topic, kept as written. */
  otherTopics: string;
  /** When it is worked on, as Plan my week planned it; absent for none. */
  sittings?: Sitting[];
  /** Lines under `## Week plan` that aren't sittings Waypoint can read, kept as written. */
  otherSittings?: string;
  /** The plan of the thesis it is; null or absent for any other course. */
  thesis?: Thesis | null;
  /** The internship it is; null or absent for any other course. */
  internship?: Internship | null;
}

/**
 * What a sitting works on: a tracker item, a step of a plan, a topic to review, or for a thesis
 * a chapter to write, something to revise with its feedback, or a meeting to prepare.
 */
export type SittingKind = ItemKind | "step" | "review" | "write" | "revise" | "meeting";

/** Work planned on a day, by Plan my week or by hand. */
export interface Sitting {
  day: Day;
  minutes: number;
  kind: SittingKind;
  /** The id of the item, topic, chapter or meeting, or the step's text. */
  of: string;
  /** For a step: the id of the deadline, chapter or meeting that has it. Empty for the rest. */
  deadline: string;
  done: boolean;
}

/** How sure someone is of a topic, from sure to not. */
export type Rating = "solid" | "fairly-sure" | "getting-there" | "shaky";
export const RATINGS: Rating[] = ["solid", "fairly-sure", "getting-there", "shaky"];

/** One time a topic was checked: a score from a source, or a self-rating. */
export interface Check {
  on: Day;
  /** Where it came from, as written: "Problem set 3", "Primer", "Self". */
  source: string;
  /** A score, such as 2 of 5; null for a self-rating. */
  score: Progress | null;
  /** How sure someone said they were; null for a score. */
  rating: Rating | null;
  /** What went wrong, or anything else about it. */
  note: string;
}

/** What an exam asks about, with how each check of it went. */
export interface Topic {
  id: string;
  title: string;
  /** The lecture or week it was taught in, as written: "5", "Week 3". */
  lecture: string;
  /** The exam that covers it, by name; empty when every exam of the course does. */
  for: string;
  /** What it takes in, as written. */
  covers: string;
  /** The template it comes from, and what the teacher changed until it is seen. */
  template?: TemplateRef | null;
  notes: string;
  /** Oldest first. */
  checks: Check[];
  otherLines: string[];
  otherCheckLines: string[];
}

/** A `##` section of a course: Waypoint's own, or one it doesn't know. */
export type CourseSection =
  | { kind: "deadlines" }
  | { kind: "tracker" }
  | { kind: "topics" }
  | { kind: "week-plan" }
  | { kind: "thesis" }
  | { kind: "chapters" }
  | { kind: "meetings" }
  | { kind: "internship" }
  | { kind: "other"; text: string };

export type ItemKind = "reading" | "exercise" | "lecture";
export const ITEM_KINDS: ItemKind[] = ["reading", "exercise", "lecture"];

/** How far an item is: pages read of a reading, questions done of an exercise. */
export interface Progress {
  done: number;
  total: number;
}

/** A reading, an exercise or a lecture, on a day. */
export interface TrackerItem {
  /** Unique in its course: the name, with a number after it when two share one. */
  id: string;
  title: string;
  kind: ItemKind;
  on: Day;
  /** `HH:MM`, or null for any time that day. */
  time: string | null;
  progress: Progress | null;
  /** About how long it takes, in minutes. */
  takes: number | null;
  where: string;
  /** A lecture's recording: its link, or "yes". Empty when it has none. */
  recording: string;
  /** The name of the deadline it works towards. */
  for: string;
  /** For a reading: the Binder item it is, in the Scholarkit account. */
  binder?: BinderRef | null;
  /** For a reading: its DOI or ISBN, as written, to look it up when it goes to Binder. */
  doi?: string;
  isbn?: string;
  /** For a lecture: its page in the course's notes, by file id and where it was. */
  page?: NotesPageRef | null;
  /** The learning platform's event it comes from, and what changed until it is seen. */
  calendar?: CalendarRef | null;
  /** The template it comes from, and what the teacher changed until it is seen. */
  template?: TemplateRef | null;
  /** For an exercise: the address of the teacher's quiz in Primer it is. */
  quiz?: string;
  /** The day it was done; null while it isn't. */
  done: Day | null;
  notes: string;
  otherLines: string[];
}

/**
 * What the learning platform changed, until it is seen: a new event, one that moved (from
 * its day and time then), or one the platform no longer has.
 */
export type CalendarChange =
  | { kind: "new" }
  | { kind: "moved"; from: Day; time: string | null }
  /** Seen or not, it stays marked: the platform doesn't have it. */
  | { kind: "removed"; seen?: boolean };

/** An event of the learning platform's calendar: its id there, and what changed. */
export interface CalendarRef {
  id: string;
  change: CalendarChange | null;
}

/** "new", "moved from 2027-03-30 17:00", "removed" or "removed, seen", as `Calendar change` holds it. */
export function readCalendarChange(value: string): CalendarChange | null {
  const text = value.trim().toLowerCase();
  if (text === "new") return { kind: "new" };
  if (text === "removed") return { kind: "removed" };
  if (/^removed,?[ \t]+seen$/.test(text)) return { kind: "removed", seen: true };
  const moved = /^moved from[ \t]+(\d{4}-\d{2}-\d{2})(?:[ \t]+(\d{2}:\d{2}))?$/.exec(
    text,
  );
  return moved && isDay(moved[1])
    ? {
        kind: "moved",
        from: moved[1],
        time: moved[2] && TIME.test(moved[2]) ? moved[2] : null,
      }
    : null;
}

export const writeCalendarChange = (change: CalendarChange) =>
  change.kind === "moved"
    ? `moved from ${change.from}${change.time ? ` ${change.time}` : ""}`
    : change.kind === "removed" && change.seen
      ? "removed, seen"
      : change.kind;

/** The `Calendar` and `Calendar change` lines of a deadline or an item. */
const calendarLines = (ref: CalendarRef | null | undefined) =>
  ref
    ? [
        `- Calendar: ${ref.id}`,
        ...(ref.change
          ? [`- Calendar change: ${writeCalendarChange(ref.change)}`]
          : []),
      ]
    : [];

/**
 * Where a deadline, an item or a topic comes from in a template: its id there,
 * and what the teacher changed, until it is seen. The changes are those of the
 * learning platform: new, moved or removed.
 */
export interface TemplateRef {
  id: string;
  change: CalendarChange | null;
}

/** The `Template` and `Template change` lines of a deadline, an item or a topic. */
const templateLines = (ref: TemplateRef | null | undefined) =>
  ref?.id
    ? [
        `- Template: ${ref.id}`,
        ...(ref.change
          ? [`- Template change: ${writeCalendarChange(ref.change)}`]
          : []),
      ]
    : [];

/** Reads a `Template` or `Template change` line into `entry.template`; false when it can't. */
function readTemplateLine(
  entry: { template?: TemplateRef | null },
  name: string,
  value: string,
): boolean {
  if (/change/i.test(name)) {
    const change = readCalendarChange(value);
    if (!change) return false;
    entry.template = { id: entry.template?.id ?? "", change };
    return true;
  }
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(value)) return false;
  entry.template = { id: value, change: entry.template?.change ?? null };
  return true;
}

/**
 * The template a course comes from: its address, the version it has, its course
 * there, and whether it follows the teacher's changes.
 */
export interface CourseTemplate {
  /** As `scholark.it/@a-jansen/cog-neuro`, or a file's name for one added from a file. */
  source: string;
  version: number;
  /** The course's path in the template, as `Year 2/Cognitive neuroscience.md`. */
  course: string;
  /** Its periods by name that a period of this year stands for, when the names differ. */
  periods: Record<string, string>;
  /** False once the student turned the teacher's changes off. */
  updates: boolean;
}

/** "Semester 2 = Block 3, Semester 1 = Block 1", as `template periods` holds it. */
function readPeriodMap(value: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const pair of value.split(",")) {
    const [from = "", to = ""] = pair.split("=").map((part) => part.trim());
    if (from && to) map[from] = to;
  }
  return map;
}

const writePeriodMap = (map: Record<string, string>) =>
  Object.entries(map)
    .map(([from, to]) => `${from} = ${to}`)
    .join(", ");

/** A teacher's quiz or assignment Waypoint put in a course (class-work.ts), as it was then. */
export interface CourseQuiz {
  /** Its id, which its tracker item has as `Template`. */
  id: string;
  /** The day and time it was due; null for none. */
  due: { day: Day; time: string | null } | null;
  /** The day of the last result that was counted; null before one. */
  answered: Day | null;
  /** For an assignment: the day it was first seen as handed in. */
  handedIn?: Day;
}

const COURSE_QUIZ =
  /^([A-Za-z0-9_-]{1,40})(?:[ \t]+due[ \t]+(\d{4}-\d{2}-\d{2})(?:[ \t]+(\d{2}:\d{2}))?)?(?:[ \t]+handed in[ \t]+(\d{4}-\d{2}-\d{2}))?(?:[ \t]+answered[ \t]+(\d{4}-\d{2}-\d{2}))?$/;

/** "Ab12 due 2027-03-23, Cd34 due 2027-03-30 17:00 answered 2027-03-29", as `quizzes` holds it; null when it can't be read. */
function readCourseQuizzes(value: string): CourseQuiz[] | null {
  const found = value.split(",").map((one) => COURSE_QUIZ.exec(one.trim()));
  if (found.some((one) => !one)) return null;
  return found.map((one) => {
    const [, id, day, time, handedIn, answered] = one!;
    return {
      id,
      due:
        day && isDay(day) ? { day, time: time && TIME.test(time) ? time : null } : null,
      answered: answered && isDay(answered) ? answered : null,
      ...(handedIn && isDay(handedIn) ? { handedIn } : {}),
    };
  });
}

const writeCourseQuizzes = (quizzes: CourseQuiz[]) =>
  quizzes
    .map(({ id, due, answered, handedIn }) =>
      [
        id,
        ...(due ? [`due ${due.day}${due.time ? ` ${due.time}` : ""}`] : []),
        ...(handedIn ? [`handed in ${handedIn}`] : []),
        ...(answered ? [`answered ${answered}`] : []),
      ].join(" "),
    )
    .join(", ");

/** "cursive/<project>", as a course's `notes` holds it: the project's id, or null. */
export function readNotesProject(value: string): string | null {
  return /^cursive\/([A-Za-z0-9_-]{1,64})$/i.exec(value.trim())?.[1] ?? null;
}

/** A document in the account: the app it is written in and its project id. */
export interface DocumentRef {
  app: "cursive" | "polemic";
  project: string;
}

/** "<app>/<project>", as the `Document` key holds it: `cursive/Ab12…`. */
export function readDocumentRef(value: string): DocumentRef | null {
  const found = /^(cursive|polemic)\/([A-Za-z0-9_-]{1,64})$/i.exec(value.trim());
  return found
    ? { app: found[1].toLowerCase() as DocumentRef["app"], project: found[2] }
    : null;
}

export const writeDocumentRef = (ref: DocumentRef) => `${ref.app}/${ref.project}`;

/** A Binder item in the account: its binder's project id, its file id and its path then. */
export interface BinderRef {
  binder: string;
  item: string;
  /** Where it was, as `items/Clark 2013.md`: it finds the item when its id changed. */
  path: string;
}

/** "<binder>/<item> · <path>", as the `Binder` key holds it. */
export function readBinderRef(value: string): BinderRef | null {
  const found = /^([A-Za-z0-9_-]+)\/([^\s/·]+)(?:[ \t]+·[ \t]+(.+))?$/.exec(
    value.trim(),
  );
  return found
    ? { binder: found[1], item: found[2], path: found[3]?.trim() ?? "" }
    : null;
}

export const writeBinderRef = (ref: BinderRef) =>
  `${ref.binder}/${ref.item}${ref.path ? ` · ${ref.path}` : ""}`;

/** Whether a file is a course of the year in `folder`. */
export const isCoursePath = (path: string, folder: string) =>
  path.startsWith(`${folder}/`) &&
  path.toLowerCase().endsWith(".md") &&
  !path.slice(folder.length + 1).includes("/") &&
  path.slice(folder.length + 1).toLowerCase() !== YEAR_FILE;

const fileTitle = (path: string) =>
  path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "");

const KEYS: Record<string, keyof Deadline> = {
  kind: "kind",
  due: "due",
  weight: "weight",
  status: "status",
  length: "length",
  "hand in": "handIn",
  grade: "grade",
  document: "document",
  calendar: "calendar",
  "calendar change": "calendar",
  template: "template",
  "template change": "template",
};

const KIND_OF: Record<string, DeadlineKind> = {
  exam: "exam",
  "hand-in": "hand-in",
  handin: "hand-in",
  "hand in": "hand-in",
  presentation: "presentation",
};

const STATUS_OF: Record<string, DeadlineStatus> = {
  "not started": "not-started",
  "in progress": "in-progress",
  ready: "ready",
  "handed in": "handed-in",
};
const STATUS_TEXT: Record<DeadlineStatus, string> = {
  "not-started": "not started",
  "in-progress": "in progress",
  ready: "ready",
  "handed-in": "handed in",
};

/** One deadline from its `###` heading and the lines under it; null when it has no day. */
function readDeadline(title: string, lines: string[]): Omit<Deadline, "id"> | null {
  const deadline: Omit<Deadline, "id"> = {
    title,
    kind: "hand-in",
    due: "",
    time: null,
    weight: "",
    status: "not-started",
    length: "",
    handIn: "",
    notes: "",
    steps: [],
    otherLines: [],
    otherPlanLines: [],
  };
  let part: "list" | "notes" | "plan" = "list";
  const notes: string[] = [];
  for (const line of lines) {
    if (/^####[ \t]+plan[ \t]*$/i.test(line)) {
      part = "plan";
      continue;
    }
    if (part === "plan") {
      const step = readStep(line);
      if (step) deadline.steps.push(step);
      else if (line.trim()) deadline.otherPlanLines.push(line);
      continue;
    }
    if (part === "list") {
      const property = PROPERTY.exec(line);
      if (property) {
        const key = KEYS[property[1].trim().toLowerCase()];
        const value = property[2].trim();
        if (key === "kind") deadline.kind = KIND_OF[value.toLowerCase()] ?? "hand-in";
        else if (key === "status")
          deadline.status = STATUS_OF[value.toLowerCase()] ?? "not-started";
        else if (key === "due") {
          const [day = "", time = ""] = value.split(/[ \tT]+/);
          deadline.due = isDay(day) ? day : "";
          deadline.time = TIME.test(time) ? time : null;
        } else if (key === "weight" || key === "length" || key === "handIn")
          deadline[key] = value;
        else if (key === "grade") deadline.grade = value;
        else if (key === "document" && readDocumentRef(value))
          deadline.document = readDocumentRef(value);
        else if (key === "calendar" && readCalendarLine(deadline, property[1], value)) {
          // Read into deadline.calendar.
        } else if (
          key === "template" &&
          readTemplateLine(deadline, property[1], value)
        ) {
          // Read into deadline.template.
        } else deadline.otherLines.push(line);
        continue;
      }
      if (!line.trim()) continue;
      part = "notes";
    }
    notes.push(line);
  }
  deadline.notes = notes.join("\n").trim();
  return deadline.due ? deadline : null;
}

const ITEM_KEYS: Record<string, keyof TrackerItem> = {
  kind: "kind",
  on: "on",
  pages: "progress",
  questions: "progress",
  takes: "takes",
  where: "where",
  recording: "recording",
  for: "for",
  binder: "binder",
  doi: "doi",
  isbn: "isbn",
  quiz: "quiz",
  "notes page": "page",
  calendar: "calendar",
  "calendar change": "calendar",
  template: "template",
  "template change": "template",
  done: "done",
};

/** Reads a `Calendar` or `Calendar change` line into `entry.calendar`; false when it can't. */
function readCalendarLine(
  entry: { calendar?: CalendarRef | null },
  name: string,
  value: string,
): boolean {
  if (/change/i.test(name)) {
    const change = readCalendarChange(value);
    if (!change) return false;
    entry.calendar = { id: entry.calendar?.id ?? "", change };
    return true;
  }
  if (!value || value.length > 500) return false;
  entry.calendar = { id: value, change: entry.calendar?.change ?? null };
  return true;
}

/** "12 of 24", or "24" for none done yet. */
function readProgress(value: string): Progress | null {
  const found = /^(\d+)(?:[ \t]+of[ \t]+(\d+))?$/i.exec(value.trim());
  if (!found) return null;
  const total = Number(found[2] ?? found[1]);
  const done = found[2] === undefined ? 0 : Number(found[1]);
  return total > 0 ? { done: Math.min(done, total), total } : null;
}

/** One tracker item from its `###` heading and the lines under it; null when it has no day. */
function readItem(title: string, lines: string[]): Omit<TrackerItem, "id"> | null {
  const item: Omit<TrackerItem, "id"> = {
    title,
    kind: "reading",
    on: "",
    time: null,
    progress: null,
    takes: null,
    where: "",
    recording: "",
    for: "",
    done: null,
    notes: "",
    otherLines: [],
  };
  let inList = true;
  const notes: string[] = [];
  for (const line of lines) {
    if (inList) {
      const property = PROPERTY.exec(line);
      if (property) {
        const key = ITEM_KEYS[property[1].trim().toLowerCase()];
        const value = property[2].trim();
        if (key === "kind") {
          const kind = value.toLowerCase();
          item.kind = (ITEM_KINDS as string[]).includes(kind)
            ? (kind as ItemKind)
            : "reading";
        } else if (key === "on") {
          const [day = "", time = ""] = value.split(/[ \tT]+/);
          item.on = isDay(day) ? day : "";
          item.time = TIME.test(time) ? time : null;
        } else if (key === "progress") item.progress = readProgress(value);
        else if (key === "takes") item.takes = readMinutes(value);
        else if (key === "done") item.done = isDay(value) ? value : null;
        else if (key === "binder" && readBinderRef(value))
          item.binder = readBinderRef(value);
        else if (key === "page" && readNotesPageRef(value))
          item.page = readNotesPageRef(value);
        else if (key === "calendar" && readCalendarLine(item, property[1], value)) {
          // Read into item.calendar.
        } else if (key === "template" && readTemplateLine(item, property[1], value)) {
          // Read into item.template.
        } else if (key === "where" || key === "recording" || key === "for")
          item[key] = value;
        else if ((key === "doi" || key === "isbn") && value) item[key] = value;
        else if (key === "quiz" && /^https?:\/\/\S+$/.test(value)) item.quiz = value;
        else item.otherLines.push(line);
        continue;
      }
      if (!line.trim()) continue;
      inList = false;
    }
    notes.push(line);
  }
  item.notes = notes.join("\n").trim();
  return item.on ? item : null;
}

function writeItem(item: TrackerItem): string {
  const on = item.time ? `${item.on} ${item.time}` : item.on;
  const progressKey =
    item.kind === "reading" ? "Pages" : item.kind === "exercise" ? "Questions" : null;
  const list = [
    `- Kind: ${item.kind}`,
    `- On: ${on}`,
    ...(progressKey && item.progress
      ? [`- ${progressKey}: ${item.progress.done} of ${item.progress.total}`]
      : []),
    ...(item.takes ? [`- Takes: ${writeMinutes(item.takes)}`] : []),
    ...(item.where.trim() ? [`- Where: ${item.where.trim()}`] : []),
    ...(item.recording.trim() ? [`- Recording: ${item.recording.trim()}`] : []),
    ...(item.for.trim() ? [`- For: ${item.for.trim()}`] : []),
    ...(item.doi?.trim() ? [`- DOI: ${item.doi.trim()}`] : []),
    ...(item.isbn?.trim() ? [`- ISBN: ${item.isbn.trim()}`] : []),
    ...(item.quiz ? [`- Quiz: ${item.quiz}`] : []),
    ...(item.binder ? [`- Binder: ${writeBinderRef(item.binder)}`] : []),
    ...(item.page ? [`- Notes page: ${writeNotesPageRef(item.page)}`] : []),
    ...calendarLines(item.calendar?.id ? item.calendar : null),
    ...templateLines(item.template),
    ...(item.done ? [`- Done: ${item.done}`] : []),
    ...item.otherLines,
  ];
  const parts = [`### ${item.title.trim()}`, list.join("\n")];
  if (item.notes.trim()) parts.push(item.notes.trim());
  return parts.join("\n\n");
}

const RATING_OF: Record<string, Rating> = {
  solid: "solid",
  "fairly sure": "fairly-sure",
  "getting there": "getting-there",
  shaky: "shaky",
};
const RATING_TEXT: Record<Rating, string> = {
  solid: "solid",
  "fairly-sure": "fairly sure",
  "getting-there": "getting there",
  shaky: "shaky",
};
const CHECK = /^[-*][ \t]+(\d{4}-\d{2}-\d{2})[ \t]+·[ \t]+(.*)$/;

/** A check from its line: "- 2027-03-12 · Problem set 3 · 2 of 5 · Mixed up two terms". */
export function readCheck(line: string): Check | null {
  const found = CHECK.exec(line.trim());
  if (!found || !isDay(found[1])) return null;
  const [source = "", result = "", ...rest] = found[2].split(/[ \t]+·[ \t]+/);
  const rating = RATING_OF[result.trim().toLowerCase().replace(/\s+/g, " ")] ?? null;
  const counted = /^\d+[ \t]+of[ \t]+\d+$/i.test(result.trim())
    ? readProgress(result)
    : null;
  if (!source.trim() || (!rating && !counted)) return null;
  return {
    on: found[1],
    source: source.trim(),
    score: rating ? null : counted,
    rating,
    note: rest.join(" · ").trim(),
  };
}

export function writeCheck(check: Check): string {
  const result = check.rating
    ? RATING_TEXT[check.rating]
    : `${check.score?.done ?? 0} of ${check.score?.total ?? 0}`;
  const note = check.note.trim().replace(/\s+/g, " ");
  return `- ${check.on} · ${check.source.trim()} · ${result}${note ? ` · ${note}` : ""}`;
}

const TOPIC_KEYS: Record<string, "lecture" | "for" | "covers" | "template"> = {
  lecture: "lecture",
  for: "for",
  covers: "covers",
  template: "template",
  "template change": "template",
};

/** One topic from its `###` heading and the lines under it. */
function readTopic(title: string, lines: string[]): Omit<Topic, "id"> {
  const topic: Omit<Topic, "id"> = {
    title,
    lecture: "",
    for: "",
    covers: "",
    notes: "",
    checks: [],
    otherLines: [],
    otherCheckLines: [],
  };
  let part: "list" | "notes" | "checks" = "list";
  const notes: string[] = [];
  for (const line of lines) {
    if (/^####[ \t]+checks[ \t]*$/i.test(line)) {
      part = "checks";
      continue;
    }
    if (part === "checks") {
      const check = readCheck(line);
      if (check) topic.checks.push(check);
      else if (line.trim()) topic.otherCheckLines.push(line);
      continue;
    }
    if (part === "list") {
      const property = PROPERTY.exec(line);
      if (property) {
        const key = TOPIC_KEYS[property[1].trim().toLowerCase()];
        if (key === "template") {
          if (!readTemplateLine(topic, property[1], property[2].trim()))
            topic.otherLines.push(line);
        } else if (key) topic[key] = property[2].trim();
        else topic.otherLines.push(line);
        continue;
      }
      if (!line.trim()) continue;
      part = "notes";
    }
    notes.push(line);
  }
  topic.notes = notes.join("\n").trim();
  topic.checks.sort((a, b) => a.on.localeCompare(b.on));
  return topic;
}

function writeTopic(topic: Topic): string {
  const list = [
    ...(topic.lecture.trim() ? [`- Lecture: ${topic.lecture.trim()}`] : []),
    ...(topic.for.trim() ? [`- For: ${topic.for.trim()}`] : []),
    ...(topic.covers.trim() ? [`- Covers: ${topic.covers.trim()}`] : []),
    ...templateLines(topic.template),
    ...topic.otherLines,
  ];
  const parts = [`### ${topic.title.trim()}`];
  if (list.length > 0) parts.push(list.join("\n"));
  if (topic.notes.trim()) parts.push(topic.notes.trim());
  if (topic.checks.length > 0 || topic.otherCheckLines.length > 0) {
    const checks = [...topic.checks].sort((a, b) => a.on.localeCompare(b.on));
    parts.push(
      ["#### Checks", "", ...checks.map(writeCheck), ...topic.otherCheckLines].join(
        "\n",
      ),
    );
  }
  return parts.join("\n\n");
}

const SITTING_KINDS: SittingKind[] = [
  ...ITEM_KINDS,
  "step",
  "review",
  "write",
  "revise",
  "meeting",
];
const SITTING =
  /^[-*][ \t]+\[([ xX])\][ \t]+(\d{4}-\d{2}-\d{2})[ \t]+·[ \t]+([^·]+?)[ \t]+·[ \t]+([a-z]+)[ \t]+·[ \t]+(.+?)[ \t]*$/;
/** Between a step and what has it. */
const STEP_FOR = " · for ";

/** `- [ ] 2027-03-16 · 40 min · reading · Clark (2013), Whatever next?`; null for another line. */
export function readSitting(line: string): Sitting | null {
  const found = SITTING.exec(line);
  if (!found || !isDay(found[2])) return null;
  const minutes = readMinutes(found[3]);
  const kind = found[4] as SittingKind;
  if (!minutes || !SITTING_KINDS.includes(kind)) return null;
  const at = kind === "step" ? found[5].lastIndexOf(STEP_FOR) : -1;
  if (kind === "step" && at < 0) return null;
  return {
    day: found[2],
    minutes,
    kind,
    of: (at < 0 ? found[5] : found[5].slice(0, at)).trim(),
    deadline: at < 0 ? "" : found[5].slice(at + STEP_FOR.length).trim(),
    done: found[1] !== " ",
  };
}

export const writeSitting = (sitting: Sitting) =>
  `- [${sitting.done ? "x" : " "}] ${[
    sitting.day,
    writeMinutes(sitting.minutes),
    sitting.kind,
    sitting.of,
  ].join(" · ")}${sitting.kind === "step" ? `${STEP_FOR}${sitting.deadline}` : ""}`;

/** Reads the lines under `## Week plan`. */
function readSittings(lines: string[]): { read: Sitting[]; others: string[] } {
  const read: Sitting[] = [];
  const others: string[] = [];
  for (const line of lines) {
    const sitting = readSitting(line);
    if (sitting) read.push(sitting);
    else if (line.trim()) others.push(line);
  }
  return { read, others };
}

/** Something with steps: a deadline, or a chapter or meeting of a thesis. */
export type StepHolder =
  | { kind: "deadline"; id: string; title: string; steps: Step[]; deadline: Deadline }
  | { kind: "chapter"; id: string; title: string; steps: Step[]; chapter: Chapter }
  | { kind: "meeting"; id: string; title: string; steps: Step[]; meeting: Meeting };

/** Everything in a course that has steps. */
export const holdersOf = (course: Course): StepHolder[] => [
  ...course.deadlines.map((deadline) => ({
    kind: "deadline" as const,
    id: deadline.id,
    title: deadline.title,
    steps: deadline.steps,
    deadline,
  })),
  ...(course.thesis?.chapters ?? []).map((chapter) => ({
    kind: "chapter" as const,
    id: chapter.id,
    title: chapter.title,
    steps: chapter.steps,
    chapter,
  })),
  ...(course.thesis?.meetings ?? []).map((meeting) => ({
    kind: "meeting" as const,
    id: meeting.id,
    title: meeting.id,
    steps: meeting.agreed,
    meeting,
  })),
];

/** What has a step, by the id a sitting gives: a chapter can share its name with a deadline. */
export const holderOf = (course: Course, id: string, step: string) =>
  holdersOf(course).find(
    (one) => one.id === id && one.steps.some(({ text }) => text.trim() === step),
  );

/** What revising the whole thesis is called in the file, as `revise · Full draft`. */
export const FULL_DRAFT = "Full draft";

/** The ids entries get when they are written, by the ids they have now. */
function renamed(entries: Array<{ id: string; title: string }>): Map<string, string> {
  const ids = new Map<string, string>();
  withIds(entries.map(({ title }) => ({ title: title.trim() }))).forEach(
    ({ id }, n) => {
      if (!ids.has(entries[n].id)) ids.set(entries[n].id, id);
    },
  );
  return ids;
}

/**
 * The sittings as the file names what they work on: an item, a deadline, a topic or a chapter
 * that was renamed keeps its sittings, and the sittings of one that is gone go with it.
 */
function sittingsToWrite(course: Course): Sitting[] {
  const items = renamed(course.items);
  const topics = renamed(course.topics);
  const deadlines = renamed(course.deadlines);
  const chapters = renamed(course.thesis?.chapters ?? []);
  const meetings = renamed(
    meetingsByDay(course.thesis?.meetings ?? []).map((meeting) => ({
      id: meeting.id,
      title: meetingHeading(meeting),
    })),
  );
  const holders = { deadline: deadlines, chapter: chapters, meeting: meetings };
  return (course.sittings ?? [])
    .flatMap((sitting): Sitting[] => {
      if (sitting.kind === "step") {
        const holder = holderOf(course, sitting.deadline, sitting.of);
        const deadline = holder && holders[holder.kind].get(holder.id);
        return deadline ? [{ ...sitting, deadline }] : [];
      }
      const of =
        sitting.kind === "review"
          ? topics.get(sitting.of)
          : sitting.kind === "meeting"
            ? meetings.get(sitting.of)
            : sitting.kind === "write" || sitting.kind === "revise"
              ? (chapters.get(sitting.of) ??
                (course.thesis && sitting.of === FULL_DRAFT ? FULL_DRAFT : undefined))
              : items.get(sitting.of);
      return of ? [{ ...sitting, of }] : [];
    })
    .sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * The `###` entries of a section, read with `read`; what it can't read is kept
 * as written, in `others`.
 */
function readEntries<T>(
  lines: string[],
  read: (title: string, body: string[]) => T | null,
): { read: T[]; others: string[] } {
  const found: T[] = [];
  const others: string[] = [];
  let heading: string | null = null;
  let body: string[] = [];
  const flush = () => {
    if (heading === null) {
      if (body.some((line) => line.trim())) others.push(body.join("\n").trim());
      return;
    }
    const entry = read(heading, body);
    if (entry) found.push(entry);
    else others.push([`### ${heading}`, ...body].join("\n").trim());
  };
  for (const line of lines) {
    const match = /^###[ \t]+(.*?)[ \t]*$/.exec(line);
    if (match) {
      flush();
      heading = match[1];
      body = [];
    } else body.push(line);
  }
  flush();
  return { read: found, others };
}

/** A course from its file. */
export function readCourse(path: string, source: string): Course {
  const page = readPage(source);
  let color: CourseColor = "gray";
  let periods: CoursePeriods | null = null;
  let scale: Scale | null = null;
  let pass = "";
  let goal = "";
  let credits: number | null = null;
  let notes: string | null = null;
  let platform = "";
  let subject: QuizSubject | null = null;
  let quizzes: CourseQuiz[] = [];
  const template: CourseTemplate = {
    source: "",
    version: 0,
    course: "",
    periods: {},
    updates: true,
  };
  const properties: string[] = [];
  const known = (key: string, line: string) =>
    new RegExp(`^${key}:[ \\t]*["']?(.*?)["']?[ \\t]*$`, "i").exec(line)?.[1];
  for (const line of page.properties.split("\n")) {
    const found = /^color:[ \t]*["']?([a-z]+)["']?[ \t]*$/i.exec(line);
    const span = /^periods:[ \t]*["']?(.*?)["']?[ \t]*$/i.exec(line);
    const grading = known("grading", line);
    const passing = known("pass", line);
    const aim = known("goal", line);
    const worth = known("credits", line);
    const notesAt = known("notes", line);
    const platformAt = /^platform:[ \t]*(.*?)[ \t]*$/i.exec(line)?.[1];
    const subjectAt = known("subject", line)?.trim().toLowerCase();
    const quizzesAt = /^quizzes:[ \t]*(.*?)[ \t]*$/i.exec(line)?.[1];
    const templateKey =
      /^template( version| course| periods| updates)?:[ \t]*(.*?)[ \t]*$/i.exec(line);
    if (templateKey) {
      const value = unquote(templateKey[2]);
      const which = (templateKey[1] ?? "").trim().toLowerCase();
      if (which === "version" && /^\d{1,6}$/.test(value))
        template.version = Number(value);
      else if (which === "course" && value) template.course = value;
      else if (which === "periods") template.periods = readPeriodMap(value);
      else if (which === "updates") template.updates = !/^(off|no|false)$/i.test(value);
      else if (!which && value) template.source = value;
      else properties.push(line);
    } else if (quizzesAt && readCourseQuizzes(unquote(quizzesAt)))
      quizzes = readCourseQuizzes(unquote(quizzesAt)) ?? [];
    else if (grading !== undefined && readScale(grading)) scale = readScale(grading);
    else if (passing !== undefined && passing.trim()) pass = passing.trim();
    else if (aim !== undefined && aim.trim()) goal = aim.trim();
    else if (worth !== undefined && /^\d+(?:[.,]\d+)?$/.test(worth.trim()))
      credits = Number(worth.trim().replace(",", "."));
    else if (notesAt !== undefined && readNotesProject(notesAt))
      notes = readNotesProject(notesAt);
    else if (platformAt !== undefined && unquote(platformAt))
      platform = unquote(platformAt);
    else if (
      subjectAt !== undefined &&
      (quizSubjects as readonly string[]).includes(subjectAt)
    )
      subject = subjectAt as QuizSubject;
    else if (found) {
      if ((COLORS as readonly string[]).includes(found[1].toLowerCase()))
        color = found[1].toLowerCase() as CourseColor;
    } else if (span) {
      const [from = "", to = from] = span[1]
        .split(/[ \t]+to[ \t]+/i)
        .map((name) => name.trim());
      if (from && !/^all year$/i.test(from)) periods = { from, to };
    } else if (line.trim()) properties.push(line);
  }

  const lines = page.markdown.split(/\r?\n/);
  const first = lines.findIndex((line) => /^##[ \t]/.test(line));
  const intro = (first < 0 ? lines : lines.slice(0, first)).join("\n").trim();

  let deadlines: Array<Omit<Deadline, "id">> = [];
  let items: Array<Omit<TrackerItem, "id">> = [];
  let otherDeadlines: string[] = [];
  let otherItems: string[] = [];
  let topics: Array<Omit<Topic, "id">> = [];
  let otherTopics: string[] = [];
  let sittings: Sitting[] = [];
  let otherSittings: string[] = [];
  let thesis: Thesis | null = null;
  let internship: Internship | null = null;
  const sections: CourseSection[] = [];
  if (first >= 0) {
    const starts = lines.flatMap((line, i) =>
      i >= first && /^##[ \t]/.test(line) ? [i] : [],
    );
    const nameAt = (at: number) =>
      lines[at]
        .replace(/^##[ \t]+/, "")
        .trim()
        .toLowerCase();
    const bodyAt = (n: number) =>
      lines.slice(starts[n] + 1, starts[n + 1] ?? lines.length);
    // Chapters and Meetings are Waypoint's only in a course with a thesis.
    const thesisAt = starts.findIndex((at) => nameAt(at) === "thesis");
    if (thesisAt >= 0) thesis = readThesis(bodyAt(thesisAt));
    const internshipAt = starts.findIndex((at) => nameAt(at) === "internship");
    if (internshipAt >= 0) internship = readInternship(bodyAt(internshipAt));
    starts.forEach((at, n) => {
      const body = bodyAt(n);
      const name = nameAt(at);
      if (name === "deadlines" && !sections.some((one) => one.kind === "deadlines")) {
        ({ read: deadlines, others: otherDeadlines } = readEntries(body, readDeadline));
        sections.push({ kind: "deadlines" });
      } else if (
        name === "tracker" &&
        !sections.some((one) => one.kind === "tracker")
      ) {
        ({ read: items, others: otherItems } = readEntries(body, readItem));
        sections.push({ kind: "tracker" });
      } else if (name === "topics" && !sections.some((one) => one.kind === "topics")) {
        ({ read: topics, others: otherTopics } = readEntries(body, readTopic));
        sections.push({ kind: "topics" });
      } else if (
        name === "week plan" &&
        !sections.some((one) => one.kind === "week-plan")
      ) {
        ({ read: sittings, others: otherSittings } = readSittings(body));
        sections.push({ kind: "week-plan" });
      } else if (thesis && n === thesisAt) {
        sections.push({ kind: "thesis" });
      } else if (internship && n === internshipAt) {
        sections.push({ kind: "internship" });
      } else if (
        thesis &&
        name === "chapters" &&
        !sections.some((one) => one.kind === "chapters")
      ) {
        const { read, others } = readEntries(body, readChapter);
        thesis = {
          ...thesis,
          chapters: withChapterIds(read),
          otherChapters: others.join("\n\n"),
        };
        sections.push({ kind: "chapters" });
      } else if (
        thesis &&
        name === "meetings" &&
        !sections.some((one) => one.kind === "meetings")
      ) {
        const { read, others } = readEntries(body, readMeeting);
        thesis = {
          ...thesis,
          meetings: withMeetingIds(read),
          otherMeetings: others.join("\n\n"),
        };
        sections.push({ kind: "meetings" });
      } else {
        sections.push({ kind: "other", text: [lines[at], ...body].join("\n").trim() });
      }
    });
  }

  return {
    path,
    title: page.title.trim() || fileTitle(path),
    color,
    periods,
    scale,
    pass,
    goal,
    credits,
    notes,
    platform,
    subject,
    template: template.source ? template : null,
    ...(quizzes.length > 0 ? { quizzes } : {}),
    deadlines: withIds(deadlines),
    items: withIds(items),
    properties: properties.join("\n"),
    intro,
    sections,
    otherDeadlines: otherDeadlines.join("\n\n"),
    otherItems: otherItems.join("\n\n"),
    topics: withIds(topics),
    otherTopics: otherTopics.join("\n\n"),
    ...(sittings.length > 0 ? { sittings } : {}),
    ...(otherSittings.length > 0 ? { otherSittings: otherSittings.join("\n") } : {}),
    ...(thesis ? { thesis } : {}),
    ...(internship ? { internship } : {}),
  };
}

function writeDeadline(deadline: Deadline): string {
  const due = deadline.time ? `${deadline.due} ${deadline.time}` : deadline.due;
  const list = [
    `- Kind: ${deadline.kind}`,
    `- Due: ${due}`,
    ...(deadline.weight.trim() ? [`- Weight: ${deadline.weight.trim()}`] : []),
    ...(deadline.grade?.trim() ? [`- Grade: ${deadline.grade.trim()}`] : []),
    `- Status: ${STATUS_TEXT[deadline.status]}`,
    ...(deadline.length.trim() ? [`- Length: ${deadline.length.trim()}`] : []),
    ...(deadline.handIn.trim() ? [`- Hand in: ${deadline.handIn.trim()}`] : []),
    ...(deadline.document
      ? [`- Document: ${writeDocumentRef(deadline.document)}`]
      : []),
    ...calendarLines(deadline.calendar?.id ? deadline.calendar : null),
    ...templateLines(deadline.template),
    ...deadline.otherLines,
  ];
  const parts = [`### ${deadline.title.trim()}`, list.join("\n")];
  if (deadline.notes.trim()) parts.push(deadline.notes.trim());
  if (deadline.steps.length > 0 || deadline.otherPlanLines.length > 0) {
    parts.push(
      [
        "#### Plan",
        "",
        ...deadline.steps.map(writeStep),
        ...deadline.otherPlanLines,
      ].join("\n"),
    );
  }
  return parts.join("\n\n");
}

/** A front matter value, quoted when YAML would read it as something else, as "2:1". */
const quoted = (value: string) =>
  /^[\w .,+-]+$/.test(value) && !/^[-?]/.test(value) ? value : JSON.stringify(value);

/** A course's file. */
export function writeCourse(course: Course): string {
  const periods = course.periods
    ? [
        `periods: ${course.periods.from === course.periods.to ? course.periods.from : `${course.periods.from} to ${course.periods.to}`}`,
      ]
    : [];
  const properties = [
    `color: ${course.color}`,
    ...periods,
    ...(course.scale ? [`grading: ${writeScale(course.scale)}`] : []),
    ...(course.pass?.trim() ? [`pass: ${quoted(course.pass.trim())}`] : []),
    ...(course.goal?.trim() ? [`goal: ${quoted(course.goal.trim())}`] : []),
    ...(course.credits != null && course.credits > 0
      ? [`credits: ${course.credits}`]
      : []),
    ...(course.notes ? [`notes: cursive/${course.notes}`] : []),
    ...(course.platform?.trim()
      ? [`platform: ${JSON.stringify(course.platform.trim())}`]
      : []),
    ...(course.subject ? [`subject: ${course.subject}`] : []),
    ...(course.template?.source
      ? [
          `template: ${JSON.stringify(course.template.source)}`,
          `template version: ${course.template.version}`,
          ...(course.template.course
            ? [`template course: ${JSON.stringify(course.template.course)}`]
            : []),
          ...(Object.keys(course.template.periods).length > 0
            ? [
                `template periods: ${JSON.stringify(writePeriodMap(course.template.periods))}`,
              ]
            : []),
          ...(course.template.updates ? [] : ["template updates: off"]),
        ]
      : []),
    ...(course.quizzes?.length
      ? [`quizzes: ${JSON.stringify(writeCourseQuizzes(course.quizzes))}`]
      : []),
    ...(course.properties ? [course.properties] : []),
  ];
  // Deadlines always has its section; Tracker once it has something, right after Deadlines.
  const order = [...course.sections];
  if (!order.some((one) => one.kind === "deadlines"))
    order.unshift({ kind: "deadlines" });
  if (
    (course.items.length > 0 || course.otherItems) &&
    !order.some((one) => one.kind === "tracker")
  )
    order.splice(order.findIndex((one) => one.kind === "deadlines") + 1, 0, {
      kind: "tracker",
    });
  // A thesis and its chapters and meetings, right after Deadlines.
  const thesis = course.thesis && {
    ...course.thesis,
    handIn: renamed(course.deadlines).get(course.thesis.handIn) ?? course.thesis.handIn,
    meetings: withMeetingIds(course.thesis.meetings),
  };
  if (thesis) {
    let after = order.findIndex((one) => one.kind === "deadlines");
    for (const kind of ["thesis", "chapters", "meetings"] as const) {
      const at = order.findIndex((one) => one.kind === kind);
      const empty =
        (kind === "chapters" && !thesis.chapters.length && !thesis.otherChapters) ||
        (kind === "meetings" && !thesis.meetings.length && !thesis.otherMeetings);
      if (at < 0 && !empty) order.splice(++after, 0, { kind });
      else if (at >= 0) after = at;
    }
  }
  // An internship's own section, right after Deadlines.
  if (course.internship && !order.some((one) => one.kind === "internship"))
    order.splice(order.findIndex((one) => one.kind === "deadlines") + 1, 0, {
      kind: "internship",
    });
  // Topics once it has one, after Tracker, or after Deadlines without one.
  if (
    (course.topics.length > 0 || course.otherTopics) &&
    !order.some((one) => one.kind === "topics")
  ) {
    const tracker = order.findIndex((one) => one.kind === "tracker");
    const after =
      tracker >= 0 ? tracker : order.findIndex((one) => one.kind === "deadlines");
    order.splice(after + 1, 0, { kind: "topics" });
  }
  // The week plan while it has a sitting, after Waypoint's other sections.
  const sittings = sittingsToWrite(course);
  const planned = sittings.length > 0 || Boolean(course.otherSittings);
  if (planned && !order.some((one) => one.kind === "week-plan")) {
    const last = order.reduce((at, one, n) => (one.kind === "other" ? at : n), 0);
    order.splice(last + 1, 0, { kind: "week-plan" });
  }
  const parts: string[] = [];
  if (course.intro) parts.push(course.intro);
  for (const section of order) {
    if (section.kind === "other") parts.push(section.text);
    else if (section.kind === "deadlines")
      parts.push(
        [
          "## Deadlines",
          ...course.deadlines.map(writeDeadline),
          ...(course.otherDeadlines ? [course.otherDeadlines] : []),
        ].join("\n\n"),
      );
    else if (section.kind === "week-plan") {
      if (planned)
        parts.push(
          [
            "## Week plan",
            "",
            ...sittings.map(writeSitting),
            ...(course.otherSittings ? [course.otherSittings] : []),
          ].join("\n"),
        );
    } else if (section.kind === "internship") {
      if (course.internship) parts.push(writeInternship(course.internship));
    } else if (section.kind === "thesis") {
      if (thesis) parts.push(writeThesis(thesis));
    } else if (section.kind === "chapters") {
      if (thesis)
        parts.push(
          [
            "## Chapters",
            ...thesis.chapters.map(writeChapter),
            ...(thesis.otherChapters ? [thesis.otherChapters] : []),
          ].join("\n\n"),
        );
    } else if (section.kind === "meetings") {
      if (thesis)
        parts.push(
          [
            "## Meetings",
            ...thesis.meetings.map(writeMeeting),
            ...(thesis.otherMeetings ? [thesis.otherMeetings] : []),
          ].join("\n\n"),
        );
    } else if (section.kind === "topics")
      parts.push(
        [
          "## Topics",
          ...(course.otherTopics ? [course.otherTopics] : []),
          ...course.topics.map(writeTopic),
        ].join("\n\n"),
      );
    else
      parts.push(
        [
          "## Tracker",
          ...course.items.map(writeItem),
          ...(course.otherItems ? [course.otherItems] : []),
        ].join("\n\n"),
      );
  }
  return `${writePage({
    title: course.title.trim(),
    properties: properties.join("\n"),
    markdown: parts.join("\n\n"),
  }).trimEnd()}\n`;
}

/** A new course, with no deadlines yet. */
export function newCourse(
  path: string,
  title: string,
  color: CourseColor,
  periods: CoursePeriods | null = null,
): Course {
  return {
    path,
    title,
    color,
    periods,
    deadlines: [],
    items: [],
    properties: "",
    intro: "",
    sections: [],
    otherDeadlines: "",
    otherItems: "",
    topics: [],
    otherTopics: "",
  };
}

/** A name as a file name: without what a file name can't hold. */
function fileNameOf(name: string, fallback: string): string {
  return (
    name
      .replace(/[\\/:*?"<>|#^[\]\p{Cc}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "")
      .slice(0, 80)
      .trim() || fallback
  );
}

/** The first path `make(n)` gives that no file of `taken` has, ignoring case. */
function freePath(taken: Iterable<string>, make: (suffix: string) => string): string {
  const used = new Set([...taken].map((path) => path.toLowerCase()));
  for (let n = 1; ; n++) {
    const path = make(n === 1 ? "" : ` ${n}`);
    if (
      ![...used].some(
        (one) => one === path.toLowerCase() || one.startsWith(`${path.toLowerCase()}/`),
      )
    )
      return path;
  }
}

/** A file for a new course of the year in `folder`, named after the course. */
export function coursePathFor(
  folder: string,
  title: string,
  taken: Iterable<string>,
): string {
  const base = fileNameOf(title, "Course");
  return freePath(taken, (suffix) => `${folder}/${base}${suffix}.md`);
}

/** A folder for a new year, named after it. */
export function yearFolderFor(name: string, taken: Iterable<string>): string {
  const base = fileNameOf(name, "Year");
  return freePath(taken, (suffix) => `${base}${suffix}`);
}

/** The degree's years, first first: every folder with a `year.md` Waypoint can read. */
export function yearsOf(pages: Record<string, string>): Year[] {
  return Object.keys(pages)
    .filter((path) => {
      const slash = path.indexOf("/");
      return slash > 0 && path.slice(slash + 1).toLowerCase() === YEAR_FILE;
    })
    .flatMap((path) => {
      const folder = path.slice(0, path.indexOf("/"));
      const year = readYear(folder, pages[path]);
      return year ? [year] : [];
    })
    .sort((a, b) => a.starts.localeCompare(b.starts) || a.name.localeCompare(b.name));
}

/** The year to show on a day: the one it falls in, else the next, else the last. */
export function currentYear(years: Year[], day: Day): Year | null {
  return (
    years.find((year) => year.starts <= day && day <= year.ends) ??
    years.find((year) => year.starts > day) ??
    years[years.length - 1] ??
    null
  );
}

/** The courses of the year in `folder`, by name. */
export function coursesOf(pages: Record<string, string>, folder: string): Course[] {
  return Object.entries(pages)
    .filter(([path]) => isCoursePath(path, folder))
    .map(([path, source]) => readCourse(path, source))
    .sort((a, b) => a.title.localeCompare(b.title));
}

// ---------- What Waypoint works out ----------

/**
 * The days a course runs: from the start of its first period to the end of its
 * last, or the whole year when it has none, or names a period the year hasn't.
 */
export function courseSpan(course: Course, year: Year): Span {
  // An internship runs on its own days, whatever the year's periods are.
  if (course.internship)
    return { starts: course.internship.starts, ends: course.internship.ends };
  if (!course.periods) return year;
  const from = year.periods.find((period) => period.name === course.periods!.from);
  const to = year.periods.find((period) => period.name === course.periods!.to);
  if (!from || !to || to.ends < from.starts) return year;
  return { starts: from.starts, ends: to.ends };
}

/** Whether a course runs in a span, such as a period. */
export const runsIn = (course: Course, year: Year, span: Span) => {
  const own = courseSpan(course, year);
  return own.starts <= span.ends && span.starts <= own.ends;
};

/** Whether a deadline counts towards the grade: its weight holds a percentage above zero. */
export function isGraded(deadline: Deadline): boolean {
  const found = /(\d+(?:[.,]\d+)?)\s*%/.exec(deadline.weight);
  return !!found && Number(found[1].replace(",", ".")) > 0;
}

/** A step of the plan not done whose day has passed. */
export function isBehind(deadline: Deadline, today: Day): boolean {
  return (
    deadline.status !== "handed-in" &&
    deadline.status !== "ready" &&
    deadline.steps.some((step) => !step.done && step.by !== null && step.by < today)
  );
}

export interface DatedDeadline {
  course: Course;
  deadline: Deadline;
}

/** Every deadline of the year, soonest first. */
export function deadlinesOf(courses: Course[]): DatedDeadline[] {
  return courses
    .flatMap((course) => course.deadlines.map((deadline) => ({ course, deadline })))
    .sort(
      (a, b) =>
        a.deadline.due.localeCompare(b.deadline.due) ||
        (a.deadline.time ?? "24:00").localeCompare(b.deadline.time ?? "24:00") ||
        a.deadline.title.localeCompare(b.deadline.title),
    );
}

export type Group = "overdue" | "this-week" | "next-two-weeks" | "later" | "done";

/** Where a deadline goes in the list, seen from today. */
export function groupOf(deadline: Deadline, today: Day): Group {
  if (deadline.status === "handed-in") return "done";
  if (deadline.due < today) return "overdue";
  const sunday = addDays(mondayOf(today), 6);
  if (deadline.due <= sunday) return "this-week";
  if (deadline.due <= addDays(today, 14)) return "next-two-weeks";
  return "later";
}

/**
 * Busy weeks of a span: two weeks in a row that hold three graded deadlines
 * or more, or one week with two. Handed-in deadlines don't count.
 */
export function busyWeeks(
  span: Span,
  all: DatedDeadline[],
): Array<{ weeks: number[]; deadlines: DatedDeadline[] }> {
  const byWeek = new Map<number, DatedDeadline[]>();
  for (const entry of all) {
    if (!isGraded(entry.deadline) || entry.deadline.status === "handed-in") continue;
    if (entry.deadline.due < span.starts || entry.deadline.due > span.ends) continue;
    const week = weekOf(span, entry.deadline.due);
    byWeek.set(week, [...(byWeek.get(week) ?? []), entry]);
  }
  const found: Array<{ weeks: number[]; deadlines: DatedDeadline[] }> = [];
  const taken = new Set<number>();
  const last = weeksIn(span);
  for (let week = 1; week <= last; week++) {
    if (taken.has(week)) continue;
    const here = byWeek.get(week) ?? [];
    const next = taken.has(week + 1) ? [] : (byWeek.get(week + 1) ?? []);
    if (here.length > 0 && next.length > 0 && here.length + next.length >= 3) {
      found.push({ weeks: [week, week + 1], deadlines: [...here, ...next] });
      taken.add(week).add(week + 1);
    } else if (here.length >= 2) {
      found.push({ weeks: [week], deadlines: here });
      taken.add(week);
    }
  }
  return found;
}
