import { msg, t, tn } from "@scholarkit/i18n";
import {
  addDays,
  daysBetween,
  type Course,
  type Day,
  type Deadline,
  type DeadlineKind,
} from "./year";
import {
  meetingsByDay,
  newMeeting,
  withMeetingIds,
  type Chapter,
  type Meeting,
  type PhaseId,
  type Thesis,
  type ThesisKind,
} from "@scholarkit/degree/thesis";
import {
  handInOf,
  isThesis,
  type ChapterState,
  type GivenUp,
  type ThesisCourse,
} from "@scholarkit/degree/thesis-plan";

// A thesis's format and its rules live in @scholarkit/degree, beside the rest of the files.
export * from "@scholarkit/degree/thesis";
export * from "@scholarkit/degree/thesis-plan";

/** What each phase of a thesis is called; the middle one is what the thesis is about. */
const PHASE_LABELS: Record<ThesisKind, Record<PhaseId, string>> = {
  "own-data": {
    prepare: msg("Prepare"),
    research: msg("Research"),
    write: msg("Write up"),
  },
  chapters: {
    prepare: msg("Prepare"),
    research: msg("Chapters"),
    write: msg("Finish"),
  },
};
export const phaseLabel = (kind: ThesisKind, phase: PhaseId) =>
  t(PHASE_LABELS[kind][phase]);

const STATE_LABELS: Record<ChapterState, string> = {
  "to-write": msg("To write"),
  writing: msg("Writing"),
  "with-supervisor": msg("With your supervisor"),
  revising: msg("Revising"),
  done: msg("Done"),
};
export const stateLabel = (state: ChapterState) => t(STATE_LABELS[state]);

/** "5 days", "1 week", "3 weeks". */
export const daysLabel = (days: number) =>
  days > 0 && days % 7 === 0
    ? tn(days / 7, "{count} week", "{count} weeks")
    : tn(days, "{count} day", "{count} days");

/** The words a thesis starts with, until the student fills in their own. */
export const FIRST_WORDS = 10_000;

/** The chapters each kind of thesis starts with, and their part of the words in percent. */
const FIRST_CHAPTERS: Record<
  ThesisKind,
  Array<{ title: string; share: number; phase: PhaseId }>
> = {
  "own-data": [
    { title: msg("Theory"), share: 25, phase: "prepare" },
    { title: msg("Methods"), share: 18, phase: "research" },
    { title: msg("Results"), share: 20, phase: "write" },
    { title: msg("Discussion"), share: 22, phase: "write" },
    { title: msg("Introduction"), share: 15, phase: "write" },
  ],
  chapters: [
    { title: msg("Chapter 1"), share: 25, phase: "research" },
    { title: msg("Chapter 2"), share: 25, phase: "research" },
    { title: msg("Chapter 3"), share: 25, phase: "research" },
    { title: msg("Introduction"), share: 15, phase: "write" },
    { title: msg("Conclusion"), share: 10, phase: "write" },
  ],
};
export const firstChapters = (kind: ThesisKind, words = FIRST_WORDS) =>
  FIRST_CHAPTERS[kind].map(({ title, share, phase }) => ({
    title: t(title),
    words: Math.round((words * share) / 1000) * 10,
    phase,
  }));

/** Chapters whose words add up to `total`, each its share of it, in tens. */
export function shareWords<T extends { words: number }>(chapters: T[], total: number) {
  const now = chapters.reduce((sum, one) => sum + one.words, 0);
  const words = chapters.map((one) =>
    now > 0
      ? Math.round((one.words * total) / now / 10) * 10
      : Math.round(total / chapters.length / 10) * 10,
  );
  // What rounding leaves over goes to the longest one.
  const most = words.indexOf(Math.max(...words));
  words[most] += total - words.reduce((sum, one) => sum + one, 0);
  return chapters.map((one, n) => ({ ...one, words: Math.max(0, words[n]) }));
}

/** The days most theses have beside the hand-in, to add as deadlines. */
export const MILESTONES: Array<{ title: string; kind: DeadlineKind }> = [
  { title: msg("Proposal"), kind: "hand-in" },
  { title: msg("Green light"), kind: "presentation" },
  { title: msg("Defense"), kind: "presentation" },
];

