import {
  addDays,
  dateOf,
  daysBetween,
  mondayOf,
  type Course,
  type Day,
  type Deadline,
  type Span,
} from "./year";
import { withIds } from "./parts";
import {
  newChapter,
  newThesis,
  PHASES,
  withChapterIds,
  type Chapter,
  type PhaseId,
  type Round,
  type Thesis,
  type ThesisKind,
} from "./thesis";

/**
 * Plan a thesis: works back from the day it is handed in. Fixed rules, no AI: it says by when
 * each chapter is drafted, when its feedback is back and when it is revised. What is sent, back
 * or done stays as it is, and so do the days the student chose.
 */

/** How the time is shared over the phases, when the student changes nothing. */
export const SHARES: Record<ThesisKind, Record<PhaseId, number>> = {
  // Close to what Utrecht University advises: 30% preparing, 50% research, 20% writing.
  "own-data": { prepare: 0.3, research: 0.4, write: 0.3 },
  chapters: { prepare: 0.1, research: 0.6, write: 0.3 },
};
/** Words someone drafts in an hour, when they don't say. A guess. */
export const WORDS_AN_HOUR = 250;
/** How much faster revising goes than writing. A guess. */
const REVISING = 4;
/** Days to revise with feedback, and to spare before the hand-in, when nothing says so. */
export const REVISE = 7;
export const SPARE = 7;
/** Never more than this part of the whole time is kept to spare, unless the student says so. */
const MOST_SPARE = 0.05;

export interface ChapterIn {
  id: string;
  words: number;
  written: number;
  phase: PhaseId;
  /** The day the student chose for the draft; null when the rules may. */
  fixed?: Day | null;
}

export interface PlanIn {
  starts: Day;
  due: Day;
  kind?: ThesisKind;
  /** Days the supervisor needs to read something. */
  reads: number;
  revise?: number | null;
  spare?: number | null;
  away?: Span[];
  /** What still has to be drafted, in the order it is written. */
  chapters: ChapterIn[];
  /** The full draft: the day the student chose for it, or when it was sent and came back. */
  full?: { fixed?: Day | null; sent?: Day | null; back?: Day | null };
}

export interface ChapterDays {
  id: string;
  starts: Day;
  draft: Day;
  /** Null when it goes to the supervisor with the full draft. */
  feedback: Day | null;
  revised: Day | null;
}

/** What there was no time for, in the order it is given up. */
export type GivenUp = "spare" | "chapter-feedback" | "full-feedback";

export interface ThesisDays {
  chapters: ChapterDays[];
  full: { draft: Day; feedback: Day | null; revised: Day };
  gaveUp: GivenUp[];
}

/** The Friday before a weekend; never before `min`. */
function workday(day: Day, min: Day): Day {
  const weekday = dateOf(day).getDay();
  const back = addDays(day, weekday === 6 ? -1 : weekday === 0 ? -2 : 0);
  return back < min ? min : back;
}
const earliest = (a: Day, b: Day) => (a < b ? a : b);
const latest = (a: Day, b: Day) => (a > b ? a : b);
const between = (day: Day, min: Day, max: Day) => latest(min, earliest(day, max));

/** The day something sent on `sent` is back: the supervisor reads on days they aren't away. */
export function backOn(sent: Day, reads: number, away: Span[] = []): Day {
  let day = sent;
  for (let left = reads; left > 0;) {
    day = addDays(day, 1);
    const gone = away.find((one) => one.starts <= day && day <= one.ends);
    if (gone) day = gone.ends;
    else left--;
  }
  return day;
}

/** The last day to send something to have it back on `back`. */
function sentFor(back: Day, reads: number, away: Span[]): Day {
  let sent = addDays(back, -reads);
  while (backOn(sent, reads, away) > back) sent = addDays(sent, -1);
  return sent;
}

/** The days of each phase, from the first to the hand-in. */
export function phasesOf(
  starts: Day,
  due: Day,
  kind: ThesisKind = "own-data",
): Array<Span & { id: PhaseId }> {
  const total = Math.max(0, daysBetween(starts, due));
  const shares = SHARES[kind];
  const ends = {
    prepare: addDays(starts, Math.max(0, Math.round(total * shares.prepare) - 1)),
    research: addDays(
      starts,
      Math.max(1, Math.round(total * (shares.prepare + shares.research)) - 1),
    ),
  };
  return [
    { id: "prepare", starts, ends: ends.prepare },
    { id: "research", starts: addDays(ends.prepare, 1), ends: ends.research },
    { id: "write", starts: addDays(ends.research, 1), ends: due },
  ];
}

