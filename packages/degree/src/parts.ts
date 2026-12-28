/**
 * What the files of a degree are made of, as docs/format.md specifies: days, times, steps and
 * the lines of a list. year.ts and thesis.ts read and write with these.
 */

/** A day, as `YYYY-MM-DD`. */
export type Day = string;

/** Days from one to another, both included. */
export interface Span {
  starts: Day;
  ends: Day;
}

// ---------- Days ----------

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** `HH:MM`. */
export const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Whether a string is a day that exists, as `YYYY-MM-DD`. */
export function isDay(value: string): boolean {
  const match = DAY.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  return date.toISOString().slice(0, 10) === value;
}

/** The day of a date, in the computer's time zone. */
export function dayOf(date: Date): Day {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon on a day, in the computer's time zone: safe from summer time. */
export function dateOf(day: Day): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Days from one day to another: negative when `to` comes first. */
export function daysBetween(from: Day, to: Day): number {
  const [a, b] = [from, to].map((day) => {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86_400_000);
}

export function addDays(day: Day, days: number): Day {
  const date = dateOf(day);
  date.setDate(date.getDate() + days);
  return dayOf(date);
}

/** The Monday of a day's week. */
export function mondayOf(day: Day): Day {
  const weekday = (dateOf(day).getDay() + 6) % 7;
  return addDays(day, -weekday);
}

// ---------- Lines ----------

/** "1 h 35 min", "2 h", "40 min", as minutes. */
export function readMinutes(value: string): number | null {
  const found =
    /^(?:(\d+)[ \t]*h(?:ours?|rs?)?)?[ \t]*(?:(\d+)[ \t]*m(?:in(?:utes?)?)?)?$/i.exec(
      value.trim(),
    );
  if (!found || (found[1] === undefined && found[2] === undefined)) return null;
  const minutes = Number(found[1] ?? 0) * 60 + Number(found[2] ?? 0);
  return minutes > 0 ? minutes : null;
}

/** Minutes as the format writes them: "1 h 35 min". */
export function writeMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export interface Step {
  text: string;
  /** The day it should be done by. */
  by: Day | null;
  /** About how long it takes, in minutes; null or absent when it doesn't say. */
  takes?: number | null;
  done: boolean;
}

const STEP = /^[-*][ \t]+\[([ xX])\][ \t]+(.*)$/;
const STEP_BY = /^(.*?)[ \t]+·[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*$/;
const STEP_TAKES = /^(.*?\S)[ \t]+·[ \t]+(\d+ (?:h|min)(?: \d+ min)?)[ \t]*$/;

/** `- [ ] Fill in the form · 1 h · 2027-03-18`; null for another line. */
export function readStep(line: string): Step | null {
  const step = STEP.exec(line);
  if (!step) return null;
  const by = STEP_BY.exec(step[2]);
  const text = (by ? by[1] : step[2]).trim();
  const takes = STEP_TAKES.exec(text);
  const minutes = takes && readMinutes(takes[2]);
  return {
    text: takes && minutes ? takes[1] : text,
    by: by && isDay(by[2]) ? by[2] : null,
    ...(minutes ? { takes: minutes } : {}),
    done: step[1] !== " ",
  };
}

export const writeStep = (step: Step) =>
  `- [${step.done ? "x" : " "}] ${[
    step.text.trim(),
    ...(step.takes ? [writeMinutes(step.takes)] : []),
    ...(step.by ? [step.by] : []),
  ].join(" · ")}`;

/** A line of the list under a heading, such as `- Due: 2027-03-26`. */
export const PROPERTY = /^[-*][ \t]+([A-Za-z][A-Za-z ]*?):[ \t]*(.*)$/;

/** A page of a course's notes: its file id, and its path then, which finds it when its id changed. */
export interface NotesPageRef {
  id: string;
  path: string;
}

/** "<file id> · <path>", as the `Notes page` key holds it. */
export function readNotesPageRef(value: string): NotesPageRef | null {
  const found = /^([^\s·]{1,200})(?:[ \t]+·[ \t]+(.+))?$/.exec(value.trim());
  return found ? { id: found[1], path: found[2]?.trim() ?? "" } : null;
}

export const writeNotesPageRef = (ref: NotesPageRef) =>
  `${ref.id}${ref.path ? ` · ${ref.path}` : ""}`;

/** Ids for deadlines, items and the rest: their names, with " 2", " 3" for a name that comes again. */
export function withIds<T extends { title: string }>(
  entries: T[],
): Array<T & { id: string }> {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const key = entry.title.trim().toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return { ...entry, id: count === 1 ? entry.title : `${entry.title} ${count}` };
  });
}
