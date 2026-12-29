import {
  addDays,
  coursePathFor,
  coursesOf,
  daysBetween,
  isCoursePath,
  mondayOf,
  mondayOfWeek,
  readCourse,
  readYear,
  unquote,
  weekOf,
  weeksIn,
  writeCourse,
  writeYear,
  yearFolderFor,
  yearsOf,
  YEAR_FILE,
  type CalendarChange,
  type Course,
  type Day,
  type Deadline,
  type Span,
  type Step,
  type TemplateRef,
  type Topic,
  type TrackerItem,
  type Year,
} from "./year";

/**
 * Study plan templates, as docs/format.md specifies: a teacher publishes courses
 * or years of a study plan, and a student adds what they need to their own. A
 * template is a study plan folder with a `template.md`: its years keep the
 * teacher's days, which say in which week and on which weekday of a period
 * each thing falls. Adding one moves every day to the same week and weekday of
 * the student's own period, and merges courses the student already has without
 * changing what they wrote. Later versions reach the student's copy as the
 * learning platform's changes do: new, moved or removed, until seen.
 */

export const TEMPLATE_FILE = "template.md";
/** The version of the template format this Waypoint writes. */
export const TEMPLATE_FORMAT = 1;

// ---------- template.md ----------

export interface TemplateInfo {
  name: string;
  /** Who it is for, in the teacher's words. */
  for: string;
  /** Who published it: a username, as `@a-jansen`. */
  by: string;
  /** Its version: 1 for the first, one more each time changes are published. */
  version: number;
  /** The Primer deck that comes with it, by id; empty for none. */
  primer: string;
}

/** A template's `template.md`; null when the text isn't one. */
export function readTemplateInfo(source: string | undefined): TemplateInfo | null {
  const front = /^---[ \t]*\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/.exec(
    source ?? "",
  );
  if (!front) return null;
  const info: TemplateInfo = { name: "", for: "", by: "", version: 1, primer: "" };
  let format = 0;
  for (const line of front[1].split(/\r?\n/)) {
    const found = /^([a-z]+):[ \t]*(.*?)[ \t]*$/i.exec(line);
    if (!found) continue;
    const value = unquote(found[2]);
    const key = found[1].toLowerCase();
    if (key === "template" && /^\d+$/.test(value)) format = Number(value);
    else if (key === "version" && /^\d{1,6}$/.test(value))
      info.version = Math.max(1, Number(value));
    else if (key === "name" || key === "for" || key === "by" || key === "primer")
      info[key] = value;
  }
  return format > 0 ? info : null;
}

export function writeTemplateInfo(info: TemplateInfo): string {
  const lines = [
    `template: ${TEMPLATE_FORMAT}`,
    `name: ${JSON.stringify(info.name.trim())}`,
    ...(info.for.trim() ? [`for: ${JSON.stringify(info.for.trim())}`] : []),
    ...(info.by.trim() ? [`by: ${JSON.stringify(info.by.trim())}`] : []),
    `version: ${info.version}`,
    ...(info.primer.trim() ? [`primer: ${info.primer.trim()}`] : []),
  ];
  return `---\n${lines.join("\n")}\n---\n`;
}

/** The years of a template, first first, each with its courses by name. */
export function templateYears(
  pages: Record<string, string>,
): Array<{ year: Year; courses: Course[] }> {
  return yearsOf(pages).map((year) => ({
    year,
    courses: coursesOf(pages, year.folder),
  }));
}

/** The elective group a course of a template is in, from its `elective` front matter; empty for none. */
export function electiveOf(course: Course): string {
  for (const line of course.properties.split("\n")) {
    const found = /^elective:[ \t]*(.*?)[ \t]*$/i.exec(line);
    if (found) return unquote(found[1]);
  }
  return "";
}

// ---------- Making a template ----------

/** A short id for a template entry: four letters or digits. */
export function newTemplateId(taken: Set<string>): string {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 6);
    if (id.length === 4 && !taken.has(id)) {
      taken.add(id);
      return id;
    }
  }
}

/**
 * The course with a template id on every deadline, item and topic that has none,
 * so the next version finds each again after a rename. The teacher's own file
 * keeps them.
 */
