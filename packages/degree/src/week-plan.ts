import { weakSpots } from "./audit";
import type { Hours, Wish } from "./study-hours";
import { isSlipped, itemsOf, type DatedItem } from "./tracker";
import {
  addDays,
  dateOf,
  FULL_DRAFT,
  holderOf,
  holdersOf,
  ITEM_KINDS,
  mondayOf,
  type Course,
  type Day,
  type Deadline,
  type ItemKind,
  type Sitting,
  type SittingKind,
  type Step,
  type StepHolder,
  type Topic,
  type TrackerItem,
} from "./year";
import type { Chapter, Meeting } from "./thesis";
import {
  handInOf,
  isHandedIn,
  isOpen,
  isWritten,
  minutesFor,
  revisingFor,
  shareOf,
  wordsFor,
  wordsIn,
  wordsOf,
} from "./thesis-plan";

/**
 * Plan my week: which work a week has, and on which days to do it. Fixed rules, no AI: a day
 * never gets more than its study hours, and work never lands after its deadline.
 */

/** The longest and shortest a sitting is, in minutes. A thing shorter than that is one sitting. */
export const LONGEST_SITTING = 90;
export const SHORTEST_SITTING = 20;
/** How long work takes when nothing says so, in minutes. */
export const GUESS = { page: 3, question: 15, thing: 60, review: 30, meeting: 30 };
/** What slipped is planned again for this many days; older things stay in the tracker. */
const SLIPPED_DAYS = 14;
/** A deadline's next step is planned already when it is due this soon after the week. */
const SOON_DAYS = 3;
/** Weak spots get time in this many days before their exam. */
const EXAM_DAYS = 14;
/** The most weak spots a week gets time for: the weakest first, one a day. */
const MOST_REVIEWS = 5;
/** Planning a week clears sittings of more than this many weeks ago. */
const KEPT_WEEKS = 4;

/** Something to do this week, with how much of it is left. */
export interface Work {
  /** The same for each sitting of it; see `keyOf`. */
  key: string;
  course: Course;
  kind: SittingKind;
  /** The id of the item, topic, chapter or meeting, or the step's text. */
  of: string;
  /** For a step: the id of the deadline, chapter or meeting that has it. Empty for the rest. */
  deadline: string;
  /** Its name; a meeting has none of its own. */
  title: string;
  /** The deadline or exam it is for; null for none. */
  towards: Deadline | null;
  /** The chapter to write or revise, or whose step it is. */
  chapter?: Chapter;
  /** The meeting to prepare, or where the step was agreed. */
  meeting?: Meeting;
  /** For writing: about how many words. */
  words?: number;
  /** What is left, in minutes. */
  minutes: number;
  /** Whether Waypoint guessed how long it takes. */
  guess: boolean;
  /** The day it is meant for: later only when nothing else fits. Null for no such day. */
  wanted: Day | null;
  /** The last day it can still be done. */
  last: Day;
}

/** Part of a thing, on a day. */
export interface Placed {
  work: Work;
  day: Day;
  minutes: number;
}

export interface WeekPlan {
  placed: Placed[];
  /** What the week has no room for. */
  left: Array<{ work: Work; minutes: number }>;
}

/** A sitting with what it works on. */
export interface Planned {
  key: string;
  course: Course;
  sitting: Sitting;
  title: string;
  /** Ticked, or what it works on is done. */
  done: boolean;
  /** Whether Waypoint guessed how long it takes. */
  guess: boolean;
  /** Which of the week's sittings for this thing it is, from 1, and how many there are. */
  part: number;
  parts: number;
  item?: TrackerItem;
  deadline?: Deadline;
  step?: Step;
  topic?: Topic;
  chapter?: Chapter;
  meeting?: Meeting;
  /** For writing: about how many words. */
  words?: number;
}

type Thing = Pick<Sitting, "kind" | "of" | "deadline">;

/** An item keeps its sittings when it changes from, say, a reading to an exercise. */
const isItem = (kind: SittingKind): kind is ItemKind =>
  (ITEM_KINDS as SittingKind[]).includes(kind);

/** What a sitting works on, the same for each sitting of it. */
export const keyOf = (course: Pick<Course, "path">, { kind, of, deadline }: Thing) =>
  [
    course.path,
    ...(kind === "step"
      ? ["step", deadline, of]
      : [isItem(kind) ? "item" : kind === "review" ? "topic" : kind, of]),
  ].join("\n");

