import { formatList, t } from "@scholarkit/i18n";
import { weakSpots } from "./audit";
import { kindLabel } from "./labels";
import { addDays, dayOf, type Course, type Day } from "./year";

/**
 * Reminders on the desktop: the evening before a deadline, a quarter of an hour before a
 * lecture, and the weak spots three days before an exam. Waypoint works them out from the degree
 * while it is open and shows each once; what it shows is kept on this computer.
 */

export interface ReminderSettings {
  /** The evening before a deadline, at `evening`. */
  deadlines: boolean;
  /** "19:00" */
  evening: string;
  /** 15 minutes before a lecture that has a time. */
  lectures: boolean;
  /** Three days before an exam, at `evening`, with its weak spots. */
  weakSpots: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  deadlines: true,
  evening: "19:00",
  lectures: true,
  weakSpots: false,
};

/** The times the evening reminder can be at. */
export const EVENINGS = ["17:00", "18:00", "19:00", "20:00", "21:00"];

const LECTURE_MINUTES = 15;
const EXAM_DAYS = 3;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface Reminder {
  /** The same each time it is worked out, so it shows once. */
  key: string;
  title: string;
  body: string;
  /** When it shows. */
  at: number;
  /** After this it is no longer worth showing: Waypoint was closed. */
  until: number;
  /** Its buttons on the phone: Mark done and Remind me in 1 hour, or only the second. */
  buttons?: "deadline" | "later";
}

/** A day and a time on this computer's clock, in ms. */
const at = (day: Day, time: string) => {
  const [hours, minutes] = TIME.test(time) ? time.split(":").map(Number) : [19, 0];
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, hours, minutes).getTime();
};

/** The reminders from `from` on, in the order they show. */
export function remindersOf(
  courses: Course[],
  settings: ReminderSettings,
  from: number,
): Reminder[] {
  const today = dayOf(new Date(from));
  const found: Reminder[] = [];
  // Tomorrow's deadlines are reminded of tonight; the day after's tomorrow night.
  const days = [today, addDays(today, 1)];
  for (const course of courses) {
    if (settings.deadlines)
      for (const deadline of course.deadlines) {
        if (deadline.status === "handed-in") continue;
        const evening = addDays(deadline.due, -1);
        if (!days.includes(evening)) continue;
        const open = deadline.steps
          .filter((step) => !step.done)
          .map((step) => step.text);
        found.push({
          key: `deadline\n${course.path}\n${deadline.id}\n${deadline.due}`,
          title: deadline.time
            ? t("{title} is due tomorrow at {time}", {
                title: deadline.title,
                time: deadline.time,
              })
            : t("{title} is due tomorrow", { title: deadline.title }),
          body: [
            `${course.title} · ${kindLabel(deadline.kind)}`,
            open.length > 0
              ? t("Still to do: {steps}", { steps: formatList(open.slice(0, 3)) })
              : deadline.status === "ready"
                ? t("Ready to hand in.")
                : "",
          ]
            .filter(Boolean)
            .join("\n"),
          at: at(evening, settings.evening),
          until: at(deadline.due, "00:00"),
          buttons: deadline.kind === "exam" ? "later" : "deadline",
        });
      }
    if (settings.lectures)
      for (const item of course.items) {
        if (item.kind !== "lecture" || !item.time || item.done) continue;
        if (item.on !== today && item.on !== addDays(today, 1)) continue;
        const starts = at(item.on, item.time);
        found.push({
          key: `lecture\n${course.path}\n${item.id}\n${item.on} ${item.time}`,
          title: t("{title} at {time}", { title: item.title, time: item.time }),
          body: [course.title, item.where].filter(Boolean).join(" · "),
          at: starts - LECTURE_MINUTES * 60_000,
          until: starts,
        });
      }
  }
  if (settings.weakSpots) {
    // Each exam three days ahead, with the topics that are weak before it.
    const exams = new Map<
      string,
      { title: string; course: string; topics: string[] }
    >();
    for (const day of days) {
      const examDay = addDays(day, EXAM_DAYS);
      for (const spot of weakSpots(courses, day, EXAM_DAYS)) {
        if (spot.exam.due !== examDay) continue;
        const key = `exam\n${spot.course.path}\n${spot.exam.id}\n${spot.exam.due}`;
        const exam = exams.get(key) ?? {
          title: spot.exam.title,
          course: spot.course.title,
          topics: [],
        };
        exam.topics.push(spot.topic.title);
        exams.set(key, exam);
        if (exam.topics.length === 1)
          found.push({
            key,
            title: t("{title} in three days", { title: exam.title }),
            body: "",
            at: at(day, settings.evening),
            until: at(addDays(day, 1), "00:00"),
          });
      }
    }
    for (const reminder of found) {
      const exam = exams.get(reminder.key);
      if (!exam) continue;
      reminder.body = `${exam.course} · ${t("Weak spots: {topics}", {
        topics: formatList(exam.topics.slice(0, 4)),
      })}${exam.topics.length > 4 ? "…" : ""}`;
    }
  }
  return found.filter((one) => one.until > from).sort((a, b) => a.at - b.at);
}

// ---------- On this computer ----------

const SETTINGS_KEY = "waypoint.reminders";
const SHOWN_KEY = "waypoint.reminders.shown";

export function readReminderSettings(): ReminderSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<
      Record<keyof ReminderSettings, unknown>
    >;
    return {
      deadlines:
        typeof saved.deadlines === "boolean"
          ? saved.deadlines
          : DEFAULT_REMINDERS.deadlines,
      evening:
        typeof saved.evening === "string" && TIME.test(saved.evening)
          ? saved.evening
          : DEFAULT_REMINDERS.evening,
      lectures:
        typeof saved.lectures === "boolean"
          ? saved.lectures
          : DEFAULT_REMINDERS.lectures,
      weakSpots:
        typeof saved.weakSpots === "boolean"
          ? saved.weakSpots
          : DEFAULT_REMINDERS.weakSpots,
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function writeReminderSettings(settings: ReminderSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private storage off: the settings last until Waypoint closes.
  }
}

/** The reminders shown, by key, with when: kept for a week, so each shows once. */
export function readShown(now: number): Map<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    return new Map(
      Object.entries(saved).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && now - entry[1] < 7 * 24 * 60 * 60_000,
      ),
    );
  } catch {
    return new Map();
  }
}

export function writeShown(shown: Map<string, number>) {
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify(Object.fromEntries(shown)));
  } catch {
    // As above.
  }
}