export function withTemplateIds(
  course: Course,
  newId: (taken: Set<string>) => string = newTemplateId,
): Course {
  const taken = new Set(
    [...course.deadlines, ...course.items, ...course.topics].flatMap((entry) =>
      entry.template?.id ? [entry.template.id] : [],
    ),
  );
  const give = <T extends { template?: TemplateRef | null }>(entry: T): T =>
    entry.template?.id
      ? entry
      : {
          ...entry,
          template: { id: newId(taken), change: entry.template?.change ?? null },
        };
  return {
    ...course,
    deadlines: course.deadlines.map(give),
    items: course.items.map(give),
    topics: course.topics.map(give),
  };
}

/**
 * A course as it goes in a template: what everyone taking it shares, and none
 * of what is the teacher's own (grades, statuses, done days, checks, linked
 * documents, notes pages, Binder items, learning platform events, another
 * teacher's quizzes, the week plan, a thesis's plan, an internship's place and days). Notes come along only when asked for.
 */
export function templateCourse(course: Course, includeNotes = false): Course {
  const notes = (text: string) => (includeNotes ? text : "");
  const ref = (entry: { template?: TemplateRef | null }) =>
    entry.template?.id ? { id: entry.template.id, change: null } : null;
  return {
    ...course,
    goal: "",
    notes: null,
    template: null,
    quizzes: [],
    sittings: undefined,
    otherSittings: undefined,
    thesis: null,
    internship: null,
    deadlines: course.deadlines.map((deadline) => ({
      ...deadline,
      grade: undefined,
      status: "not-started",
      document: null,
      calendar: null,
      template: ref(deadline),
      notes: notes(deadline.notes),
      steps: deadline.steps.map((step) => ({ ...step, done: false })),
    })),
    items: course.items
      .filter((item) => !item.quiz)
      .map((item) => ({
        ...item,
        progress: item.progress ? { done: 0, total: item.progress.total } : null,
        binder: null,
        page: null,
        calendar: null,
        template: ref(item),
        done: null,
        notes: notes(item.notes),
      })),
    topics: course.topics.map((topic) => ({
      ...topic,
      template: ref(topic),
      notes: notes(topic.notes),
      checks: [],
      otherCheckLines: [],
    })),
  };
}

export interface MadeTemplate {
  /** The template's files: `template.md`, a `year.md` for each year and a file for each course. */
  template: Record<string, string>;
  /** The teacher's course files that got template ids, to write back. */
  own: Record<string, string>;
}

/**
 * A template of the picked courses of a study plan, by their paths. Their
 * years come along, with their days and periods.
 */
export function makeTemplate(
  pages: Record<string, string>,
  picked: string[],
  info: TemplateInfo,
  options: { includeNotes?: boolean; newId?: (taken: Set<string>) => string } = {},
): MadeTemplate {
  const template: Record<string, string> = { [TEMPLATE_FILE]: writeTemplateInfo(info) };
  const own: Record<string, string> = {};
  const years = yearsOf(pages);
  for (const path of picked) {
    const year = years.find((one) => isCoursePath(path, one.folder));
    if (!year || pages[path] === undefined) continue;
    const course = readCourse(path, pages[path]);
    const ided = withTemplateIds(course, options.newId);
    const written = writeCourse(ided);
    if (written !== pages[path]) own[path] = written;
    template[path] = writeCourse(templateCourse(ided, options.includeNotes));
    template[`${year.folder}/${YEAR_FILE}`] ??= writeYear(
      pages[`${year.folder}/${YEAR_FILE}`],
      year,
    );
  }
  return { template, own };
}

// ---------- Days ----------

/**
 * How a template's year maps onto a student's: which of the student's periods
 * each of the template's periods is, by name.
 */
export interface Shift {
  from: Year;
  to: Year;
  periods: Record<string, string>;
}

/**
 * The student's period for each of the template's: the one with the same name,
 * else the one in the same place, else none.
 */
export function defaultPeriods(from: Year, to: Year): Record<string, string> {
  const map: Record<string, string> = {};
  from.periods.forEach((period, i) => {
    const same = to.periods.find(
      (one) => one.name.trim().toLowerCase() === period.name.trim().toLowerCase(),
    );
    const there = same ?? to.periods[i];
    if (there) map[period.name] = there.name;
  });
  return map;
}

