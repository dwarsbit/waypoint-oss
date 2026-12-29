import {
  isDay,
  PROPERTY,
  readNotesPageRef,
  readStep,
  TIME,
  withIds,
  writeNotesPageRef,
  writeStep,
  type Day,
  type NotesPageRef,
  type Span,
  type Step,
} from "./parts";

/**
 * The thesis of a course as its file has it, as docs/format.md specifies: `## Thesis` with what
 * its plan is made from, `## Chapters` and `## Meetings`. thesis-plan.ts works out the days.
 */

/** What part of the thesis a chapter belongs to, which says when it is written. */
export type PhaseId = "prepare" | "research" | "write";
export const PHASES: PhaseId[] = ["prepare", "research", "write"];

/** With research of your own that the chapters are about, or chapter by chapter. */
export type ThesisKind = "own-data" | "chapters";

/** Something the supervisor reads: planned days, and when it was really sent and came back. */
export interface Round {
  /** The day it is drafted, and goes to the supervisor. */
  draft: Day | null;
  /** Whether the student chose the draft's day: planning again keeps it. */
  fixed: boolean;
  /** The day the feedback should be back; null when it gets none of its own. */
  feedback: Day | null;
  /** The day it is revised. */
  revised: Day | null;
  sent: Day | null;
  back: Day | null;
}

/** A page a chapter is written in: a file of a Cursive or Polemic project, or all of it. */
export interface ChapterDocument {
  app: "cursive" | "polemic";
  project: string;
  /** The file's id in the project, and its path then; empty when it is the whole project. */
  file: string;
  path: string;
}

export interface Chapter extends Round {
  /** Unique in its thesis: the name, with a number after it when two share one. */
  id: string;
  title: string;
  phase: PhaseId;
  /** How many words it should have, and has. */
  words: number;
  written: number;
  /** The day its work starts. */
  starts: Day | null;
  /** The day it was finished; null while it isn't. */
  done: Day | null;
  document: ChapterDocument | null;
  /** The paragraphs after the list, as Markdown. */
  notes: string;
  steps: Step[];
  /** Lines of the list Waypoint doesn't know, kept as written. */
  otherLines: string[];
  /** Lines of the plan that aren't steps, kept as written. */
  otherPlanLines: string[];
}

export interface Meeting {
  /** Its day and time, with a number after it when two share them. */
  id: string;
  day: Day;
  /** `HH:MM`, or null for the whole day. */
  time: string | null;
  /** Who it is with, when that isn't the supervisor. */
  with: string;
  where: string;
  /** Its page in the course's notes. */
  page: NotesPageRef | null;
  notes: string;
  /** What to talk about; ticked once it was. */
  discuss: Step[];
  /** What was agreed: tasks, each with the day it should be done by. */
  agreed: Step[];
  otherLines: string[];
}

export interface Thesis {
  starts: Day;
  /** The id of the course's deadline it is handed in for. */
  handIn: string;
  supervisor: string;
  /** How many days the supervisor needs to read something. */
  reads: number;
  kind: ThesisKind;
  /** Words someone drafts in an hour; null for Waypoint's own guess. */
  wordsAnHour: number | null;
  /** Days to revise after feedback, and to spare before the hand-in; null for a week. */
  revise: number | null;
  spare: number | null;
  /** When the supervisor reads nothing, in order. */
  away: Span[];
  /** The full draft: every chapter together. */
  full: Round;
  notes: string;
  /** In the order they are written. */
  chapters: Chapter[];
  /** By day. */
  meetings: Meeting[];
  otherLines: string[];
  /** Headings under `## Chapters` and `## Meetings` that can't be read, kept as written. */
  otherChapters: string;
  otherMeetings: string;
}

/** How long the supervisor reads when nothing says so, in days. */
export const READS = 7;

export const newRound = (): Round => ({
  draft: null,
  fixed: false,
  feedback: null,
  revised: null,
  sent: null,
  back: null,
});

export const newThesis = (starts: Day, handIn: string): Thesis => ({
  starts,
  handIn,
  supervisor: "",
  reads: READS,
  kind: "own-data",
  wordsAnHour: null,
  revise: null,
  spare: null,
  away: [],
  full: newRound(),
  notes: "",
  chapters: [],
  meetings: [],
  otherLines: [],
  otherChapters: "",
  otherMeetings: "",
});

