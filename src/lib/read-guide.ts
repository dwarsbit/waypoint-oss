import type { Syllabus, WaypointImportRequest } from "@scholarkit/contracts";
import { taskFailed, type Task } from "@scholarkit/editor/components/TaskToasts";
import { ServerError } from "@scholarkit/editor/lib/account";
import { currentLanguage, formatDate, formatList, t, tn } from "@scholarkit/i18n";
import type { Guide, Importer } from "@/components/ImportDialog";
import { readCalendar } from "./ics";
import { dateOf, type Day, type Year } from "./year";

/** What was found in a guide or a calendar, to check before it is added. */
export interface FoundSyllabus {
  syllabus: Syllabus;
  source: {
    kind: "pdf" | "link" | "calendar";
    name: string;
    /** "14 pages · read in 9 seconds". */
    detail: string;
  };
}

/** What a calendar has in the year; null when that is nothing. */
export function calendarFound(
  text: string,
  name: string,
  kind: "calendar" | "link",
  year: Year,
): FoundSyllabus | null {
  const syllabus = readCalendar(text, year);
  const events =
    syllabus.deadlines.length + syllabus.readings.length + syllabus.lectures.length;
  if (events === 0) return null;
  const detail = tn(events, "Calendar, {count} event", "Calendar, {count} events");
  return { syllabus, source: { kind, name, detail } };
}

export const emptyCalendar = (year: Year) =>
  t("The calendar has nothing between {from} and {to}.", {
    from: formatDate(dateOf(year.starts), { month: "long", day: "numeric" }),
    to: formatDate(dateOf(year.ends), { month: "long", day: "numeric" }),
  });

/** Reads a guide on our server. */
export async function readGuide(
  read: Importer,
  { source, name }: Guide,
  year: Year,
  today: Day,
): Promise<FoundSyllabus> {
  const context: WaypointImportRequest["context"] = {
    today,
    starts: year.starts,
    ends: year.ends,
    periods: year.periods.map(({ name, starts, ends }) => ({ name, starts, ends })),
    language: currentLanguage(),
  };
  const started = Date.now();
  const answer = await read({ source, context });
  if (answer.kind === "calendar") {
    const events = calendarFound(answer.text, name, "link", year);
    if (!events) throw new Error(emptyCalendar(year));
    return events;
  }
  const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
  const took = tn(seconds, "read in {count} second", "read in {count} seconds");
  return {
    syllabus: answer.syllabus,
    source: {
      kind: source.kind,
      name,
      detail:
        answer.pages === null
          ? took
          : t("{pages} · {took}", {
              pages: tn(answer.pages, "{count} page", "{count} pages"),
              took,
            }),
    },
  };
}

/** "4 deadlines, 9 readings and 12 topics", or null when nothing was found. */
export function foundText({ syllabus }: FoundSyllabus): string | null {
  const { deadlines, readings, lectures, topics } = syllabus;
  const parts = [
    deadlines.length && tn(deadlines.length, "{count} deadline", "{count} deadlines"),
    readings.length && tn(readings.length, "{count} reading", "{count} readings"),
    lectures.length && tn(lectures.length, "{count} lecture", "{count} lectures"),
    topics.length && tn(topics.length, "{count} topic", "{count} topics"),
  ].filter((part) => typeof part === "string");
  return parts.length ? formatList(parts) : null;
}

/** Reading a guide as work in a toast: the dialog is closed, and Review opens it again. */
export function guideTask({
  read,
  guide,
  year,
  today,
  onReview,
  onNeedsPlan,
}: {
  read: Importer;
  guide: Guide;
  year: Year;
  today: Day;
  onReview: (found: FoundSyllabus) => void;
  /** The plan has no reading: the upgrade dialog says so in place of the toast. */
  onNeedsPlan?: () => void;
}): Task<FoundSyllabus> {
  const { name } = guide;
  return {
    title: t("Reading “{name}”", { name }),
    detail: t("You can keep working. This takes a minute or two."),
    run: () => readGuide(read, guide, year, today),
    done: (found) => {
      const what = foundText(found);
      if (!what)
        return {
          title: t("Nothing found in “{name}”", { name }),
          detail: t("It has no deadlines, readings, lectures or topics we could read."),
        };
      return {
        title: t("Your course guide is ready"),
        detail: t("Found {what}. Nothing is added until you confirm.", { what }),
        action: { label: t("Review"), onSelect: () => onReview(found) },
      };
    },
    failed: (error) => {
      if (error instanceof ServerError && error.code === "plus_needed" && onNeedsPlan) {
        onNeedsPlan();
        return null;
      }
      return taskFailed(t("Couldn't read “{name}”", { name }), error);
    },
  };
}