/** The same week and weekday of another span; clamped to its last week, which needs a check. */
function sameWeekday(day: Day, from: Span, to: Span): { day: Day; check: boolean } {
  const week = weekOf(from, day);
  const weekday = daysBetween(mondayOf(day), day);
  const moved = addDays(mondayOfWeek(to, week), weekday);
  if (moved <= to.ends) return { day: moved, check: false };
  const last = addDays(mondayOfWeek(to, weeksIn(to)), weekday);
  return { day: last <= to.ends ? last : to.ends, check: true };
}

/**
 * A day of the template on the student's calendar: the same week and weekday
 * of the matching period, or of the year for a day outside every period. A day
 * past the end of a shorter period lands in its last week and needs a check.
 */
export function shiftDay(day: Day, shift: Shift): { day: Day; check: boolean } {
  if (shift.from.starts === shift.to.starts && shift.from.ends === shift.to.ends) {
    const samePeriods = shift.from.periods.every((period) => {
      const there = shift.to.periods.find(
        (one) => one.name === shift.periods[period.name],
      );
      return there && there.starts === period.starts && there.ends === period.ends;
    });
    if (samePeriods) return { day, check: false };
  }
  const period = shift.from.periods.find((one) => one.starts <= day && day <= one.ends);
  const target = period
    ? shift.to.periods.find((one) => one.name === shift.periods[period.name])
    : null;
  if (period && target) return sameWeekday(day, period, target);
  return sameWeekday(day, shift.from, shift.to);
}

export interface ShiftedCourse {
  course: Course;
  /** Names of the deadlines and items whose day needs a check: past the end of a shorter period. */
  checks: string[];
}

/** A template course with its days on the student's calendar, and its periods by their names. */
export function shiftCourse(course: Course, shift: Shift): ShiftedCourse {
  const checks: string[] = [];
  const move = (day: Day, title: string) => {
    const moved = shiftDay(day, shift);
    if (moved.check) checks.push(title);
    return moved.day;
  };
  const periodName = (name: string) => shift.periods[name] ?? name;
  return {
    course: {
      ...course,
      periods: course.periods
        ? { from: periodName(course.periods.from), to: periodName(course.periods.to) }
        : null,
      deadlines: course.deadlines.map((deadline) => {
        const due = move(deadline.due, deadline.title);
        return {
          ...deadline,
          due,
          steps: shiftSteps(deadline.steps, deadline.due, due),
        };
      }),
      items: course.items.map((item) => ({ ...item, on: move(item.on, item.title) })),
    },
    checks,
  };
}

/** A plan's steps after its deadline moved: as many days before it as they were. */
function shiftSteps(steps: Step[], from: Day, to: Day): Step[] {
  if (from === to) return steps;
  return steps.map((step) =>
    step.by ? { ...step, by: addDays(to, daysBetween(from, step.by)) } : step,
  );
}

// ---------- Adding a template ----------

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The student's course a template course is: by its name, or by its learning platform code. */
export function matchCourse(course: Course, courses: Course[]): Course | null {
  return (
    courses.find((one) => same(one.title, course.title)) ??
    (course.platform?.trim()
      ? (courses.find(
          (one) => one.platform?.trim() && same(one.platform, course.platform!),
        ) ?? null)
      : null)
  );
}

/** How many deadlines, items and topics something adds. */
export interface Counts {
  deadlines: number;
  items: number;
  topics: number;
}

const none = (): Counts => ({ deadlines: 0, items: 0, topics: 0 });

/** Whether two days are at most a week apart. */
const near = (a: Day, b: Day) => Math.abs(daysBetween(a, b)) <= 7;

/** An entry of the template the student's course has: by template id, else by name and day. */
function findOwn<T extends { title: string; template?: TemplateRef | null }>(
  own: T[],
  incoming: T,
  day: (entry: T) => Day | null,
): number {
  const id = incoming.template?.id;
  const byId = id ? own.findIndex((one) => one.template?.id === id) : -1;
  if (byId >= 0) return byId;
  return own.findIndex(
    (one) =>
      !one.template?.id &&
      same(one.title, incoming.title) &&
      (day(one) === null || day(incoming) === null || near(day(one)!, day(incoming)!)),
  );
}