/** Whether someone can say how long this kind of work takes: the study plan keeps it. */
export const hasTime = (kind: SittingKind) => isItem(kind) || kind === "step";

/** What a step is part of, as `Work` and `Planned` hold it. */
const partOf = (holder: StepHolder) =>
  holder.kind === "chapter"
    ? { chapter: holder.chapter }
    : holder.kind === "meeting"
      ? { meeting: holder.meeting }
      : {};

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const between = (day: Day, min: Day, max: Day) =>
  day < min ? min : day > max ? max : day;
const five = (minutes: number) => Math.max(5, Math.round(minutes / 5) * 5);
const weekdayOf = (day: Day) => (dateOf(day).getDay() + 6) % 7;

/** How long an item takes in all, when it doesn't say: by its pages or questions, or an hour. */
function guessItem(item: TrackerItem): number {
  const units = item.progress?.total ?? 0;
  if (units > 0 && item.kind === "reading") return units * GUESS.page;
  if (units > 0 && item.kind === "exercise") return units * GUESS.question;
  return GUESS.thing;
}

/** Everything the courses have planned, with what each sitting works on. */
export function plannedOf(courses: Course[]): Planned[] {
  const all: Planned[] = [];
  for (const course of courses)
    for (const sitting of course.sittings ?? []) {
      const base = {
        key: keyOf(course, sitting),
        course,
        sitting,
        part: 1,
        parts: 1,
      };
      const { thesis } = course;
      if (sitting.kind === "step") {
        const holder = holderOf(course, sitting.deadline, sitting.of);
        const step = holder?.steps.find((one) => one.text.trim() === sitting.of);
        const deadline = holder?.kind === "deadline" ? holder.deadline : undefined;
        if (holder && step)
          all.push({
            ...base,
            title: step.text,
            done: sitting.done || step.done || deadline?.status === "handed-in",
            guess: !step.takes,
            ...(deadline ? { deadline } : partOf(holder)),
            step,
          });
      } else if (sitting.kind === "write" || sitting.kind === "revise") {
        const chapter = thesis?.chapters.find((one) => one.id === sitting.of);
        const writing = sitting.kind === "write";
        if (thesis && chapter)
          all.push({
            ...base,
            title: chapter.title,
            done:
              sitting.done ||
              chapter.done !== null ||
              (writing && (!isOpen(chapter) || isWritten(chapter))),
            guess: true,
            chapter,
            ...(writing ? { words: wordsIn(sitting.minutes, thesis) } : {}),
          });
        else if (thesis && !writing && sitting.of === FULL_DRAFT)
          all.push({
            ...base,
            title: course.title,
            done: sitting.done || isHandedIn(course),
            guess: true,
          });
      } else if (sitting.kind === "meeting") {
        const meeting = thesis?.meetings.find((one) => one.id === sitting.of);
        if (thesis && meeting)
          all.push({
            ...base,
            title: meeting.with || thesis.supervisor,
            done: sitting.done,
            guess: true,
            meeting,
          });
      } else if (sitting.kind === "review") {
        const topic = course.topics.find((one) => one.id === sitting.of);
        if (topic)
          all.push({
            ...base,
            title: topic.title,
            done: sitting.done,
            guess: true,
            topic,
          });
      } else {
        const item = course.items.find((one) => one.id === sitting.of);
        if (item)
          all.push({
            ...base,
            title: item.title,
            done: sitting.done || item.done !== null,
            guess: item.takes === null,
            item,
          });
      }
    }
  return all.sort((a, b) => a.sitting.day.localeCompare(b.sitting.day));
}

/** What is planned in the week that starts on `monday`, by day, with which part each is. */
export function plannedIn(courses: Course[], monday: Day): Planned[] {
  const sunday = addDays(monday, 6);
  const week = plannedOf(courses).filter(
    ({ sitting }) => sitting.day >= monday && sitting.day <= sunday,
  );
  const counts = new Map<string, number>();
  for (const { key } of week) counts.set(key, (counts.get(key) ?? 0) + 1);
  const seen = new Map<string, number>();
  return week.map((one) => {
    const part = (seen.get(one.key) ?? 0) + 1;
    seen.set(one.key, part);
    return { ...one, part, parts: counts.get(one.key) ?? 1 };
  });
}