/** What a chapter weighs: the words left, or a tenth of them all for one that is written. */
const weight = ({ words, written }: ChapterIn) =>
  Math.max(words - written, words * 0.1, 1);
const weigh = (chapters: ChapterIn[]) =>
  chapters.reduce((sum, one) => sum + weight(one), 0);

export function planThesis(input: PlanIn, today: Day = input.starts): ThesisDays {
  const { starts, due, kind = "own-data", reads, away = [] } = input;
  const total = Math.max(0, daysBetween(starts, due));
  const now = between(today, starts, due);
  const left = daysBetween(now, due);
  const gaveUp: GivenUp[] = [];

  // From the end: to spare, revising, the supervisor's reading, the full draft.
  let spare = input.spare ?? Math.min(SPARE, Math.floor(total * MOST_SPARE));
  let revise = input.revise ?? REVISE;
  const sent = input.full?.sent ?? null;
  /** How long the full draft is with the supervisor, for it to be back in time to revise. */
  const reading = () => {
    const back = addDays(due, -spare - revise);
    return daysBetween(sentFor(back, reads, away), back);
  };
  let round = reading();
  // The full draft gets at least half of what is left. Room for it is given up in this order.
  if (spare > 0 && spare + round + revise > left / 2) {
    spare = 0;
    round = reading();
    gaveUp.push("spare");
  }
  let chapterRounds = reads > 0;
  if (chapterRounds && round + revise > left / 2) {
    chapterRounds = false;
    if (input.chapters.some((one) => one.phase !== "write"))
      gaveUp.push("chapter-feedback");
  }
  if (round > 0 && !sent && round + revise > (left * 2) / 3) {
    round = 0;
    revise = Math.min(revise, Math.floor(left / 4));
    gaveUp.push("full-feedback");
  }

  let revised = workday(addDays(due, -spare), now);
  let fullDraft = workday(addDays(due, -spare - revise - round), now);
  let feedback = round > 0 ? workday(addDays(due, -spare - revise), fullDraft) : null;
  if (sent) {
    // It is with the supervisor already, or back: what is still open goes in while revising.
    fullDraft = sent;
    feedback = input.full?.back ?? earliest(backOn(sent, reads, away), due);
    revised = between(workday(addDays(feedback, revise), feedback), feedback, due);
  } else if (input.full?.fixed) {
    fullDraft = between(input.full.fixed, now, due);
    const back = backOn(fullDraft, reads, away);
    feedback = round > 0 && back < due ? back : null;
    revised = earliest(workday(addDays(feedback ?? fullDraft, revise), now), due);
    revised = latest(revised, feedback ?? fullDraft);
  }
  /** Every chapter is drafted by this day. */
  const limit = sent ? latest(revised, now) : fullDraft;

  const phases = phasesOf(starts, due, kind);
  const chapters: ChapterDays[] = [];
  let free = now;
  for (const phase of phases) {
    const after = PHASES.slice(PHASES.indexOf(phase.id) + 1);
    const later = input.chapters.filter((one) => after.includes(one.phase));
    let mine = input.chapters.filter((one) => one.phase === phase.id);
    if (mine.length === 0) continue;
    // It starts on its day, or earlier when its chapters would get less than half their share.
    const half =
      (daysBetween(now, limit) * weigh([...mine, ...later])) /
      weigh(input.chapters) /
      2;
    const from = latest(free, earliest(phase.starts, addDays(limit, -Math.ceil(half))));
    const rounds = phase.id !== "write" && chapterRounds && !sent;
    // The last chapter's feedback and revising end with the phase.
    const ends =
      phase.id === "write"
        ? limit
        : earliest(limit, addDays(phase.ends, rounds ? -(reads + revise) : 0));
    let start = from;
    while (mine.length > 0) {
      // Up to a day the student chose, then on from there.
      const chosen = mine.findIndex((one) => one.fixed);
      const part = chosen < 0 ? mine : mine.slice(0, chosen + 1);
      const rest = mine.slice(part.length);
      let until = chosen < 0 ? ends : between(mine[chosen].fixed!, start, limit);
      if (chosen < 0) {
        // A phase that is over, or almost: its chapters take their share of what is left.
        const fair = Math.floor(
          (daysBetween(start, limit) * weigh(part)) / weigh([...part, ...later]),
        );
        if (daysBetween(start, until) < Math.min(7 * part.length, fair))
          until = addDays(start, Math.max(0, fair));
        until = between(until, start, limit);
      }
      const first = start;
      const days = daysBetween(first, until);
      let used = 0;
      for (const one of part) {
        used += weight(one);
        const last = addDays(first, Math.round((days * used) / weigh(part)));
        let draft = one.fixed ? latest(until, start) : workday(last, start);
        draft = latest(draft, start);
        if (rounds && !one.fixed) draft = beforeAway(draft, start, reads, away);
        const back = rounds ? backOn(draft, reads, away) : null;
        const done = back && workday(addDays(back, revise), back);
        const fits = done !== null && done <= limit;
        chapters.push({
          id: one.id,
          starts: start,
          draft,
          feedback: fits ? back : null,
          revised: fits ? done : null,
        });
        start = draft;
      }
      mine = rest;
    }
    free = start;
  }
  return { chapters, full: { draft: fullDraft, feedback, revised }, gaveUp };
}

