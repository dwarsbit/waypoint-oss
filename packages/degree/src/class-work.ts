import type { CourseWork } from "@scholarkit/contracts";
import {
  dayOf,
  type CalendarChange,
  type Course,
  type CourseQuiz,
  type Day,
  type Topic,
  type TrackerItem,
  type Year,
} from "./year";

/**
 * What a teacher gave a class in Primer, in the course of a student who added
 * the teacher's template, as docs/format.md specifies: each quiz or assignment
 * with a due date is an exercise in the tracker on that day, and how it went is
 * a check of its topic. `quizzes` in the course's front matter keeps what was put in, so
 * a quiz the student deleted or moved stays as they left it.
 */

/** A moment as a day and time here. The last minute of a day is the whole day. */
function dayAndTime(moment: string): { day: Day; time: string | null } {
  const at = new Date(moment);
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return { day: dayOf(at), time: time === "23:59" ? null : time };
}

/** The topic a quiz is about: by its id in the template, else by its name. */
export function topicOf(
  course: Pick<Course, "topics">,
  topic: CourseWork["topic"],
): Topic | null {
  if (!topic) return null;
  const name = topic.title.trim().toLowerCase();
  return (
    course.topics.find((one) => topic.id && one.template?.id === topic.id) ??
    course.topics.find((one) => one.title.trim().toLowerCase() === name) ??
    null
  );
}

/** Whether work belongs to this year's course: last year's class can still follow it. */
export const inYear = (one: Pick<CourseWork, "due">, year: Year) => {
  if (!one.due) return true;
  const { day } = dayAndTime(one.due);
  return year.starts <= day && day <= year.ends;
};

/** The course with this work in it; null when that changes nothing. */
export function followClassWork(
  own: Course,
  year: Year,
  work: CourseWork[],
): Course | null {
  const known = new Map((own.quizzes ?? []).map((one) => [one.id, one]));
  const items = [...own.items];
  const topics = [...own.topics];
  const find = (id: string) => items.findIndex((one) => one.template?.id === id);
  const marked = (item: TrackerItem, id: string, change: CalendarChange | null) => ({
    ...item,
    template: { id, change },
  });
  const now = work.filter((one) => inYear(one, year));

  for (const one of now) {
    const before = known.get(one.id);
    const due = one.due ? dayAndTime(one.due) : null;
    const next: CourseQuiz = {
      id: one.id,
      due: due ?? before?.due ?? null,
      answered: before?.answered ?? null,
      ...(before?.handedIn ? { handedIn: before.handedIn } : {}),
    };
    let at = find(one.id);
    if (due && at < 0 && !before?.due) {
      items.push({
        id: one.title,
        title: one.title,
        kind: "exercise",
        on: due.day,
        time: due.time,
        // An assignment has none: it is handed in as a whole.
        progress: one.questions ? { done: 0, total: one.questions } : null,
        takes: null,
        where: "",
        recording: "",
        for: "",
        quiz: one.url,
        template: { id: one.id, change: { kind: "new" } },
        done: null,
        notes: "",
        otherLines: [],
      });
      at = items.length - 1;
    } else if (at >= 0) {
      let item = items[at];
      const change = item.template?.change ?? null;
      // Given again after it was taken back.
      if (change?.kind === "removed") item = marked(item, one.id, null);
      const was = before?.due;
      const kept = was && item.on === was.day && item.time === was.time;
      if (due && kept && (due.day !== was.day || due.time !== was.time))
        item = marked(
          { ...item, on: due.day, time: due.time },
          one.id,
          change?.kind === "new" || change?.kind === "moved"
            ? change
            : { kind: "moved", from: was.day, time: was.time },
        );
      if (item.quiz !== one.url) item = { ...item, quiz: one.url };
      items[at] = item;
    }
    // Handed in is done. The points come later, once the teacher gives it back.
    if (one.handedIn && !next.handedIn) {
      next.handedIn = dayOf(new Date(one.handedIn));
      if (at >= 0 && items[at].done === null)
        items[at] = { ...items[at], done: next.handedIn };
    }
    if (one.last) {
      const on = dayOf(new Date(one.last.at));
      if (!next.answered || on > next.answered) {
        next.answered = on;
        if (at >= 0 && items[at].done === null && !next.handedIn)
          items[at] = { ...items[at], done: on };
        const topic = topicOf({ topics }, one.topic);
        if (topic)
          topics[topics.indexOf(topic)] = {
            ...topic,
            checks: [
              ...topic.checks,
              {
                on,
                // A dot would end the name in the check's line.
                source: one.title.replace(/\s*·\s*/g, " - ").trim(),
                score: { done: one.last.right, total: one.last.of },
                rating: null,
                note: "",
              },
            ],
          };
      }
    }
    if (next.due || next.answered || next.handedIn) known.set(one.id, next);
  }

  // What the teacher took back stays, marked, unless it was done.
  for (const id of known.keys()) {
    if (now.some((one) => one.id === id)) continue;
    const at = find(id);
    if (at < 0 || items[at].done || items[at].template?.change?.kind === "removed")
      continue;
    items[at] = marked(items[at], id, { kind: "removed" });
  }

  const quizzes = [...known.values()];
  const next: Course = {
    ...own,
    items,
    topics,
    ...(quizzes.length ? { quizzes } : {}),
  };
  const changed =
    JSON.stringify([next.items, next.topics, next.quizzes ?? []]) !==
    JSON.stringify([own.items, own.topics, own.quizzes ?? []]);
  return changed ? next : null;
}