/** What was planned before today in its week and isn't done. */
export const missedIn = (week: Planned[], today: Day) =>
  week.filter((one) => !one.done && one.sitting.day < today);

/** The first day of a week that can still be planned: today, or the Monday of a later week. */
export const planFrom = (monday: Day, today: Day): Day =>
  monday > today ? monday : today;

/**
 * What there is to do in the week that starts on `monday`: its readings and exercises, what
 * slipped, recordings to watch, the steps of plans, the weak spots before an exam, and a
 * thesis's chapters and meetings. What is
 * already ticked off, or planned in another week, is taken off. `minutes` counts what is planned
 * in the week itself as still to do.
 */
export function workOf(
  courses: Course[],
  monday: Day,
  today: Day,
  { reviews = true, since = "" }: { reviews?: boolean; since?: Day } = {},
): Work[] {
  const from = planFrom(monday, today);
  const sunday = addDays(monday, 6);
  if (from > sunday) return [];
  const done = new Map<string, number>();
  const elsewhere = new Map<string, number>();
  const reviewed = new Set<string>();
  for (const { key, sitting } of plannedOf(courses)) {
    const inside = sitting.day >= monday && sitting.day <= sunday;
    if (sitting.done) {
      done.set(key, (done.get(key) ?? 0) + sitting.minutes);
      if (inside) reviewed.add(key);
    } else if (!inside && sitting.day >= today)
      elsewhere.set(key, (elsewhere.get(key) ?? 0) + sitting.minutes);
  }
  const work: Work[] = [];
  const add = (
    entry: Omit<Work, "key" | "minutes" | "last">,
    total: number,
    share: number,
    last: Day,
  ) => {
    const key = keyOf(entry.course, entry);
    const ticked = done.get(key) ?? 0;
    const open = Math.min(total * share, total - ticked);
    const left =
      Math.max(open, ticked > 0 ? SHORTEST_SITTING : 5) - (elsewhere.get(key) ?? 0);
    if (left < 5) return;
    work.push({
      ...entry,
      key,
      minutes: five(left),
      last: last < from || last > sunday ? sunday : last,
    });
  };
  /** The last day to work on a deadline: its own day when it has a time to work towards. */
  const lastFor = (deadline: Deadline) =>
    deadline.due === from
      ? from
      : deadline.time && deadline.kind === "hand-in"
        ? deadline.due
        : addDays(deadline.due, -1);

  for (const { course, item } of itemsOf(courses)) {
    if (item.done !== null || item.on > sunday || item.on < since) continue;
    if (item.kind === "lecture" && !isSlipped(item, today)) continue;
    const slipped = item.on < today;
    if (slipped && item.on < addDays(today, -SLIPPED_DAYS)) continue;
    // Planning a later week leaves this week's work to this week.
    if (!slipped && item.on < monday) continue;
    const towards =
      course.deadlines.find(
        (one) => one.title === item.for && one.status !== "handed-in",
      ) ?? null;
    const share = item.progress ? 1 - item.progress.done / item.progress.total : 1;
    add(
      {
        course,
        kind: item.kind,
        of: item.id,
        deadline: "",
        title: item.title,
        towards,
        guess: item.takes === null,
        wanted: slipped ? null : item.on,
      },
      item.takes ?? guessItem(item),
      share,
      // A teacher's quiz is due on its day.
      item.quiz && !slipped ? item.on : towards ? lastFor(towards) : sunday,
    );
  }

  for (const course of courses)
    for (const holder of holdersOf(course)) {
      const deadline = holder.kind === "deadline" ? holder.deadline : null;
      if (deadline && (deadline.status === "handed-in" || deadline.due < from))
        continue;
      if (!deadline && isHandedIn(course)) continue;
      if (holder.kind === "chapter" && holder.chapter.done) continue;
      let next = true;
      for (const step of holder.steps) {
        if (step.done || step.by === null) continue;
        if (step.by >= today && step.by < monday) continue;
        const due = step.by <= sunday;
        const soon = next && step.by <= addDays(sunday, SOON_DAYS);
        next = false;
        if (!due && !soon) continue;
        // The tracker already has this step as an item.
        const text = plain(step.text);
        if (
          deadline &&
          course.items.some(
            (item) => item.for === deadline.title && plain(item.title).includes(text),
          )
        )
          continue;
        add(
          {
            course,
            kind: "step",
            of: step.text.trim(),
            deadline: holder.id,
            title: step.text,
            towards: deadline ?? handInOf(course),
            guess: !step.takes,
            wanted: step.by < from ? null : due ? step.by : sunday,
            ...partOf(holder),
          },
          step.takes ?? GUESS.thing,
          1,
          deadline ? lastFor(deadline) : sunday,
        );
      }
    }

  /** This week's part of a thesis: what it has to have by Sunday to be on time. */
  for (const course of courses) {
    const { thesis } = course;
    if (!thesis || isHandedIn(course)) continue;
    const towards = handInOf(course);
    if (towards && towards.due < from) continue;
    // Words written count as written, so only what is ticked off from today on is taken off.
    const ticked = (thing: Thing) =>
      (course.sittings ?? [])
        .filter(
          (one) =>
            one.done &&
            one.day >= from &&
            one.day <= sunday &&
            keyOf(course, one) === keyOf(course, thing),
        )
        .reduce((sum, one) => sum + one.minutes, 0);
    const put = (
      entry: Pick<Work, "kind" | "of" | "title"> & Partial<Work>,
      minutes: number,
      last: Day,
    ) => {
      const thing = {
        course,
        deadline: "",
        towards,
        guess: true,
        wanted: null,
        ...entry,
      };
      const left = minutes - ticked(thing);
      if (left < (ticked(thing) > 0 ? SHORTEST_SITTING : 5)) return;
      work.push({
        ...thing,
        ...(thing.words && left < minutes ? { words: wordsIn(left, thesis) } : {}),
        key: keyOf(course, thing),
        minutes: five(left),
        last: between(last, from, sunday),
      });
    };
    /** The minutes of revising that fall in this week. */
    const revising = (words: number, last: Day) =>
      Math.max(
        SHORTEST_SITTING,
        shareOf(revisingFor(words, thesis), last, from, sunday),
      );
    for (const chapter of thesis.chapters) {
      const words = wordsFor(chapter, from, sunday);
      const about = { of: chapter.id, title: chapter.title, chapter };
      if (words > 0)
        put(
          { ...about, kind: "write", words },
          minutesFor(words, thesis),
          chapter.draft!,
        );
      if (chapter.back && !chapter.done) {
        const last = chapter.revised ?? sunday;
        put({ ...about, kind: "revise" }, revising(chapter.words, last), last);
      }
    }
    if (thesis.full.back) {
      const last = thesis.full.revised ?? towards?.due ?? sunday;
      put(
        { kind: "revise", of: FULL_DRAFT, title: course.title },
        revising(wordsOf(thesis).words, last),
        last,
      );
    }
    for (const meeting of thesis.meetings) {
      // Prepared before its day, or on the day itself when that is the first one left.
      if (meeting.day < from || meeting.day > sunday) continue;
      const thing = { kind: "meeting" as const, of: meeting.id, deadline: "" };
      if (
        (course.sittings ?? []).some(
          (one) => one.done && keyOf(course, one) === keyOf(course, thing),
        )
      )
        continue;
      put(
        { ...thing, title: meeting.with || thesis.supervisor, meeting },
        GUESS.meeting,
        addDays(meeting.day, -1),
      );
    }
  }

  if (reviews) {
    const days = Math.min(MOST_REVIEWS, 7 - weekdayOf(from));
    const spots = weakSpots(courses, from, EXAM_DAYS).filter(
      ({ course, topic, exam }) =>
        exam.due > from &&
        !reviewed.has(keyOf(course, { kind: "review", of: topic.id, deadline: "" })),
    );
    for (const { course, topic, exam } of spots.slice(0, days))
      add(
        {
          course,
          kind: "review",
          of: topic.id,
          deadline: "",
          title: topic.title,
          towards: exam,
          guess: true,
          wanted: null,
        },
        GUESS.review,
        1,
        addDays(exam.due, -1),
      );
  }
  return work;
}