/** What a plan had no time for, for the student. */
const GIVEN_UP: Record<GivenUp, string> = {
  spare: msg("There is no time to spare."),
  "chapter-feedback": msg(
    "There is no time for feedback on each chapter: your supervisor reads the full draft.",
  ),
  "full-feedback": msg("There is no time for feedback on the full draft."),
};
export const givenUpText = (gaveUp: GivenUp[]) =>
  gaveUp.map((one) => t(GIVEN_UP[one])).join(" ");

/** The theses of the study plan that a year shows: its own, and those that run on into it. */
export function thesesIn(
  courses: Course[],
  year: { folder: string; starts: Day; ends: Day },
): ThesisCourse[] {
  const mine = (course: Course) => course.path.startsWith(`${year.folder}/`);
  return courses
    .filter(isThesis)
    .filter(
      (course) =>
        mine(course) ||
        (course.thesis.starts <= year.ends &&
          (handInOf(course)?.due ?? "") >= year.starts),
    )
    .sort((a, b) => Number(mine(b)) - Number(mine(a)));
}

/** The days a timeline shows: from the start until a little after the last thing in it. */
export function spanOf(
  course: ThesisCourse,
  milestones: Deadline[],
): { starts: Day; ends: Day } {
  const { thesis } = course;
  const days = [
    thesis.starts,
    ...milestones.map((one) => one.due),
    ...thesis.meetings.map((one) => one.day),
    ...[thesis.full, ...thesis.chapters].flatMap((one) =>
      [one.draft, one.feedback, one.revised, one.sent, one.back].filter(
        (day): day is Day => day !== null,
      ),
    ),
    ...thesis.chapters.flatMap((one) => (one.starts ? [one.starts] : [])),
  ].sort();
  const last = days[days.length - 1];
  return {
    starts: days[0],
    ends: addDays(last, Math.max(7, Math.round(daysBetween(days[0], last) * 0.05))),
  };
}

/** The first of every month in a span, thinned out when there are many. */
export function monthsIn({ starts, ends }: { starts: Day; ends: Day }): Day[] {
  const months: Day[] = starts.endsWith("-01") ? [starts] : [];
  let [year, month] = starts.split("-").map(Number);
  for (;;) {
    month++;
    if (month > 12) [year, month] = [year + 1, 1];
    const day = `${year}-${String(month).padStart(2, "0")}-01`;
    if (day > ends) break;
    months.push(day);
  }
  const step = Math.ceil((months.length + 1) / 12);
  return months.filter((_, n) => (n + 1) % step === 0);
}

/** How often the supervisor is met, when the meetings around one are evenly apart. */
export function rhythmOf(thesis: Thesis, id: string): number | null {
  const at = thesis.meetings.findIndex((one) => one.id === id);
  const [before, now, after] = [at - 1, at, at + 1].map((n) => thesis.meetings[n]?.day);
  if (!now) return null;
  const gaps = [
    ...(before ? [daysBetween(before, now)] : []),
    ...(after ? [daysBetween(now, after)] : []),
  ];
  const [gap] = gaps;
  return gap && gap % 7 === 0 && gaps.every((one) => one === gap) ? gap / 7 : null;
}
/** "Every week", "Every two weeks". */
export const rhythmLabel = (weeks: number) =>
  weeks === 1
    ? t("Every week")
    : tn(weeks, "Every {count} week", "Every {count} weeks");

/** Who a meeting is with: the supervisor, when it doesn't say. */
export const personOf = (thesis: Thesis, meeting?: { with: string }) =>
  meeting?.with || thesis.supervisor;
export const meetingTitle = (thesis: Thesis, meeting: { with: string }) => {
  const name = personOf(thesis, meeting);
  return name ? t("Meeting with {name}", { name }) : t("Meeting");
};

/** The first meeting from today on. */
export const nextMeeting = (course: ThesisCourse, today: Day): Meeting | undefined =>
  course.thesis.meetings.find((one) => one.day >= today);

/** A meeting with the course whose thesis it is about. */
export interface DatedMeeting {
  course: ThesisCourse;
  meeting: Meeting;
}

/** The meetings of every thesis, soonest first. */
export const meetingsOf = (courses: ThesisCourse[]): DatedMeeting[] =>
  courses
    .flatMap((course) => course.thesis.meetings.map((meeting) => ({ course, meeting })))
    .sort((a, b) =>
      `${a.meeting.day} ${a.meeting.time ?? ""}`.localeCompare(
        `${b.meeting.day} ${b.meeting.time ?? ""}`,
      ),
    );