/**
 * The day to send a draft that would be with the supervisor when they leave: early enough to
 * have it back before, unless that takes more than half of the time to write it.
 */
function beforeAway(draft: Day, starts: Day, reads: number, away: Span[]): Day {
  const gone = away.find(
    (one) => one.starts <= addDays(draft, reads) && one.ends > draft,
  );
  if (!gone) return draft;
  const earlier = workday(addDays(gone.starts, -1 - reads), starts);
  const least = addDays(starts, Math.ceil(daysBetween(starts, draft) / 2));
  return earlier < draft && earlier >= least ? earlier : draft;
}

// ---------- A course with a thesis ----------

/** A course that is a thesis, with its plan. */
export type ThesisCourse = Course & { thesis: Thesis };

export const isThesis = (course: Course): course is ThesisCourse =>
  Boolean(course.thesis);

/** The deadline a thesis is handed in for; without the one it names, its last hand-in. */
export function handInOf(course: Course): Deadline | null {
  const named = course.deadlines.find((one) => one.id === course.thesis?.handIn);
  if (named) return named;
  const [last] = course.deadlines
    .filter((one) => one.kind === "hand-in")
    .sort((a, b) => b.due.localeCompare(a.due));
  return last ?? null;
}

/** Where a chapter is: worked out from its days and words. */
export type ChapterState =
  "to-write" | "writing" | "with-supervisor" | "revising" | "done";

export const stateOf = (chapter: Chapter): ChapterState =>
  chapter.done
    ? "done"
    : chapter.back
      ? "revising"
      : chapter.sent
        ? "with-supervisor"
        : chapter.written > 0
          ? "writing"
          : "to-write";

/** Whether a chapter still has to be drafted. */
export const isOpen = (chapter: Chapter) => !chapter.done && !chapter.sent;

/** Whether all of it is over: the thesis is handed in. */
export const isHandedIn = (course: Course) => handInOf(course)?.status === "handed-in";

/** What the rules make of a course's thesis today; null without a day to hand it in. */
export function daysFor(course: ThesisCourse, today: Day): ThesisDays | null {
  const { thesis } = course;
  const handIn = handInOf(course);
  if (!handIn) return null;
  return planThesis(
    {
      starts: earliest(thesis.starts, handIn.due),
      due: handIn.due,
      kind: thesis.kind,
      reads: thesis.reads,
      revise: thesis.revise,
      spare: thesis.spare,
      away: thesis.away,
      chapters: thesis.chapters.filter(isOpen).map((one) => ({
        id: one.id,
        words: one.words,
        written: one.written,
        phase: one.phase,
        fixed: one.fixed ? one.draft : null,
      })),
      full: {
        fixed: thesis.full.fixed ? thesis.full.draft : null,
        sent: thesis.full.sent,
        back: thesis.full.back,
      },
    },
    latest(today, thesis.starts),
  );
}

/** A day of the plan that moved, or came or went. */
export interface Moved {
  /** The chapter's id; null for the full draft. */
  chapter: string | null;
  what: "draft" | "feedback" | "revised";
  from: Day | null;
  to: Day | null;
}

/** The days that differ between two plans of a thesis, in the order they are written. */
export function movedDays(before: Thesis, after: Thesis): Moved[] {
  const moved: Moved[] = [];
  const compare = (chapter: string | null, from: Round | undefined, to: Round) => {
    for (const what of ["draft", "feedback", "revised"] as const)
      if ((from?.[what] ?? null) !== to[what])
        moved.push({ chapter, what, from: from?.[what] ?? null, to: to[what] });
  };
  for (const chapter of after.chapters)
    compare(
      chapter.id,
      before.chapters.find((one) => one.id === chapter.id),
      chapter,
    );
  compare(null, before.full, after.full);
  return moved;
}