/** Fills what `own` leaves empty with what `incoming` has. */
function fill<T extends object>(own: T, incoming: T, keys: Array<keyof T>): T {
  const next = { ...own };
  for (const key of keys) {
    const value = next[key];
    const empty = value === undefined || value === null || value === "";
    if (empty && incoming[key] !== undefined) next[key] = incoming[key];
  }
  return next;
}

const DEADLINE_FILL: Array<keyof Deadline> = ["weight", "length", "handIn"];
const ITEM_FILL: Array<keyof TrackerItem> = [
  "progress",
  "takes",
  "where",
  "recording",
  "for",
  "doi",
  "isbn",
];
const TOPIC_FILL: Array<keyof Topic> = ["lecture", "for", "covers"];

export interface Merged {
  course: Course;
  added: Counts;
  /** Entries the student had that the template's now fill in. */
  matched: Counts;
}

/**
 * A template course merged into the student's own: an entry that matches by
 * name and day keeps everything the student wrote, gets the template's id, and
 * only fills keys that are empty (and a plan when it has none). The rest is
 * added. Nothing of the student's is changed or removed.
 */
export function mergeCourse(own: Course, incoming: Course): Merged {
  const added = none();
  const matched = none();
  const deadlines = [...own.deadlines];
  for (const deadline of incoming.deadlines) {
    const at = findOwn(deadlines, deadline, (one) => one.due);
    if (at < 0) {
      deadlines.push(deadline);
      added.deadlines++;
      continue;
    }
    const kept = fill(deadlines[at], deadline, DEADLINE_FILL);
    deadlines[at] = {
      ...kept,
      steps: kept.steps.length > 0 ? kept.steps : deadline.steps,
      template: kept.template?.id ? kept.template : deadline.template,
    };
    matched.deadlines++;
  }
  const items = [...own.items];
  for (const item of incoming.items) {
    const at = findOwn(items, item, (one) => one.on);
    if (at < 0) {
      items.push(item);
      added.items++;
      continue;
    }
    const kept = fill(items[at], item, ITEM_FILL);
    items[at] = {
      ...kept,
      template: kept.template?.id ? kept.template : item.template,
    };
    matched.items++;
  }
  const topics = [...own.topics];
  for (const topic of incoming.topics) {
    const at = findOwn(topics, topic, () => null);
    if (at < 0) {
      topics.push(topic);
      added.topics++;
      continue;
    }
    const kept = fill(topics[at], topic, TOPIC_FILL);
    topics[at] = {
      ...kept,
      template: kept.template?.id ? kept.template : topic.template,
    };
    matched.topics++;
  }
  const course = fill(own, incoming, [
    "credits",
    "scale",
    "pass",
    "platform",
    "subject",
  ]);
  return {
    course: {
      ...course,
      periods: own.periods ?? incoming.periods,
      intro: own.intro || incoming.intro,
      deadlines,
      items,
      topics,
    },
    added,
    matched,
  };
}

/** What happens to a course of the template: merged into a course of the student's, added, or left out. */
export type CourseChoice =
  { action: "merge"; into: string } | { action: "new" } | { action: "skip" };

/** One year of the template and where it goes. */
export interface YearPlan {
  /** The template year's folder. */
  from: string;
  /** The student's year's folder; null makes a new year with the template's days. */
  to: string | null;
  /** The student's period for each of the template's, by name. */
  periods: Record<string, string>;
  /** By the template course's path; a course left out isn't added. */
  courses: Record<string, CourseChoice>;
}

export interface AddPlan {
  /** Where the template comes from, as `scholark.it/@a-jansen/cog-neuro`, or a file's name. */
  source: string;
  version: number;
  years: YearPlan[];
  /** Whether the copy follows the teacher's changes. */
  updates?: boolean;
}

export interface Added {
  /** The study plan's files to write: changed and new ones. */
  pages: Record<string, string>;
  added: Counts;
  matched: Counts;
  /** New courses, by name. */
  courses: string[];
  /** Courses merged into one the student had, by name. */
  merged: string[];
  /** Deadlines and items whose day needs a check, by course. */
  checks: Array<{ course: string; titles: string[] }>;
}