export const newChapter = (
  title: string,
  words: number,
  phase: PhaseId,
): Omit<Chapter, "id"> => ({
  ...newRound(),
  title,
  phase,
  words,
  written: 0,
  starts: null,
  done: null,
  document: null,
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
});

export const newMeeting = (
  day: Day,
  time: string | null,
  where = "",
): Omit<Meeting, "id"> => ({
  day,
  time,
  with: "",
  where,
  page: null,
  notes: "",
  discuss: [],
  agreed: [],
  otherLines: [],
});

/** Chapters with an id each, by their names. */
export const withChapterIds = (chapters: Array<Omit<Chapter, "id">>): Chapter[] =>
  withIds(chapters);

/** What a meeting is called in the file: its day and time. */
export const meetingHeading = ({ day, time }: Pick<Meeting, "day" | "time">) =>
  time ? `${day} ${time}` : day;

export const meetingsByDay = <T extends Pick<Meeting, "day" | "time">>(meetings: T[]) =>
  [...meetings].sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.time ?? "24:00").localeCompare(b.time ?? "24:00"),
  );

/** Meetings by day, with an id each: the day and time. */
export const withMeetingIds = (meetings: Array<Omit<Meeting, "id">>): Meeting[] =>
  withIds(
    meetingsByDay(meetings).map((meeting) => ({
      ...meeting,
      title: meetingHeading(meeting),
    })),
  ).map(({ title: _title, ...meeting }) => meeting);

// ---------- Reading ----------

const KIND_TEXT: Record<ThesisKind, string> = {
  "own-data": "own data",
  chapters: "chapter by chapter",
};

const DAYS = /^(\d{1,3})[ \t]*(d|days?|w|weeks?)$/i;
/** "7 days" or "2 weeks", as days. */
function readDays(value: string): number | null {
  const found = DAYS.exec(value);
  if (!found) return null;
  return Number(found[1]) * (/^w/i.test(found[2]) ? 7 : 1);
}
const writeDays = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

const SPAN = /^(\d{4}-\d{2}-\d{2})(?:[ \t]+to[ \t]+(\d{4}-\d{2}-\d{2}))?$/;
const DRAFT = /^(\d{4}-\d{2}-\d{2})(?:[ \t]*,[ \t]*(fixed))?$/i;

/** Reads a line about the days of a chapter or of the full draft; false when it is another. */
function readRoundLine(round: Round, key: string, value: string): boolean {
  if (key === "draft") {
    const found = DRAFT.exec(value);
    if (!found || !isDay(found[1])) return false;
    round.draft = found[1];
    round.fixed = Boolean(found[2]);
    return true;
  }
  if (key !== "feedback" && key !== "revised" && key !== "sent" && key !== "back")
    return false;
  if (!isDay(value)) return false;
  round[key] = value;
  return true;
}

const roundLines = (round: Round, draft: string) => [
  ...(round.draft ? [`- ${draft}: ${round.draft}${round.fixed ? ", fixed" : ""}`] : []),
  ...(round.feedback ? [`- Feedback: ${round.feedback}`] : []),
  ...(round.revised ? [`- Revised: ${round.revised}`] : []),
  ...(round.sent ? [`- Sent: ${round.sent}`] : []),
  ...(round.back ? [`- Back: ${round.back}`] : []),
];

/** A list, then paragraphs: `take` reads a line of the list, and gives false for one it can't. */
export function readList(
  lines: string[],
  take: (key: string, value: string) => boolean,
): { notes: string; otherLines: string[] } {
  const otherLines: string[] = [];
  let at = 0;
  for (; at < lines.length; at++) {
    const property = PROPERTY.exec(lines[at]);
    if (property) {
      const key = property[1].trim().toLowerCase().replace(/\s+/g, " ");
      if (!take(key, property[2].trim())) otherLines.push(lines[at]);
    } else if (lines[at].trim()) break;
  }
  return { notes: lines.slice(at).join("\n").trim(), otherLines };
}