/** A course with its thesis planned again from today, and what the plan had no time for. */
export function planAgain(
  course: ThesisCourse,
  today: Day,
): { course: ThesisCourse; gaveUp: GivenUp[] } {
  const days = daysFor(course, today);
  if (!days) return { course, gaveUp: [] };
  const { thesis } = course;
  const planned = new Map(days.chapters.map((one) => [one.id, one]));
  return {
    course: {
      ...course,
      thesis: {
        ...thesis,
        chapters: thesis.chapters.map((chapter) => {
          const mine = planned.get(chapter.id);
          if (!mine) return chapter;
          // One that was started keeps the day it was.
          const started =
            chapter.written > 0 && chapter.starts && chapter.starts < mine.starts;
          return {
            ...chapter,
            ...mine,
            starts: started ? chapter.starts : mine.starts,
          };
        }),
        full: { ...thesis.full, ...days.full },
      },
    },
    gaveUp: days.gaveUp,
  };
}

/** Something sent to the supervisor on a day: its feedback and revising follow from there. */
export function sendRound<T extends Round>(round: T, thesis: Thesis, day: Day): T {
  const feedback = backOn(day, thesis.reads, thesis.away);
  return {
    ...round,
    sent: day,
    back: null,
    feedback,
    revised: workday(addDays(feedback, thesis.revise ?? REVISE), feedback),
  };
}

/** Feedback that came back on a day. */
export const receiveRound = <T extends Round>(
  round: T,
  thesis: Thesis,
  day: Day,
): T => ({
  ...round,
  back: day,
  revised: workday(addDays(day, thesis.revise ?? REVISE), day),
});

/** What is late in a thesis. */
export interface Late {
  /** The chapter's id; null for the full draft. */
  chapter: string | null;
  what: "draft" | "revised";
  day: Day;
}

/** What should have been drafted or revised before today and wasn't, the first first. */
export function lateIn(course: Course, today: Day): Late[] {
  const { thesis } = course;
  if (!thesis || isHandedIn(course)) return [];
  const late: Late[] = [];
  const add = (chapter: string | null, round: Round) => {
    if (!round.sent && round.draft && round.draft < today)
      late.push({ chapter, what: "draft", day: round.draft });
    else if (round.back && round.revised && round.revised < today)
      late.push({ chapter, what: "revised", day: round.revised });
  };
  for (const chapter of thesis.chapters)
    // One without a round of its own goes in with the full draft once it is written.
    if (!chapter.done && !(chapter.feedback === null && isWritten(chapter)))
      add(chapter.id, chapter);
  if (thesis.chapters.length > 0) add(null, thesis.full);
  return late.sort((a, b) => a.day.localeCompare(b.day));
}

/** Whether a chapter has the words it should have. */
export const isWritten = (chapter: Chapter) =>
  chapter.words > 0 && chapter.written >= chapter.words;

/** The words of a thesis, written and in all. */
export function wordsOf(thesis: Thesis): { written: number; words: number } {
  return thesis.chapters.reduce(
    (sum, one) => ({
      written: sum.written + one.written,
      words: sum.words + one.words,
    }),
    { written: 0, words: 0 },
  );
}

/** The chapter to draft next, or a written one to send; null when nothing is left. */
export const nextDraft = (thesis: Thesis): Chapter | null =>
  thesis.chapters
    .filter((one) => isOpen(one) && one.draft && !isWritten(one))
    .sort((a, b) => a.draft!.localeCompare(b.draft!))[0] ??
  thesis.chapters.find((one) => isOpen(one) && one.draft && one.feedback) ??
  null;

/** About how many minutes some words take to write. */
export const minutesFor = (words: number, thesis: Pick<Thesis, "wordsAnHour">) =>
  Math.max(
    5,
    Math.round(((words / (thesis.wordsAnHour ?? WORDS_AN_HOUR)) * 60) / 5) * 5,
  );

/** The words someone writes in some minutes, in tens. */
export const wordsIn = (minutes: number, thesis: Pick<Thesis, "wordsAnHour">) =>
  Math.round(((minutes / 60) * (thesis.wordsAnHour ?? WORDS_AN_HOUR)) / 10) * 10;

/**
 * The part of something that belongs to the days from `from` to `until`, when all of it is
 * spread evenly over the days up to `last`.
 */