/**
 * Adds the picked part of a template to a study plan. Days move to the
 * student's periods; courses the student has are merged into, never changed
 * otherwise. Each course added or merged remembers the template, its version
 * and its course there, so later versions reach it.
 */
export function addTemplate(
  template: Record<string, string>,
  pages: Record<string, string>,
  plan: AddPlan,
): Added {
  const result: Added = {
    pages: {},
    added: none(),
    matched: none(),
    courses: [],
    merged: [],
    checks: [],
  };
  const sum = (to: Counts, from: Counts) => {
    to.deadlines += from.deadlines;
    to.items += from.items;
    to.topics += from.topics;
  };
  const taken = new Set(Object.keys(pages));
  const all = { ...pages };
  for (const yearPlan of plan.years) {
    const from = readYear(yearPlan.from, template[`${yearPlan.from}/${YEAR_FILE}`]);
    if (!from) continue;
    let to: Year | null = yearPlan.to
      ? readYear(yearPlan.to, all[`${yearPlan.to}/${YEAR_FILE}`])
      : null;
    if (!to) {
      const folder = yearFolderFor(from.name, taken);
      taken.add(folder);
      to = { ...from, folder };
      const yearFile = `${folder}/${YEAR_FILE}`;
      result.pages[yearFile] = writeYear(template[`${yearPlan.from}/${YEAR_FILE}`], to);
      all[yearFile] = result.pages[yearFile];
    }
    const shift: Shift = {
      from,
      to,
      periods: { ...defaultPeriods(from, to), ...yearPlan.periods },
    };
    const renamed = Object.fromEntries(
      Object.entries(shift.periods).filter(([a, b]) => a !== b),
    );
    for (const [path, choice] of Object.entries(yearPlan.courses)) {
      if (choice.action === "skip" || template[path] === undefined) continue;
      if (!isCoursePath(path, from.folder)) continue;
      const shifted = shiftCourse(readCourse(path, template[path]), shift);
      const courseTemplate = {
        source: plan.source,
        version: plan.version,
        course: path,
        periods: renamed,
        updates: plan.updates ?? true,
      };
      if (shifted.checks.length > 0)
        result.checks.push({ course: shifted.course.title, titles: shifted.checks });
      const into = choice.action === "merge" ? all[choice.into] : undefined;
      if (choice.action === "merge" && into !== undefined) {
        const merged = mergeCourse(readCourse(choice.into, into), shifted.course);
        const written = writeCourse({ ...merged.course, template: courseTemplate });
        result.pages[choice.into] = written;
        all[choice.into] = written;
        sum(result.added, merged.added);
        sum(result.matched, merged.matched);
        result.merged.push(merged.course.title);
        continue;
      }
      const target = coursePathFor(to.folder, shifted.course.title, taken);
      taken.add(target);
      const written = writeCourse({
        ...shifted.course,
        path: target,
        template: courseTemplate,
      });
      result.pages[target] = written;
      all[target] = written;
      sum(result.added, {
        deadlines: shifted.course.deadlines.length,
        items: shifted.course.items.length,
        topics: shifted.course.topics.length,
      });
      result.courses.push(shifted.course.title);
    }
  }
  return result;
}

// ---------- Versions ----------

export type EntryKind = "deadline" | "item" | "topic";

/** One change between two versions of a template, as the teacher publishes them. */
export interface TemplateChange {
  /** The template course's path. */
  course: string;
  courseTitle: string;
  /** Null for a whole course added or removed. */
  kind: EntryKind | null;
  id: string;
  title: string;
  change: "new" | "moved" | "removed" | "changed";
  /** For a move: the day and time it had, and has. */
  from?: { day: Day; time: string | null };
  to?: { day: Day; time: string | null };
  /** For a change: what changed, by key. */
  fields?: string[];
}

type Entry = Deadline | TrackerItem | Topic;

const dayOfEntry = (kind: EntryKind, entry: Entry) =>
  kind === "deadline"
    ? { day: (entry as Deadline).due, time: (entry as Deadline).time }
    : kind === "item"
      ? { day: (entry as TrackerItem).on, time: (entry as TrackerItem).time }
      : null;

