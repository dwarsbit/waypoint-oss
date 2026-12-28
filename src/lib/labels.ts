import { formatDate, formatNumber, formatRelative, msg, t, tn } from "@scholarkit/i18n";
import {
  daysBetween,
  dateOf,
  dayOf,
  isDay,
  type CourseColor,
  type Day,
  type DeadlineKind,
  type DeadlineStatus,
  type ItemKind,
  type Rating,
  type SittingKind,
} from "./year";
import { kindAsked, type Wish } from "./week-plan";

const KIND_LABELS: Record<DeadlineKind, string> = {
  exam: msg("Exam"),
  "hand-in": msg("Hand-in"),
  presentation: msg("Presentation"),
};
export const kindLabel = (kind: DeadlineKind) => t(KIND_LABELS[kind]);

const KIND_PLURALS: Record<DeadlineKind, string> = {
  exam: msg("Exams"),
  "hand-in": msg("Hand-ins"),
  presentation: msg("Presentations"),
};
export const kindPlural = (kind: DeadlineKind) => t(KIND_PLURALS[kind]);

const STATUS_LABELS: Record<DeadlineStatus, string> = {
  "not-started": msg("Not started"),
  "in-progress": msg("In progress"),
  ready: msg("Ready to hand in"),
  "handed-in": msg("Handed in"),
};
export const statusLabel = (status: DeadlineStatus) => t(STATUS_LABELS[status]);

const ITEM_LABELS: Record<ItemKind, string> = {
  reading: msg("Reading"),
  exercise: msg("Exercise"),
  lecture: msg("Lecture"),
};
export const itemLabel = (kind: ItemKind) => t(ITEM_LABELS[kind]);

const ITEM_PLURALS: Record<ItemKind, string> = {
  reading: msg("Readings"),
  exercise: msg("Exercises"),
  lecture: msg("Lectures"),
};
export const itemPlural = (kind: ItemKind) => t(ITEM_PLURALS[kind]);

/** "12 of 24 pages", "3 of 6 questions". */
export const progressLabel = (kind: ItemKind, done: number, total: number) =>
  kind === "exercise"
    ? tn(total, "{done} of {count} question", "{done} of {count} questions", { done })
    : tn(total, "{done} of {count} page", "{done} of {count} pages", { done });

/** "40 min", "2 h", "1 h 35 min": about how long something takes. */
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("{minutes} min", { minutes: rest });
  if (rest === 0) return t("{hours} h", { hours });
  return t("{hours} h {minutes} min", { hours, minutes: rest });
}

/** "Tue", for a day of this week. */
export const weekday = (day: Day) => formatDate(dateOf(day), { weekday: "short" });

/** "Thu" for a day in the coming week, else "Mar 18". */
export const nearDay = (day: Day, today: Day) => {
  const days = daysBetween(today, day);
  return days >= 0 && days < 7 ? weekday(day) : monthDay(day);
};

const COLOR_LABELS: Record<CourseColor, string> = {
  blue: msg("Blue"),
  violet: msg("Violet"),
  pink: msg("Pink"),
  green: msg("Green"),
  orange: msg("Orange"),
  teal: msg("Teal"),
  red: msg("Red"),
  gray: msg("Gray"),
};
export const colorLabel = (color: CourseColor) => t(COLOR_LABELS[color]);

/** The CSS color of a course. */
export const courseColor = (color: CourseColor) => `var(--course-${color})`;

/** "Thu, Mar 18", for lists. */
export const shortDay = (day: Day) =>
  formatDate(dateOf(day), { weekday: "short", month: "short", day: "numeric" });

/** "Mar 18", for the plan. */
export const monthDay = (day: Day) =>
  formatDate(dateOf(day), { month: "short", day: "numeric" });

/** A model's text with its days as people read them: "Jan 29" for 2027-01-29. */
export const withDays = (text: string) =>
  text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) => (isDay(day) ? monthDay(day) : day));