const KIND_WORDS: Record<SittingKind, string[]> = {
  reading: ["reading", "readings"],
  exercise: ["exercise", "exercises"],
  lecture: ["lecture", "lectures", "recording", "recordings"],
  step: ["step", "steps", "plan step", "plan steps"],
  review: ["review", "reviews"],
  write: ["write", "writing"],
  revise: ["revise", "revising"],
  meeting: ["meeting", "meetings"],
};

/** The kind of work a wish names, such as "reading"; null when it names one thing or course. */
export function kindAsked(what: string): SittingKind | null {
  const asked = plain(what);
  return (
    (Object.keys(KIND_WORDS) as SittingKind[]).find((kind) =>
      KIND_WORDS[kind].includes(asked),
    ) ?? null
  );
}

/** Whether a wish is about this work: its kind, its name, its deadline's or its course's. */
export function isAbout(work: Work, what: string): boolean {
  const asked = plain(what);
  return (
    kindAsked(what) === work.kind ||
    [
      work.title,
      work.course.title,
      work.towards?.title ?? "",
      work.chapter?.title ?? "",
    ].some((name) => name !== "" && plain(name) === asked)
  );
}

export interface PlanOptions {
  /** Minutes for each day of the week, Monday first. */
  hours: Hours;
  monday: Day;
  today: Day;
  wishes?: Wish[];
  /** What the week has planned now: it stays on its day where that still fits. */
  now?: Planned[];
  /** Things asked for on a day, by their key: they go first, where the day has room. */
  pins?: Array<{ key: string; day: Day }>;
}