const FIELDS: Record<EntryKind, string[]> = {
  deadline: ["title", "kind", "weight", "length", "handIn", "notes"],
  item: ["title", "kind", "takes", "where", "recording", "for", "doi", "isbn", "notes"],
  topic: ["title", "lecture", "for", "covers", "notes"],
};

const valueOf = (entry: Entry, key: string): string => {
  if (key === "progress") return String((entry as TrackerItem).progress?.total ?? "");
  const value = (entry as unknown as Record<string, unknown>)[key];
  return value === null || value === undefined ? "" : String(value);
};

const stepsOf = (deadline: Deadline) =>
  deadline.steps.map((step) => `${step.text.trim()}·${step.by ?? ""}`).join("\n");

function changedFields(kind: EntryKind, before: Entry, after: Entry): string[] {
  const fields = [...FIELDS[kind], ...(kind === "item" ? ["progress"] : [])].filter(
    (key) => valueOf(before, key) !== valueOf(after, key),
  );
  if (kind === "deadline" && stepsOf(before as Deadline) !== stepsOf(after as Deadline))
    fields.push("plan");
  return fields;
}

function entriesOf(course: Course): Array<[EntryKind, Entry]> {
  return [
    ...course.deadlines.map((one) => ["deadline", one] as [EntryKind, Entry]),
    ...course.items.map((one) => ["item", one] as [EntryKind, Entry]),
    ...course.topics.map((one) => ["topic", one] as [EntryKind, Entry]),
  ];
}

/** Template courses by path. */
function coursesByPath(pages: Record<string, string>): Map<string, Course> {
  const found = new Map<string, Course>();
  for (const year of yearsOf(pages))
    for (const course of coursesOf(pages, year.folder)) found.set(course.path, course);
  return found;
}

/** What changed from one version of a template to the next, course by course. */
export function diffTemplates(
  before: Record<string, string>,
  after: Record<string, string>,
): TemplateChange[] {
  const old = coursesByPath(before);
  const changes: TemplateChange[] = [];
  for (const [path, course] of coursesByPath(after)) {
    const was = old.get(path);
    old.delete(path);
    if (!was) {
      changes.push({
        course: path,
        courseTitle: course.title,
        kind: null,
        id: "",
        title: course.title,
        change: "new",
      });
      continue;
    }
    const wasEntries = new Map<string, Entry>(
      entriesOf(was).flatMap(([kind, entry]) =>
        entry.template?.id ? [[`${kind}:${entry.template.id}`, entry] as const] : [],
      ),
    );
    for (const [kind, entry] of entriesOf(course)) {
      const id = entry.template?.id;
      if (!id) continue;
      const key = `${kind}:${id}`;
      const prior = wasEntries.get(key);
      wasEntries.delete(key);
      const base = {
        course: path,
        courseTitle: course.title,
        kind,
        id,
        title: entry.title,
      };
      if (!prior) {
        changes.push({ ...base, change: "new" });
        continue;
      }
      const a = dayOfEntry(kind, prior);
      const b = dayOfEntry(kind, entry);
      if (a && b && (a.day !== b.day || a.time !== b.time))
        changes.push({ ...base, change: "moved", from: a, to: b });
      const fields = changedFields(kind, prior, entry);
      if (fields.length > 0) changes.push({ ...base, change: "changed", fields });
    }
    for (const [key, entry] of wasEntries) {
      const kind = key.slice(0, key.indexOf(":")) as EntryKind;
      changes.push({
        course: path,
        courseTitle: course.title,
        kind,
        id: entry.template!.id,
        title: entry.title,
        change: "removed",
      });
    }
  }
  for (const [path, course] of old)
    changes.push({
      course: path,
      courseTitle: course.title,
      kind: null,
      id: "",
      title: course.title,
      change: "removed",
    });
  return changes;
}

export interface Updated {
  course: Course;
  /** How many entries changed. */
  changes: number;
}

const moved = (day: Day, time: string | null): CalendarChange => ({
  kind: "moved",
  from: day,
  time,
});