/** Splits an entry's lines at its `####` headings: what comes before, and each part by name. */
function readParts(lines: string[], names: string[]) {
  const parts = new Map<string, string[]>([["", []]]);
  let now = "";
  for (const line of lines) {
    const name = /^####[ \t]+(.+?)[ \t]*$/.exec(line)?.[1].toLowerCase();
    if (name && names.includes(name) && !parts.has(name)) {
      now = name;
      parts.set(name, []);
    } else parts.get(now)!.push(line);
  }
  return parts;
}

/**
 * The lines under `## Thesis`; null when they don't say when it starts, so that a section
 * someone wrote with that name stays as it is.
 */
export function readThesis(lines: string[]): Thesis | null {
  const thesis = newThesis("", "");
  const whole = (value: string) => (/^\d{1,5}$/.test(value) ? Number(value) : 0);
  const { notes, otherLines } = readList(lines, (key, value) => {
    if (key === "starts" && isDay(value)) thesis.starts = value;
    else if (key === "hand in") thesis.handIn = value;
    else if (key === "supervisor") thesis.supervisor = value;
    else if (key === "reads in" && readDays(value) !== null)
      thesis.reads = readDays(value)!;
    else if (key === "kind" && /^(own data|chapter by chapter)$/i.test(value))
      thesis.kind = /^own/i.test(value) ? "own-data" : "chapters";
    else if (key === "words an hour" && whole(value) > 0)
      thesis.wordsAnHour = whole(value);
    else if (key === "revise in" && readDays(value) !== null)
      thesis.revise = readDays(value);
    else if (key === "to spare" && readDays(value) !== null)
      thesis.spare = readDays(value);
    else if (key === "away") {
      const [, starts = "", ends = starts] = SPAN.exec(value) ?? [];
      if (!isDay(starts) || !isDay(ends) || ends < starts) return false;
      thesis.away.push({ starts, ends });
    } else
      return (
        key !== "draft" &&
        readRoundLine(thesis.full, key === "full draft" ? "draft" : key, value)
      );
    return true;
  });
  if (!thesis.starts) return null;
  thesis.away.sort((a, b) => a.starts.localeCompare(b.starts));
  return { ...thesis, notes, otherLines };
}

/** The lines of `## Thesis`. */
export function writeThesis(thesis: Thesis): string {
  const list = [
    `- Starts: ${thesis.starts}`,
    ...(thesis.handIn.trim() ? [`- Hand in: ${thesis.handIn.trim()}`] : []),
    ...(thesis.supervisor.trim() ? [`- Supervisor: ${thesis.supervisor.trim()}`] : []),
    `- Reads in: ${writeDays(thesis.reads)}`,
    `- Kind: ${KIND_TEXT[thesis.kind]}`,
    ...(thesis.wordsAnHour ? [`- Words an hour: ${thesis.wordsAnHour}`] : []),
    ...(thesis.revise !== null ? [`- Revise in: ${writeDays(thesis.revise)}`] : []),
    ...(thesis.spare !== null ? [`- To spare: ${writeDays(thesis.spare)}`] : []),
    ...thesis.away.map(({ starts, ends }) => `- Away: ${starts} to ${ends}`),
    ...roundLines(thesis.full, "Full draft"),
    ...thesis.otherLines,
  ];
  return [
    "## Thesis",
    list.join("\n"),
    ...(thesis.notes.trim() ? [thesis.notes.trim()] : []),
  ].join("\n\n");
}

const DOCUMENT =
  /^(cursive|polemic)\/([A-Za-z0-9_-]{1,64})(?:\/([^\s·/]{1,200}))?(?:[ \t]+·[ \t]+(.+))?$/i;

/** "cursive/Ab12/f7x · Methods.md", or "polemic/Ab12" for a whole project. */
export function readChapterDocument(value: string): ChapterDocument | null {
  const found = DOCUMENT.exec(value.trim());
  return found
    ? {
        app: found[1].toLowerCase() as ChapterDocument["app"],
        project: found[2],
        file: found[3] ?? "",
        path: found[4]?.trim() ?? "",
      }
    : null;
}

export const writeChapterDocument = ({ app, project, file, path }: ChapterDocument) =>
  `${app}/${project}${file ? `/${file}` : ""}${path ? ` · ${path}` : ""}`;

/** "620 of 1800", or "1800" while nothing is written. */
const WORDS = /^(?:(\d{1,7})[ \t]+of[ \t]+)?(\d{1,7})$/i;