/**
 * Spreads the work over the days that are left of the week. What was already planned keeps its
 * day where it still fits; the rest goes to the emptiest day before it is wanted, else before it
 * has to be done. When that leaves something out, it also tries starting over, and with the work a
 * deadline needs first, and uses that if more of it fits.
 */
export function planWeek(work: Work[], options: PlanOptions): WeekPlan {
  const minutes = (left: WeekPlan["left"]) =>
    left.reduce((sum, one) => sum + one.minutes, 0);
  /** Less is better: first what a deadline needs, then everything. */
  const cost = ({ left }: WeekPlan) => [
    minutes(left.filter(({ work }) => work.towards && work.kind !== "review")),
    minutes(left),
  ];
  let best = place(work, options, true, false);
  for (const early of [false, true]) {
    if (best.left.length === 0) return best;
    const other = place(work, options, false, early);
    const [mine, theirs] = [cost(best), cost(other)];
    if (theirs[0] < mine[0] || (theirs[0] === mine[0] && theirs[1] < mine[1]))
      best = other;
  }
  return best;
}

const RANK: Record<SittingKind, number> = {
  meeting: 0,
  step: 1,
  revise: 2,
  write: 3,
  exercise: 4,
  reading: 5,
  lecture: 6,
  review: 7,
};

