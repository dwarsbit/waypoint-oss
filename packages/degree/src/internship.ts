import { isDay, type Day } from "./parts";
import { readList } from "./thesis";

/**
 * An internship, as docs/format.md specifies it: a course with an `## Internship` section
 * that says its first and last day, where it is, how many days a week and who supervises it.
 */
export interface Internship {
  /** Where it is: the company or organization; empty when the file doesn't say. */
  where: string;
  /** Its first and last day. */
  starts: Day;
  ends: Day;
  /** How many days a week it takes, 1 to 7; null when the file doesn't say. */
  days: number | null;
  /** Who supervises it there; empty for none. */
  supervisor: string;
  /** What comes after the list, kept as written. */
  notes: string;
  /** Lines of the list Waypoint doesn't know, kept as written. */
  otherLines: string[];
}

/**
 * The lines under `## Internship`; null when they don't say its first and last day, so that
 * a section someone wrote with that name stays as it is.
 */
export function readInternship(lines: string[]): Internship | null {
  const internship: Internship = {
    where: "",
    starts: "",
    ends: "",
    days: null,
    supervisor: "",
    notes: "",
    otherLines: [],
  };
  const { notes, otherLines } = readList(lines, (key, value) => {
    if (key === "where") internship.where = value;
    else if (key === "starts" && isDay(value)) internship.starts = value;
    else if (key === "ends" && isDay(value)) internship.ends = value;
    else if (key === "days a week" && /^[1-7]$/.test(value))
      internship.days = Number(value);
    else if (key === "supervisor") internship.supervisor = value;
    else return false;
    return true;
  });
  if (!internship.starts || !internship.ends || internship.ends < internship.starts)
    return null;
  return { ...internship, notes, otherLines };
}

/** The lines of `## Internship`. */
export function writeInternship(internship: Internship): string {
  const list = [
    ...(internship.where.trim() ? [`- Where: ${internship.where.trim()}`] : []),
    `- Starts: ${internship.starts}`,
    `- Ends: ${internship.ends}`,
    ...(internship.days ? [`- Days a week: ${internship.days}`] : []),
    ...(internship.supervisor.trim()
      ? [`- Supervisor: ${internship.supervisor.trim()}`]
      : []),
    ...internship.otherLines,
  ];
  return [
    "## Internship",
    list.join("\n"),
    ...(internship.notes.trim() ? [internship.notes.trim()] : []),
  ].join("\n\n");
}