/** After a meeting's name: its time and place, and how much there is to discuss. */
export const meetingDetails = ({ time, where, discuss }: Meeting): string[] => {
  const open = discuss.filter((one) => !one.done).length;
  return [
    time ?? "",
    where,
    open > 0 ? tn(open, "{count} to discuss", "{count} to discuss") : "",
  ].filter(Boolean);
};

// Changing one thing in a thesis.

export const withChapter = (
  course: ThesisCourse,
  id: string,
  change: (chapter: Chapter) => Chapter,
): ThesisCourse => ({
  ...course,
  thesis: {
    ...course.thesis,
    chapters: course.thesis.chapters.map((one) => (one.id === id ? change(one) : one)),
  },
});

export const withFull = (
  course: ThesisCourse,
  change: (full: Thesis["full"]) => Thesis["full"],
): ThesisCourse => ({
  ...course,
  thesis: { ...course.thesis, full: change(course.thesis.full) },
});

export const withMeeting = (
  course: ThesisCourse,
  id: string,
  change: (meeting: Meeting) => Meeting,
): ThesisCourse => ({
  ...course,
  thesis: {
    ...course.thesis,
    meetings: course.thesis.meetings.map((one) => (one.id === id ? change(one) : one)),
  },
});

/** What the student fills in for a meeting. */
export type MeetingDraft = Pick<Meeting, "day" | "time" | "with" | "where">;

/**
 * The days of a meeting and the ones every few weeks after it, until the thesis is handed in:
 * those the supervisor is there for, and those they are away on.
 */
export function meetingDays(
  course: ThesisCourse,
  first: Day,
  weeks: number | null,
): { days: Day[]; away: Day[] } {
  const until = handInOf(course)?.due ?? first;
  const days = [first];
  const away: Day[] = [];
  for (let n = 1; weeks && n < 60; n++) {
    const day = addDays(first, n * weeks * 7);
    if (day > until) break;
    const gone = course.thesis.away.some((one) => one.starts <= day && day <= one.ends);
    (gone ? away : days).push(day);
  }
  return { days, away };
}

/**
 * Adds a meeting, and one every few weeks after it until the thesis is handed in, except on
 * days the supervisor is away.
 */
export function addMeetings(
  course: ThesisCourse,
  draft: MeetingDraft,
  weeks: number | null,
): ThesisCourse {
  const { days } = meetingDays(course, draft.day, weeks);
  const added = days.map((day) => ({
    ...newMeeting(day, draft.time, draft.where),
    with: draft.with,
  }));
  return {
    ...course,
    thesis: {
      ...course.thesis,
      meetings: withMeetingIds([...course.thesis.meetings, ...added]),
    },
  };
}

/** Changes a meeting, and the later ones with it: they move by as many days. */
export function moveMeeting(
  course: ThesisCourse,
  id: string,
  draft: MeetingDraft,
  later: boolean,
): ThesisCourse {
  const meeting = course.thesis.meetings.find((one) => one.id === id);
  if (!meeting) return course;
  const by = daysBetween(meeting.day, draft.day);
  return {
    ...course,
    thesis: {
      ...course.thesis,
      meetings: meetingsByDay(
        course.thesis.meetings.map((one) =>
          one === meeting || (later && one.day > meeting.day)
            ? { ...one, ...draft, day: addDays(one.day, by) }
            : one,
        ),
      ),
    },
  };
}

/** Takes a meeting out, and the ones after it too. */
export const withoutMeeting = (
  course: ThesisCourse,
  id: string,
  later: boolean,
): ThesisCourse => {
  const { meetings } = course.thesis;
  const day = meetings.find((one) => one.id === id)?.day ?? "";
  return {
    ...course,
    thesis: {
      ...course.thesis,
      meetings: meetings.filter((one) => one.id !== id && !(later && one.day > day)),
    },
  };
};

/** The id a chapter or meeting gets once the file is written, by the one it has now. */
export const idAfter = (
  entries: Array<{ id: string }>,
  written: Array<{ id: string }>,
  id: string,
) => written[entries.findIndex((one) => one.id === id)]?.id ?? null;