/**
 * A student's course brought to the template's next version. `before` and
 * `after` are the template's course at the version the student has and at the
 * next one, with their days already on the student's calendar (shiftCourse).
 * What the student changed wins: a day follows the teacher only when the
 * student kept the old one, and so does every other key. New entries are added
 * as new; removed ones stay, marked removed. Without `after` the course left
 * the template: every entry from it is marked removed.
 */
export function updateCourse(
  own: Course,
  before: Course | null,
  after: Course | null,
  version: number,
): Updated {
  let changes = 0;
  const next = <T extends Entry>(
    kind: EntryKind,
    mine: T[],
    old: T[],
    now: T[],
    copy: (mine: T, old: T, now: T) => T,
  ): T[] => {
    const result = [...mine];
    const oldById = new Map(
      old.flatMap((one) => (one.template?.id ? [[one.template.id, one] as const] : [])),
    );
    const nowIds = new Set(
      now.flatMap((one) => (one.template?.id ? [one.template.id] : [])),
    );
    for (const entry of now) {
      const id = entry.template?.id;
      if (!id) continue;
      const at = result.findIndex((one) => one.template?.id === id);
      const prior = oldById.get(id);
      if (at < 0) {
        // Not in the student's course: new, unless the student deleted it.
        if (!prior) {
          result.push({ ...entry, template: { id, change: { kind: "new" } } });
          changes++;
        }
        continue;
      }
      const current = result[at];
      if (!prior) {
        if (current.template?.change?.kind === "removed") {
          result[at] = { ...current, template: { id, change: null } };
          changes++;
        }
        continue;
      }
      const updated = copy(current, prior, entry);
      const wasRemoved = current.template?.change?.kind === "removed";
      const a = dayOfEntry(kind, current);
      const b = dayOfEntry(kind, updated);
      const movedNow = a && b && (a.day !== b.day || a.time !== b.time);
      const change: CalendarChange | null = wasRemoved
        ? null
        : movedNow
          ? current.template?.change?.kind === "new"
            ? current.template.change
            : current.template?.change?.kind === "moved"
              ? current.template.change
              : moved(a.day, a.time)
          : (current.template?.change ?? null);
      const result1 = { ...updated, template: { id, change } };
      if (JSON.stringify(result1) !== JSON.stringify(current)) {
        result[at] = result1;
        changes++;
      }
    }
    for (const [id] of oldById) {
      if (nowIds.has(id)) continue;
      const at = result.findIndex((one) => one.template?.id === id);
      if (at < 0 || result[at].template?.change?.kind === "removed") continue;
      result[at] = { ...result[at], template: { id, change: { kind: "removed" } } };
      changes++;
    }
    return result;
  };

  /** Each key follows the template only where the student kept the old value. */
  const follow =
    <T extends Entry>(keys: string[]) =>
    (mine: T, old: T, now: T): T => {
      const out = { ...mine } as Record<string, unknown>;
      for (const key of keys) {
        if (key === "progress") {
          const m = (mine as TrackerItem).progress;
          const o = (old as TrackerItem).progress;
          const n = (now as TrackerItem).progress;
          if (
            (m?.total ?? null) === (o?.total ?? null) &&
            (o?.total ?? null) !== (n?.total ?? null)
          )
            out.progress = n
              ? { done: Math.min(m?.done ?? 0, n.total), total: n.total }
              : null;
          continue;
        }
        if (valueOf(mine, key) === valueOf(old, key))
          out[key] = (now as unknown as Record<string, unknown>)[key];
      }
      return out as T;
    };

  const followDay = <T extends Entry>(kind: EntryKind, mine: T, old: T, now: T): T => {
    const m = dayOfEntry(kind, mine)!;
    const o = dayOfEntry(kind, old)!;
    const n = dayOfEntry(kind, now)!;
    if (m.day !== o.day || m.time !== o.time || (o.day === n.day && o.time === n.time))
      return mine;
    return kind === "deadline"
      ? ({ ...mine, due: n.day, time: n.time } as T)
      : ({ ...mine, on: n.day, time: n.time } as T);
  };

  const deadlines = next<Deadline>(
    "deadline",
    own.deadlines,
    before?.deadlines ?? [],
    after?.deadlines ?? [],
    (mine, old, now) => {
      const keys = follow<Deadline>(["title", "kind", "weight", "length", "handIn"])(
        mine,
        old,
        now,
      );
      const dated = followDay("deadline", keys, old, now);
      // The plan follows when the student kept it as it was, ticks and all kept by text.
      const steps =
        stepsOf(mine) === stepsOf(old)
          ? shiftSteps(now.steps, now.due, dated.due).map((step) => ({
              ...step,
              done: mine.steps.some((one) => one.done && same(one.text, step.text)),
            }))
          : dated.due !== mine.due
            ? shiftSteps(mine.steps, mine.due, dated.due)
            : mine.steps;
      return { ...dated, steps };
    },
  );
  const items = next<TrackerItem>(
    "item",
    own.items,
    before?.items ?? [],
    after?.items ?? [],
    (mine, old, now) =>
      followDay(
        "item",
        follow<TrackerItem>([
          "title",
          "kind",
          "takes",
          "where",
          "recording",
          "for",
          "doi",
          "isbn",
          "progress",
        ])(mine, old, now),
        old,
        now,
      ),
  );
  const topics = next<Topic>(
    "topic",
    own.topics,
    before?.topics ?? [],
    after?.topics ?? [],
    (mine, old, now) =>
      follow<Topic>(["title", "lecture", "for", "covers"])(mine, old, now),
  );
  const course: Course = { ...own, deadlines, items, topics };
  if (before && after) {
    for (const key of ["credits", "scale", "pass"] as const) {
      const m = JSON.stringify(own[key] ?? null);
      const o = JSON.stringify(before[key] ?? null);
      const n = JSON.stringify(after[key] ?? null);
      if (m === o && o !== n) {
        (course as unknown as Record<string, unknown>)[key] = after[key];
        changes++;
      }
    }
  }
  if (own.template) course.template = { ...own.template, version };
  return { course, changes };
}

