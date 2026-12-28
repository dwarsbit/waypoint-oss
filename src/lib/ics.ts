import type {
  Syllabus,
  SyllabusDeadline,
  SyllabusLecture,
} from "@scholarkit/contracts";
import {
  addDays,
  dateOf,
  dayOf,
  isDay,
  type Day,
  type DeadlineKind,
  type Span,
} from "./year";

/**
 * Calendar files (.ics, RFC 5545) from a learning platform or a timetable, read in the
 * app: no model, so on every plan. Each event becomes a deadline or a lecture, by what its
 * name says, in the same shape the server answers for a syllabus.
 */

/** How many occurrences one repeating event gives at most. */
const MAX_REPEATS = 120;

interface Property {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** The lines of a calendar, unfolded: a line starting with a space or tab goes on the one before. */
function linesOf(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
}

/** `NAME;PARAM=value;PARAM="quoted:value":VALUE` */
function propertyOf(line: string): Property | null {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ":" && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const [name, ...rest] = line.slice(0, colon).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const params: Record<string, string> = {};
  for (const param of rest) {
    const at = param.indexOf("=");
    if (at > 0)
      params[param.slice(0, at).toUpperCase()] = param
        .slice(at + 1)
        .replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

/** A text value without its escapes, on one line. */
const textOf = (value: string) =>
  value
    .replace(/\\[nN]/g, " ")
    .replace(/\\([,;\\])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

interface When {
  on: Day;
  /** `HH:MM`, or "" for the whole day. */
  time: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A DATE or DATE-TIME as a day and a time on the computer's clock. UTC (Z) is turned into
 * local time; a time with a TZID or none is taken as written, as the platform's own zone.
 */
function whenOf(property: Property): When | null {
  const found = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(
    property.value.trim(),
  );
  if (!found) return null;
  const [, y, m, d, hh, mm, , utc] = found;
  if (hh === undefined || property.params.VALUE === "DATE") {
    const on = `${y}-${m}-${d}`;
    return isDay(on) ? { on, time: "" } : null;
  }
  if (utc) {
    const local = new Date(Date.UTC(+y, +m - 1, +d, +hh, +mm));
    if (Number.isNaN(local.getTime())) return null;
    return {
      on: dayOf(local),
      time: `${pad(local.getHours())}:${pad(local.getMinutes())}`,
    };
  }
  const on = `${y}-${m}-${d}`;
  if (!isDay(on) || +hh > 23 || +mm > 59) return null;
  return { on, time: `${hh}:${mm}` };
}

interface Event {
  uid: string;
  summary: string;
  location: string;
  categories: string;
  /** The start of DESCRIPTION: platforms name the course there. */
  description: string;
  start: When;
  /** RRULE, as written. */
  rule: string;
  /** Days left out of the repeats: EXDATE, and those a RECURRENCE-ID event replaces. */
  except: Set<Day>;
  /** The day of the repeat this event replaces, for a RECURRENCE-ID event. */
  replaces: Day | null;
}

function eventsOf(text: string): Event[] {
  const events: Event[] = [];
  let current: (Partial<Event> & { except: Set<Day>; cancelled?: boolean }) | null =
    null;
  let depth = 0;
  for (const line of linesOf(text)) {
    const property = propertyOf(line);
    if (!property) continue;
    if (property.name === "BEGIN") {
      if (property.value.toUpperCase() === "VEVENT" && depth === 0) {
        current = { except: new Set() };
      } else if (current) depth++;
      continue;
    }
    if (property.name === "END") {
      if (depth > 0) depth--;
      else if (property.value.toUpperCase() === "VEVENT" && current) {
        if (current.start && current.summary && !current.cancelled)
          events.push({
            uid: current.uid ?? "",
            summary: current.summary,
            location: current.location ?? "",
            categories: current.categories ?? "",
            description: current.description ?? "",
            start: current.start,
            rule: current.rule ?? "",
            except: current.except,
            replaces: current.replaces ?? null,
          });
        current = null;
      }
      continue;
    }
    // Lines of an alarm inside the event aren't the event's.
    if (!current || depth > 0) continue;
    switch (property.name) {
      case "UID":
        current.uid = property.value.trim();
        break;
      case "SUMMARY":
        current.summary = textOf(property.value);
        break;
      case "LOCATION":
        current.location = textOf(property.value);
        break;
      case "DESCRIPTION":
        current.description = textOf(property.value).slice(0, 500);
        break;
      case "CATEGORIES":
        current.categories = textOf(property.value);
        break;
      case "DTSTART":
        current.start = whenOf(property) ?? undefined;
        break;
      case "DUE":
        // A VTODO's due day; some platforms put assignments in events with DUE too.
        current.start ??= whenOf(property) ?? undefined;
        break;
      case "RRULE":
        current.rule = property.value.trim();
        break;
      case "EXDATE":
        for (const value of property.value.split(",")) {
          const day = whenOf({ ...property, value });
          if (day) current.except.add(day.on);
        }
        break;
      case "RECURRENCE-ID":
        current.replaces = whenOf(property)?.on ?? null;
        break;
      case "STATUS":
        current.cancelled = property.value.trim().toUpperCase() === "CANCELLED";
        break;
    }
  }
  return events;
}

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/**
 * The days a repeating event falls on: daily and weekly rules, with INTERVAL, COUNT, UNTIL
 * and a weekly BYDAY. Other rules give their first day only.
 */
export function repeatsOf(start: Day, rule: string, until: Day): Day[] {
  if (!rule) return [start];
  const parts = Object.fromEntries(
    rule.split(";").map((part) => {
      const [key, value = ""] = part.split("=");
      return [key.toUpperCase(), value.toUpperCase()];
    }),
  );
  const interval = Math.max(1, Number(parts.INTERVAL) || 1);
  const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
  const ruleUntil = parts.UNTIL
    ? whenOf({ name: "UNTIL", params: {}, value: parts.UNTIL })
    : null;
  const last = ruleUntil && ruleUntil.on < until ? ruleUntil.on : until;
  const days: Day[] = [];
  if (parts.FREQ === "DAILY") {
    for (
      let day = start;
      day <= last && days.length < Math.min(count, MAX_REPEATS);
      day = addDays(day, interval)
    )
      days.push(day);
  } else if (parts.FREQ === "WEEKLY") {
    const weekdays = parts.BYDAY
      ? parts.BYDAY.split(",")
          .map((one: string) => WEEKDAYS.indexOf(one.slice(-2)))
          .filter((one: number) => one >= 0)
      : [dateOf(start).getDay()];
    // From the Sunday of the start's week, every `interval` weeks.
    const sunday = addDays(start, -dateOf(start).getDay());
    for (let week = sunday; week <= last; week = addDays(week, 7 * interval)) {
      for (const weekday of [...weekdays].sort()) {
        const day = addDays(week, weekday);
        if (day < start || day > last) continue;
        if (days.length >= Math.min(count, MAX_REPEATS)) return days;
        days.push(day);
      }
    }
  } else days.push(start);
  return days;
}

type Found =
  | { kind: "deadline"; deadline: SyllabusDeadline["kind"] }
  | { kind: "reading" }
  | { kind: "lecture" };

/** A pattern for any of the words, whole, in any case and script. */
const words = (...list: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join("|")})(?![\\p{L}\\p{N}])`, "iu");

const EXAM = words(
  "exams?",
  "midterms?",
  "mid-term",
  "toets",
  "deeltoets",
  "tentamen",
  "hertentamen",
  "resit",
  "retake",
  "klausur",
  "prüfung",
  "examen",
  "partiel",
);
/** Exam words that may name a class too: "Final lecture", "Quiz section". */
const MAYBE_EXAM = words("finals?", "tests?", "quiz");
const HAND_IN = words(
  "due",
  "deadline",
  "hand[- ]?in",
  "submission",
  "submit",
  // "Lab" alone is a class.
  "lab reports?",
  "inleveren",
  "inlevering",
  "labverslag",
  "abgabe",
  "laborbericht",
  "rendu",
);
const MAYBE_HAND_IN = words(
  "assignments?",
  "essay",
  "report",
  "paper",
  "opdracht",
  "hausarbeit",
  "devoir",
);
const PRESENTATION = words(
  "presentations?",
  "presentatie",
  "referat",
  "präsentation",
  "exposé",
  "soutenance",
);
const READING = words(
  "read",
  "readings?",
  "chapters?",
  "lezen",
  "literatuur",
  "lektüre",
  "lecture de",
);
const LECTURE = words(
  "lectures?",
  "seminars?",
  "class",
  "classes",
  "lab",
  "tutorials?",
  "workshops?",
  "practical",
  "werkcollege",
  "hoorcollege",
  "college",
  "vorlesung",
  "übung",
  "cours",
  "td",
  "tp",
);

/** What an event is, by its name and categories. */
export function kindOf(summary: string, categories: string, allDay: boolean): Found {
  const text = `${summary} ${categories}`;
  // "Lecture de …" is French for reading; check it before lectures.
  if (/(?<![\p{L}])lecture de(?![\p{L}])/iu.test(text)) return { kind: "reading" };
  if (PRESENTATION.test(text)) return { kind: "deadline", deadline: "presentation" };
  if (EXAM.test(text)) return { kind: "deadline", deadline: "exam" };
  if (HAND_IN.test(text)) return { kind: "deadline", deadline: "hand-in" };
  const lecture = LECTURE.test(text);
  if (!lecture && MAYBE_EXAM.test(text)) return { kind: "deadline", deadline: "exam" };
  if (!lecture && MAYBE_HAND_IN.test(text))
    return { kind: "deadline", deadline: "hand-in" };
  if (READING.test(text)) return { kind: "reading" };
  if (lecture) return { kind: "lecture" };
  // An appointment with a time is most likely a class; a whole day, something due.
  return allDay ? { kind: "deadline", deadline: "hand-in" } : { kind: "lecture" };
}

/** Each day an event falls on in a span, with the repeats and their exceptions worked out. */
function occurrences(events: Event[], span: Span) {
  // The repeats a RECURRENCE-ID event replaces.
  const replaced = new Map<string, Set<Day>>();
  for (const event of events)
    if (event.replaces && event.uid)
      replaced.set(
        event.uid,
        (replaced.get(event.uid) ?? new Set()).add(event.replaces),
      );

  const found: Array<{ event: Event; on: Day }> = [];
  for (const event of events) {
    const skip = event.replaces
      ? new Set<Day>()
      : (replaced.get(event.uid) ?? new Set());
    const days = event.replaces
      ? [event.start.on]
      : repeatsOf(event.start.on, event.rule, span.ends);
    for (const on of days)
      if (
        on >= span.starts &&
        on <= span.ends &&
        !event.except.has(on) &&
        !skip.has(on)
      )
        found.push({ event, on });
  }
  found.sort(
    (a, b) =>
      a.on.localeCompare(b.on) ||
      a.event.start.time.localeCompare(b.event.start.time) ||
      a.event.summary.localeCompare(b.event.summary),
  );
  return found;
}

/**
 * A calendar as a syllabus: its events in `span` (a year, as a rule), each as a deadline,
 * a reading or a lecture. Lectures that share a name without a number get one, in order,
 * so a topic can name the lecture it was taught in.
 */
export function readCalendar(text: string, span: Span): Syllabus {
  const found = occurrences(eventsOf(text), span);

  const syllabus: Syllabus = {
    course: { title: calendarName(text), code: "", credits: null },
    deadlines: [],
    readings: [],
    lectures: [],
    topics: [],
  };
  const seen = new Set<string>();
  for (const { event, on } of found) {
    const key = `${event.summary}\n${on}\n${event.start.time}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const base = {
      title: event.summary.slice(0, 300),
      on,
      time: event.start.time,
      unsure: false,
      when: "",
    };
    const kind = kindOf(event.summary, event.categories, event.start.time === "");
    if (kind.kind === "deadline")
      syllabus.deadlines.push({ ...base, kind: kind.deadline, weight: "" });
    else if (kind.kind === "reading")
      syllabus.readings.push({
        ...base,
        pages: 0,
        doi: doiIn(event.summary),
        isbn: "",
      });
    else syllabus.lectures.push({ ...base, where: event.location.slice(0, 120) });
  }
  syllabus.lectures = numbered(syllabus.lectures);
  return syllabus;
}

/** "Statistics lecture" six times becomes "Statistics lecture 1" to "… 6". */
function numbered(lectures: SyllabusLecture[]): SyllabusLecture[] {
  const counts = new Map<string, number>();
  for (const lecture of lectures)
    counts.set(lecture.title, (counts.get(lecture.title) ?? 0) + 1);
  const next = new Map<string, number>();
  return lectures.map((lecture) => {
    if ((counts.get(lecture.title) ?? 0) < 2 || /\d\s*$/.test(lecture.title))
      return lecture;
    const n = (next.get(lecture.title) ?? 0) + 1;
    next.set(lecture.title, n);
    return { ...lecture, title: `${lecture.title} ${n}` };
  });
}

/** The calendar's name, when it gives one. */
function calendarName(text: string): string {
  for (const line of linesOf(text)) {
    if (/^BEGIN:VEVENT/i.test(line)) break;
    const property = propertyOf(line);
    if (property?.name === "X-WR-CALNAME") return textOf(property.value).slice(0, 200);
  }
  return "";
}

/** Whether a file is a calendar, by its name or its first line. */
export const isCalendarFile = (name: string, text: string) =>
  /\.(ics|ical|ifb|icalendar)$/i.test(name) ||
  /^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text.slice(0, 200));

/** A DOI written in a text, as "10.1017/S0140525X12000477"; empty when it has none. */
export function doiIn(text: string): string {
  return /\b(10\.\d{4,9}\/[^\s"<>]+[^\s"<>.,;:)])/.exec(text)?.[1] ?? "";
}