/** "Friday, March 26", with the time after it when there is one. */
export const longDay = (day: Day, time: string | null = null) => {
  const date = formatDate(dateOf(day), {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return time ? t("{date}, {time}", { date, time }) : date;
};

/** "February 1 to June 20". */
export const dayRange = (from: Day, to: Day) =>
  t("{from} to {to}", {
    from: formatDate(dateOf(from), { month: "long", day: "numeric" }),
    to: formatDate(dateOf(to), { month: "long", day: "numeric" }),
  });

/** "today", "in 2 days", "in 3 weeks", "4 days ago": how far a day is from today. */
export function fromToday(day: Day, today: Day): string {
  const days = daysBetween(today, day);
  if (Math.abs(days) >= 21)
    return formatRelative(Math.round(days / 7), "week", { numeric: "always" });
  return formatRelative(days, "day", { numeric: "auto" });
}

const RATING_LABELS: Record<Rating, string> = {
  solid: msg("Solid"),
  "fairly-sure": msg("Fairly sure"),
  "getting-there": msg("Getting there"),
  shaky: msg("Shaky"),
};
/** "Fairly sure", or "Not checked" for a topic without a check. */
export const ratingLabel = (rating: Rating | null) =>
  rating ? t(RATING_LABELS[rating]) : t("Not checked");

/** The token a rating is shown in: green when sure, amber getting there, red shaky. */
export const ratingTone = (rating: Rating | null) =>
  rating === "solid" || rating === "fairly-sure"
    ? "success"
    : rating === "getting-there"
      ? "warning"
      : rating === "shaky"
        ? "destructive"
        : "muted";

/** "Lecture 5" for a number, else as written: "Week 3". */
export const lectureLabel = (lecture: string) =>
  /^\d+$/.test(lecture.trim())
    ? t("Lecture {number}", { number: lecture.trim() })
    : lecture.trim();

/** "Today", "Yesterday", "4 days ago", "3 weeks ago": when something was, for a cell. */
export function ago(day: Day, today: Day): string {
  if (day >= today) return t("Today");
  const said = fromToday(day, today);
  return said.charAt(0).toLocaleUpperCase() + said.slice(1);
}

/** "1,840 of 3,000 words", or "1,840 words" when the length names no words. */
export const wordsLabel = (words: number, target: number | null) =>
  target
    ? t("{words} of {target} words", {
        words: formatNumber(words),
        target: formatNumber(target),
      })
    : tn(words, "{count} word", "{count} words", { count: formatNumber(words) });

/** "edited today", "edited 3 days ago": when a document last changed. */
export function editedLabel(iso: string, today: Day): string {
  const day = dayOf(new Date(iso));
  return t("edited {when}", { when: fromToday(day > today ? today : day, today) });
}

/** A study time: "2 h", or "Free" for none. */
export const studyTime = (minutes: number) =>
  minutes === 0 ? t("Free") : duration(minutes);

/** The times to choose from for a day's study hours, with the one it has now. */
export const studyTimes = (now: number) =>
  [...new Set([0, 30, 60, 90, 120, 150, 180, 240, 300, 360, 480, now])].sort(
    (a, b) => a - b,
  );

/** The times to choose from for how long something takes, with the one it has now. */
export const workTimes = (now: number) =>
  [...new Set([15, 30, 45, 60, 90, 120, 180, 240, now])].sort((a, b) => a - b);

/** "Monday", by its number in the week: 0 is Monday. */
export const weekdayName = (weekday: number, style: "long" | "short" = "long") =>
  // January 6, 2025 was a Monday.
  formatDate(new Date(2025, 0, 6 + weekday, 12), { weekday: style });

/** What a planned thing is called: a topic says that it is to review. */
export function workTitle({
  kind,
  title,
  words,
}: {
  kind: SittingKind;
  title: string;
  words?: number;
}): string {
  if (kind === "review") return t("Review: {topic}", { topic: title });
  if (kind === "revise") return t("Revise {chapter}", { chapter: title });
  if (kind === "write")
    return words
      ? t("Write {chapter}, about {words} words", {
          chapter: title,
          words: formatNumber(words),
        })
      : t("Write {chapter}", { chapter: title });
  if (kind === "meeting")
    return title
      ? t("Prepare the meeting with {name}", { name: title })
      : t("Prepare your meeting");
  return title;
}

/** What a step belongs to, by its name: a deadline, a chapter or a meeting. */
export const stepOf = ({
  deadline,
  chapter,
  meeting,
}: {
  deadline?: { title: string } | null;
  chapter?: { title: string };
  meeting?: { day: Day };
}): string =>
  deadline?.title ??
  chapter?.title ??
  (meeting ? t("Meeting of {day}", { day: monthDay(meeting.day) }) : "");

const AVOID_LABELS: Record<SittingKind, string> = {
  reading: msg("No readings on {day}"),
  exercise: msg("No exercises on {day}"),
  lecture: msg("No recordings on {day}"),
  step: msg("No plan steps on {day}"),
  review: msg("No reviews on {day}"),
  write: msg("No writing on {day}"),
  revise: msg("No revising on {day}"),
  meeting: msg("No meetings to prepare on {day}"),
};
const FIRST_LABELS: Record<SittingKind, string> = {
  reading: msg("Readings first"),
  exercise: msg("Exercises first"),
  lecture: msg("Recordings first"),
  step: msg("Plan steps first"),
  review: msg("Reviews first"),
  write: msg("Writing first"),
  revise: msg("Revising first"),
  meeting: msg("Meetings first"),
};
/** What a week asks of its plan: "No readings on Friday", "Essay 2 first". */
export function wishLabel(wish: Wish): string {
  const kind = kindAsked(wish.what);
  if (wish.kind === "first")
    return kind ? t(FIRST_LABELS[kind]) : t("{name} first", { name: wish.what });
  const day = weekdayName(wish.weekday);
  return kind
    ? t(AVOID_LABELS[kind], { day })
    : t("{name} not on {day}", { name: wish.what, day });
}