/** Whether a course has template changes not seen yet. */
export function unseenTemplateChanges(course: Course): number {
  return [...course.deadlines, ...course.items, ...course.topics].filter((entry) => {
    const change = entry.template?.change;
    return change && !(change.kind === "removed" && change.seen);
  }).length;
}

/** The course with its template changes seen: new and moved lose their mark, removed becomes removed, seen. */
export function markTemplateSeen(course: Course): Course {
  const seen = <T extends Entry>(entry: T): T => {
    const change = entry.template?.change;
    if (!change || !entry.template) return entry;
    return {
      ...entry,
      template: {
        id: entry.template.id,
        change: change.kind === "removed" ? { kind: "removed", seen: true } : null,
      },
    };
  };
  return {
    ...course,
    deadlines: course.deadlines.map(seen),
    items: course.items.map(seen),
    topics: course.topics.map(seen),
  };
}

// ---------- Following a template ----------

/** "scholark.it/@a-jansen/cog-neuro": the address Waypoint asks the server by, "@a-jansen/cog-neuro"; null for a file's name. */
export function templateAddress(source: string): string | null {
  const found = /(?:^|\/)(@[a-z0-9-]{3,30}\/[a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/.exec(
    source.trim(),
  );
  return found ? found[1] : null;
}

/** A template course at one version, with its days moved onto the student's year. */
function shiftedAt(
  files: Record<string, string>,
  path: string,
  year: Year,
  periods: Record<string, string>,
): Course | null {
  const folder = path.split("/")[0] ?? "";
  const from = readYear(folder, files[`${folder}/${YEAR_FILE}`]);
  if (!from || files[path] === undefined) return null;
  const shift: Shift = {
    from,
    to: year,
    periods: { ...defaultPeriods(from, year), ...periods },
  };
  return shiftCourse(readCourse(path, files[path]), shift).course;
}

/**
 * A student's course brought from the template version it has (`before`, that version's
 * files) to a later one (`after`), on the student's own year: what updateCourse does, with
 * the days moved first. Null when the course follows no template, or doesn't follow changes.
 */
export function followTemplate(
  own: Course,
  year: Year,
  before: Record<string, string>,
  after: Record<string, string>,
  version: number,
): Updated | null {
  const from = own.template;
  if (!from || !from.updates || !from.course) return null;
  const old = shiftedAt(before, from.course, year, from.periods);
  const now = shiftedAt(after, from.course, year, from.periods);
  return updateCourse(own, old, now, version);
}