/** An event of a learning platform's calendar, as Waypoint keeps in step with it. */
export interface PlatformEvent {
  /** Its UID, with the day of the repeat for one of a repeating event. */
  id: string;
  /** Its name, without the course the platform adds to it. */
  title: string;
  kind: DeadlineKind | "reading" | "lecture";
  on: Day;
  time: string | null;
  where: string;
  /** Where the platform names the course: categories, "[Course]", "PSY4012:", the location. */
  labels: string[];
  /** Everything an event says, to find its course in. */
  text: string;
}

/** A course code at the start of a name: "PSY4012: Essay 2", "PHIL-201 - Quiz". */
const CODE_PREFIX = /^([A-Z]{2,}[A-Z0-9._-]*\d[A-Z0-9._-]*)[ \t]*(?::|[-–|])[ \t]+/;
/** What platforms add after a deadline's name: " - Due", " is due", " closes". */
const DUE_SUFFIX =
  /[ \t]+(?:-[ \t]+(?:due|availability ends|end date)|is due|closes|opens)$/i;

/** A name without the course the platform put in it, and where it was. */
export function cleanEventTitle(summary: string): { title: string; labels: string[] } {
  let title = summary.trim();
  const labels: string[] = [];
  const bracket = /[ \t]*\[([^\]]{1,200})\]$/.exec(title);
  if (bracket) {
    labels.push(bracket[1].trim());
    title = title.slice(0, bracket.index).trim();
  }
  const code = CODE_PREFIX.exec(title);
  if (code) {
    labels.push(code[1]);
    title = title.slice(code[0].length).trim();
  }
  title = title.replace(DUE_SUFFIX, "").trim();
  return { title: title || summary.trim(), labels };
}