export function shareOf(all: number, last: Day, from: Day, until: Day): number {
  const days = Math.max(1, daysBetween(from, last) + 1);
  return (all * Math.min(days, daysBetween(from, until) + 1)) / days;
}

/** The words of a chapter for the days from `from` to `sunday`, in tens; 0 for none. */
export function wordsFor(chapter: Chapter, from: Day, sunday: Day): number {
  const left = chapter.words - chapter.written;
  if (!isOpen(chapter) || left <= 0 || !chapter.draft) return 0;
  const starts = latest(chapter.starts ?? from, from);
  if (starts > sunday) return 0;
  return Math.ceil(shareOf(left, chapter.draft, starts, sunday) / 10) * 10;
}

/** About how long revising takes with the feedback, in minutes. */
export const revisingFor = (words: number, thesis: Pick<Thesis, "wordsAnHour">) =>
  Math.max(30, minutesFor(words / REVISING, thesis));

/** The most words a week of the plan asks for, from today on. */
export function busiestWeek(
  thesis: Thesis,
  today: Day,
): { monday: Day; words: number } {
  const weeks = new Map<Day, number>();
  for (const chapter of thesis.chapters) {
    const left = chapter.words - chapter.written;
    if (!isOpen(chapter) || left <= 0 || !chapter.draft) continue;
    const starts = latest(chapter.starts ?? today, today);
    const days = Math.max(1, daysBetween(starts, chapter.draft));
    for (let n = 0; n < days; n++) {
      const monday = mondayOf(addDays(starts, n));
      weeks.set(monday, (weeks.get(monday) ?? 0) + left / days);
    }
  }
  let best = { monday: mondayOf(today), words: 0 };
  for (const [monday, words] of weeks) if (words > best.words) best = { monday, words };
  return { ...best, words: Math.round(best.words / 100) * 100 };
}

/** What the student fills in to plan a thesis, or to change its plan. */
export interface ThesisDraft {
  starts: Day;
  /** The day it is handed in. */
  due: Day;
  /** What the deadline of a thesis without one is called. */
  handIn: string;
  supervisor: string;
  reads: number;
  kind: ThesisKind;
  wordsAnHour: number | null;
  revise: number | null;
  spare: number | null;
  away: Span[];
  /** In the order they are written; the id of one that is there already. */
  chapters: Array<{ id?: string; title: string; words: number; phase: PhaseId }>;
  /** Milestones to add, as deadlines of the course. */
  milestones?: Array<Pick<Deadline, "title" | "kind" | "due">>;
}

const newDeadline = ({
  title,
  kind,
  due,
}: Pick<Deadline, "title" | "kind" | "due">): Deadline => ({
  id: title,
  title,
  kind,
  due,
  time: null,
  weight: "",
  status: "not-started",
  length: "",
  handIn: "",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
});

/** A course with its thesis as filled in, planned from today. What was written or sent stays. */
export function setUpThesis(
  course: Course,
  draft: ThesisDraft,
  today: Day,
): { course: ThesisCourse; gaveUp: GivenUp[] } {
  const had = course.thesis ?? newThesis(draft.starts, "");
  const old = handInOf(course);
  const handIn =
    old ?? newDeadline({ title: draft.handIn, kind: "hand-in", due: draft.due });
  const all = [
    ...(old ? course.deadlines : [...course.deadlines, handIn]),
    ...(draft.milestones ?? []).map(newDeadline),
  ];
  // The hand-in's id is the one the file gives it, also beside another of its name.
  const ids = withIds(all.map(({ title }) => ({ title }))).map(({ id }) => id);
  const deadlines = all.map((one, n) => ({
    ...one,
    id: ids[n],
    due: one === handIn ? draft.due : one.due,
  }));
  const chapters = PHASES.flatMap((phase) =>
    draft.chapters.filter((one) => one.phase === phase),
  ).map(({ id, title, words, phase }) => ({
    ...(had.chapters.find((one) => one.id === id) ?? newChapter(title, words, phase)),
    title,
    words,
    phase,
  }));
  return planAgain(
    {
      ...course,
      deadlines,
      thesis: {
        ...had,
        starts: draft.starts,
        handIn: ids[all.indexOf(handIn)],
        supervisor: draft.supervisor,
        reads: draft.reads,
        kind: draft.kind,
        wordsAnHour: draft.wordsAnHour,
        revise: draft.revise,
        spare: draft.spare,
        away: draft.away,
        chapters: withChapterIds(chapters),
      },
    },
    today,
  );
}