/** One chapter from its `###` heading and the lines under it. */
export function readChapter(title: string, lines: string[]): Omit<Chapter, "id"> {
  const chapter = newChapter(title, 0, "write");
  const parts = readParts(lines, ["plan"]);
  const { notes, otherLines } = readList(parts.get("")!, (key, value) => {
    if (key === "phase" && (PHASES as string[]).includes(value.toLowerCase()))
      chapter.phase = value.toLowerCase() as PhaseId;
    else if (key === "words" && WORDS.test(value)) {
      const [, written = "0", words] = WORDS.exec(value)!;
      chapter.words = Number(words);
      chapter.written = Number(written);
    } else if (key === "starts" && isDay(value)) chapter.starts = value;
    else if (key === "done" && isDay(value)) chapter.done = value;
    else if (key === "document" && readChapterDocument(value))
      chapter.document = readChapterDocument(value);
    else return readRoundLine(chapter, key, value);
    return true;
  });
  for (const line of parts.get("plan") ?? []) {
    const step = readStep(line);
    if (step) chapter.steps.push(step);
    else if (line.trim()) chapter.otherPlanLines.push(line);
  }
  return { ...chapter, notes, otherLines };
}

export function writeChapter(chapter: Chapter): string {
  const list = [
    `- Phase: ${chapter.phase}`,
    `- Words: ${chapter.written} of ${chapter.words}`,
    ...(chapter.starts ? [`- Starts: ${chapter.starts}`] : []),
    ...roundLines(chapter, "Draft"),
    ...(chapter.done ? [`- Done: ${chapter.done}`] : []),
    ...(chapter.document
      ? [`- Document: ${writeChapterDocument(chapter.document)}`]
      : []),
    ...chapter.otherLines,
  ];
  return [
    `### ${chapter.title.trim()}`,
    list.join("\n"),
    ...(chapter.notes.trim() ? [chapter.notes.trim()] : []),
    ...writeSteps("Plan", chapter.steps, chapter.otherPlanLines),
  ].join("\n\n");
}

const writeSteps = (name: string, steps: Step[], others: string[] = []) =>
  steps.length > 0 || others.length > 0
    ? [[`#### ${name}`, "", ...steps.map(writeStep), ...others].join("\n")]
    : [];

/** One meeting from its `###` heading and the lines under it; null when that isn't a day. */
export function readMeeting(
  heading: string,
  lines: string[],
): Omit<Meeting, "id"> | null {
  const [day = "", time = "", ...more] = heading.trim().split(/[ \tT]+/);
  if (!isDay(day) || (time && !TIME.test(time)) || more.length > 0) return null;
  const meeting = newMeeting(day, time || null);
  const parts = readParts(lines, ["to discuss", "agreed"]);
  const { notes, otherLines } = readList(parts.get("")!, (key, value) => {
    if (key === "with") meeting.with = value;
    else if (key === "where") meeting.where = value;
    else if (key === "notes page" && readNotesPageRef(value))
      meeting.page = readNotesPageRef(value);
    else return false;
    return true;
  });
  // A line without a box is one that still has to be ticked.
  const steps = (name: string) =>
    (parts.get(name) ?? []).flatMap((line) =>
      line.trim()
        ? [
            readStep(line) ?? {
              text: line.replace(/^\s*[-*][ \t]+/, "").trim(),
              by: null,
              done: false,
            },
          ]
        : [],
    );
  return {
    ...meeting,
    notes,
    otherLines,
    discuss: steps("to discuss"),
    agreed: steps("agreed"),
  };
}

export function writeMeeting(meeting: Meeting): string {
  const list = [
    ...(meeting.with.trim() ? [`- With: ${meeting.with.trim()}`] : []),
    ...(meeting.where.trim() ? [`- Where: ${meeting.where.trim()}`] : []),
    ...(meeting.page ? [`- Notes page: ${writeNotesPageRef(meeting.page)}`] : []),
    ...meeting.otherLines,
  ];
  return [
    `### ${meetingHeading(meeting)}`,
    ...(list.length > 0 ? [list.join("\n")] : []),
    ...(meeting.notes.trim() ? [meeting.notes.trim()] : []),
    ...writeSteps("To discuss", meeting.discuss),
    ...writeSteps("Agreed", meeting.agreed),
  ].join("\n\n");
}