/**
 * A learning platform's calendar as events to keep in step with: each in `span` once, by
 * an id that stays when the platform moves it. Lectures that share a name are numbered, as
 * an import numbers them. `platform` is the one the link is from: Brightspace puts the course
 * where others put the room.
 */
export function platformEvents(
  text: string,
  span: Span,
  platform: string | null = null,
): PlatformEvent[] {
  const events: PlatformEvent[] = [];
  const seen = new Set<string>();
  for (const { event, on } of occurrences(eventsOf(text), span)) {
    const repeats = event.rule !== "" || event.replaces !== null;
    const base = event.uid || `${event.summary}`;
    const id = (repeats ? `${base}/${event.replaces ?? on}` : base)
      .replace(/\s+/g, " ")
      .slice(0, 400);
    if (seen.has(id)) continue;
    seen.add(id);
    const found = kindOf(event.summary, event.categories, event.start.time === "");
    const kind = found.kind === "deadline" ? found.deadline : found.kind;
    const cleaned = cleanEventTitle(event.summary);
    const courseInPlace = found.kind === "deadline" || platform === "Brightspace";
    const labels = [
      ...event.categories.split(",").map((one) => one.trim()),
      ...cleaned.labels,
      ...(courseInPlace ? [event.location.trim()] : []),
    ].filter((one, n, all) => one && all.indexOf(one) === n);
    events.push({
      id,
      title: cleaned.title.slice(0, 300),
      kind,
      on,
      time: event.start.time || null,
      where:
        found.kind === "lecture" && !courseInPlace ? event.location.slice(0, 120) : "",
      labels,
      text: [event.summary, event.categories, event.location, event.description].join(
        "\n",
      ),
    });
  }
  // "Statistics lecture" six times in a course becomes "Statistics lecture 1" to "… 6".
  const keyOf = (one: PlatformEvent) => `${one.labels[0] ?? ""}\n${one.title}`;
  const counts = new Map<string, number>();
  for (const one of events)
    if (one.kind === "lecture")
      counts.set(keyOf(one), (counts.get(keyOf(one)) ?? 0) + 1);
  const next = new Map<string, number>();
  return events.map((one) => {
    const key = keyOf(one);
    if (
      one.kind !== "lecture" ||
      (counts.get(key) ?? 0) < 2 ||
      /\d\s*$/.test(one.title)
    )
      return one;
    const n = (next.get(key) ?? 0) + 1;
    next.set(key, n);
    return { ...one, title: `${one.title} ${n}` };
  });
}