function place(
  work: Work[],
  { hours, monday, today, wishes = [], now = [], pins = [] }: PlanOptions,
  keep: boolean,
  early: boolean,
): WeekPlan {
  const from = planFrom(monday, today);
  const days = Array.from({ length: 7 }, (_, n) => addDays(monday, n)).filter(
    (day) => day >= from,
  );
  const cap = new Map(days.map((day) => [day, hours[weekdayOf(day)] ?? 0]));
  const used = new Map(days.map((day) => [day, 0]));
  // What was done today counts as studied.
  for (const { sitting } of now)
    if (sitting.done && used.has(sitting.day))
      used.set(sitting.day, used.get(sitting.day)! + sitting.minutes);
  const reviews = new Set<Day>();
  const free = (day: Day) => cap.get(day)! - used.get(day)!;
  const load = (day: Day) => used.get(day)! / (cap.get(day)! || 1);
  const avoided = (one: Work, day: Day) =>
    wishes.some(
      (wish) =>
        wish.kind === "avoid" &&
        wish.weekday === weekdayOf(day) &&
        isAbout(one, wish.what),
    );
  const isFirst = (one: Work) =>
    wishes.some((wish) => wish.kind === "first" && isAbout(one, wish.what));

  const order = [...work].sort(
    (a, b) =>
      Number(isFirst(b)) - Number(isFirst(a)) ||
      Number(a.kind === "review") - Number(b.kind === "review") ||
      // Too little room: what a deadline this week needs goes first.
      (early ? a.last.localeCompare(b.last) : 0) ||
      (a.wanted ?? a.last).localeCompare(b.wanted ?? b.last) ||
      a.last.localeCompare(b.last) ||
      (early ? Number(!a.towards) - Number(!b.towards) : 0) ||
      RANK[a.kind] - RANK[b.kind] ||
      b.minutes - a.minutes,
  );
  const mine = new Map<Work, Placed[]>(order.map((one) => [one, []]));
  const rest = new Map(order.map((one) => [one, one.minutes]));
  const put = (one: Work, day: Day, minutes: number) => {
    used.set(day, used.get(day)! + minutes);
    if (one.kind === "review") reviews.add(day);
    mine.get(one)!.push({ work: one, day, minutes });
    rest.set(one, rest.get(one)! - minutes);
  };
  const open = (one: Work, day: Day, upTo: Day) =>
    day <= upTo &&
    !avoided(one, day) &&
    !mine.get(one)!.some((sitting) => sitting.day === day) &&
    (one.kind !== "review" || !reviews.has(day));

  for (const { key, day } of pins) {
    const one = order.find((other) => other.key === key);
    const minutes = one ? Math.min(rest.get(one)!, LONGEST_SITTING) : 0;
    if (one && minutes > 0 && used.has(day) && open(one, day, one.last))
      if (free(day) >= minutes) put(one, day, minutes);
  }

  if (keep)
    for (const one of order) {
      for (const { key, sitting } of now) {
        if (key !== one.key || sitting.done || !used.has(sitting.day)) continue;
        const minutes = Math.min(
          sitting.minutes,
          rest.get(one)!,
          LONGEST_SITTING + SHORTEST_SITTING,
        );
        if (
          minutes > 0 &&
          open(one, sitting.day, one.last) &&
          free(sitting.day) >= minutes
        )
          put(one, sitting.day, minutes);
      }
      // A little more than was planned goes with what is already there.
      const extra = rest.get(one)!;
      const roomy = mine.get(one)!.find((sitting) => free(sitting.day) >= extra);
      if (extra > 0 && extra < SHORTEST_SITTING && roomy) {
        roomy.minutes += extra;
        used.set(roomy.day, used.get(roomy.day)! + extra);
        rest.set(one, 0);
      }
    }

  for (const one of order)
    for (const upTo of [one.wanted ?? one.last, one.last])
      while (rest.get(one)! > 0) {
        const whole = Math.min(rest.get(one)!, LONGEST_SITTING);
        const fits = days.filter((day) => open(one, day, upTo) && free(day) >= whole);
        if (!early && !isFirst(one))
          fits.sort((a, b) => load(a) - load(b) || a.localeCompare(b));
        if (fits.length > 0) {
          put(one, fits[0], whole);
          continue;
        }
        // No day holds it whole: in parts, the roomiest day first.
        if (rest.get(one)! < SHORTEST_SITTING * 2) break;
        const [roomiest] = days
          .filter((day) => open(one, day, upTo) && free(day) >= SHORTEST_SITTING)
          .sort((a, b) => free(b) - free(a) || a.localeCompare(b));
        if (!roomiest) break;
        const after = rest.get(one)! - Math.min(free(roomiest), whole);
        const part =
          after > 0 && after < SHORTEST_SITTING
            ? rest.get(one)! - SHORTEST_SITTING
            : Math.min(free(roomiest), whole);
        put(one, roomiest, part);
      }

  return {
    placed: order
      .flatMap((one) => mine.get(one)!)
      .sort((a, b) => a.day.localeCompare(b.day)),
    left: order.flatMap((one) =>
      rest.get(one)! > 0 ? [{ work: one, minutes: rest.get(one)! }] : [],
    ),
  };
}

/** The work of a week that isn't planned in it, or not all of it. */
export function unplanned(
  work: Work[],
  week: Planned[],
  today: Day,
): Array<{ work: Work; minutes: number }> {
  const planned = new Map<string, number>();
  for (const { key, sitting, done } of week)
    if (!done && sitting.day >= today)
      planned.set(key, (planned.get(key) ?? 0) + sitting.minutes);
  return work.flatMap((one) => {
    const has = planned.get(one.key) ?? 0;
    const minutes = one.minutes - has;
    return has === 0 || minutes >= SHORTEST_SITTING ? [{ work: one, minutes }] : [];
  });
}

/** Work placed on a day, as a sitting. */
export const sittingFor = (work: Work, day: Day, minutes: number): Sitting => ({
  day,
  minutes,
  kind: work.kind,
  of: work.of,
  deadline: work.deadline,
  done: false,
});

/**
 * The courses a plan changes: the week's sittings that aren't done make way for the plan's, and
 * those of more than a month ago go. What is done stays as it was.
 */
export function withPlan(
  courses: Course[],
  monday: Day,
  today: Day,
  plan: WeekPlan,
): Course[] {
  const sunday = addDays(monday, 6);
  const since = addDays(mondayOf(today), -7 * KEPT_WEEKS);
  const done = new Set(
    plannedOf(courses).flatMap((one) =>
      one.done && one.sitting.day <= today ? [one.sitting] : [],
    ),
  );
  return courses.flatMap((course) => {
    const had = course.sittings ?? [];
    const kept = had.filter(
      (sitting) =>
        sitting.day >= since &&
        (sitting.day < monday ||
          sitting.day > sunday ||
          sitting.done ||
          done.has(sitting)),
    );
    const added = plan.placed.flatMap((one) =>
      one.work.course.path === course.path
        ? [sittingFor(one.work, one.day, one.minutes)]
        : [],
    );
    return had.length === kept.length && added.length === 0
      ? []
      : [{ ...course, sittings: [...kept, ...added] }];
  });
}

export const sameSitting = (a: Sitting, b: Sitting) =>
  a.day === b.day &&
  a.minutes === b.minutes &&
  a.kind === b.kind &&
  a.of === b.of &&
  a.deadline === b.deadline &&
  a.done === b.done;

const sameThing = (a: Thing, b: Thing) =>
  keyOf({ path: "" }, a) === keyOf({ path: "" }, b);

/** A course with one more sitting; one for the same thing on that day grows instead. */
export function placeSitting(course: Course, sitting: Sitting): Course {
  const sittings = course.sittings ?? [];
  const there = sittings.find(
    (one) => !one.done && one.day === sitting.day && sameThing(one, sitting),
  );
  return {
    ...course,
    sittings:
      there && !sitting.done
        ? sittings.map((one) =>
            one === there ? { ...one, minutes: one.minutes + sitting.minutes } : one,
          )
        : [...sittings, sitting],
  };
}

/** A course with one sitting changed, or taken out with null. */
export function changeSitting(
  course: Course,
  sitting: Sitting,
  next: Sitting | null,
): Course {
  const sittings = course.sittings ?? [];
  const at = sittings.findIndex((one) => sameSitting(one, sitting));
  if (at < 0) return course;
  if (next && next.day !== sitting.day)
    return placeSitting(
      { ...course, sittings: sittings.filter((_, n) => n !== at) },
      next,
    );
  return {
    ...course,
    sittings: sittings.flatMap((one, n) => (n !== at ? [one] : next ? [next] : [])),
  };
}

/**
 * How long a thing takes in all, when `minutes` are left of it: what was done of it, by its
 * pages or by the sittings ticked off, comes on top.
 */
export function takesFor(course: Course, thing: Thing, minutes: number): number {
  const ticked = (course.sittings ?? [])
    .filter((one) => one.done && sameThing(one, thing))
    .reduce((sum, one) => sum + one.minutes, 0);
  const progress =
    isItem(thing.kind) && course.items.find((one) => one.id === thing.of)?.progress;
  const share = progress ? 1 - progress.done / progress.total : 1;
  return five(Math.max(share > 0 ? minutes / share : minutes, minutes + ticked));
}

/** The time a course gives for a thing; null when it gives none. */
export function takesOf(course: Course, thing: Thing): number | null {
  if (isItem(thing.kind))
    return course.items.find((one) => one.id === thing.of)?.takes ?? null;
  if (thing.kind !== "step") return null;
  return (
    holderOf(course, thing.deadline, thing.of)?.steps.find(
      (one) => one.text.trim() === thing.of,
    )?.takes ?? null
  );
}

/** A course that says how long a thing takes in all; null takes that out. */
export function withTakes(course: Course, thing: Thing, takes: number | null): Course {
  if (isItem(thing.kind))
    return {
      ...course,
      items: course.items.map((one) => (one.id === thing.of ? { ...one, takes } : one)),
    };
  return thing.kind === "step"
    ? withStep(course, thing, (step) => ({ ...step, takes }))
    : course;
}

/** A course with one step changed: of a deadline, or of a thesis's chapter or meeting. */
export function withStep(
  course: Course,
  { deadline, of }: Pick<Thing, "deadline" | "of">,
  change: (step: Step) => Step,
): Course {
  const holder = holderOf(course, deadline, of);
  const { thesis } = course;
  const steps = holder?.steps.map((step) =>
    step.text.trim() === of ? change(step) : step,
  );
  if (!holder || !steps) return course;
  const put = <T extends { id: string }>(all: T[], next: Partial<T>) =>
    all.map((one) => (one.id === holder.id ? { ...one, ...next } : one));
  if (holder.kind === "deadline")
    return { ...course, deadlines: put(course.deadlines, { steps }) };
  return thesis
    ? {
        ...course,
        thesis:
          holder.kind === "chapter"
            ? { ...thesis, chapters: put(thesis.chapters, { steps }) }
            : { ...thesis, meetings: put(thesis.meetings, { agreed: steps }) },
      }
    : course;
}

/**
 * Whether ticking off this sitting finishes what it works on: no other sitting of it is still
 * open, and no real part of it is left unplanned.
 */
export function finishes(courses: Course[], one: Planned, today: Day): boolean {
  const { key, sitting } = one;
  if (
    plannedOf(courses).some(
      (other) =>
        other.key === key &&
        !other.sitting.done &&
        !sameSitting(other.sitting, sitting),
    )
  )
    return false;
  const monday = mondayOf(sitting.day > today ? sitting.day : today);
  const all = workOf(courses, monday, today).find((work) => work.key === key);
  return (all?.minutes ?? 0) - sitting.minutes < SHORTEST_SITTING;
}

/**
 * Work to write a plan for: hand-ins and presentations due from `from` up to `days` later, with
 * no steps and nothing in the tracker for them.
 */
export function withoutSteps(
  courses: Course[],
  from: Day,
  days: number,
): Array<{ course: Course; deadline: Deadline }> {
  return courses
    .flatMap((course) =>
      course.deadlines
        .filter(
          (deadline) =>
            deadline.kind !== "exam" &&
            deadline.status !== "handed-in" &&
            deadline.status !== "ready" &&
            deadline.due > from &&
            deadline.due <= addDays(from, days) &&
            deadline.steps.length === 0 &&
            // A thesis has its chapters.
            !(course.thesis && handInOf(course) === deadline) &&
            !course.items.some((item) => item.for === deadline.title),
        )
        .map((deadline) => ({ course, deadline })),
    )
    .sort((a, b) => a.deadline.due.localeCompare(b.deadline.due));
}

/** What a day holds, as Today and the week show it. */
export interface DayThings {
  /** Lectures, and things of the tracker the week's plan doesn't have. */
  items: DatedItem[];
  planned: Planned[];
}

/**
 * A day with what is planned on it. Something planned shows on the days it is planned for, not
 * on the tracker's own day; a lecture always shows on its day.
 */
export function thingsOn(all: DatedItem[], planned: Planned[], day: Day): DayThings {
  const monday = mondayOf(day);
  const week = planned.filter((one) => mondayOf(one.sitting.day) === monday);
  const keys = new Set(week.map((one) => one.key));
  return {
    items: all.filter(
      ({ course, item }) =>
        item.on === day &&
        (item.kind === "lecture" ||
          !keys.has(keyOf(course, { kind: item.kind, of: item.id, deadline: "" }))),
    ),
    planned: week.filter((one) => one.sitting.day === day),
  };
}

/** What moved between two plans of a week: the days each thing is on before and after. */
export function movedBetween(
  before: Planned[],
  after: Planned[],
): Array<{ planned: Planned; from: Day[]; to: Day[] }> {
  const daysOf = (week: Planned[], key: string) =>
    week.filter((one) => one.key === key && !one.done).map((one) => one.sitting.day);
  const all = new Map([...before, ...after].map((one) => [one.key, one]));
  return [...all.values()]
    .map((planned) => ({
      planned,
      from: daysOf(before, planned.key),
      to: daysOf(after, planned.key),
    }))
    .filter(({ from, to }) => from.join() !== to.join());
}
