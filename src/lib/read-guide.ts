import type { TaskPlace, TaskRequest, TaskResult } from "@scholarkit/account-menu";
import type {
  Syllabus,
  WaypointImportRequest,
  WaypointImportResponse,
} from "@scholarkit/contracts";
import { currentLanguage, formatDate, t, tn } from "@scholarkit/i18n";
import type { Guide } from "@/components/ImportDialog";
import { readCalendar } from "./ics";
import { dateOf, type Day, type Year } from "./year";

/** What was found in a guide or a calendar, to check before it is added. */
export interface FoundSyllabus {
  syllabus: Syllabus;
  source: {
    kind: "pdf" | "link" | "calendar";
    name: string;
    /** "14 pages", or "" when there is nothing to say. */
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

/** What a guide's task keeps: what was read, and the year it was read for. */
interface GuideData {
  kind: "pdf" | "link";
  name: string;
  year: string;
}

/** The task that reads a guide, a PDF or a link, on our server. */
export function guideTask(
  place: TaskPlace,
  { source, name }: Guide,
  year: Year,
  today: Day,
): TaskRequest {
  const request: WaypointImportRequest = {
    source,
    context: {
      today,
      starts: year.starts,
      ends: year.ends,
      periods: year.periods.map(({ name, starts, ends }) => ({ name, starts, ends })),
      language: currentLanguage(),
    },
  };
  return {
    app: "waypoint",
    kind: "syllabus",
    name: name.slice(0, 300),
    place,
    data: { kind: source.kind, name, year: year.folder } satisfies GuideData,
    work: { kind: "route", route: "/api/waypoint/import", body: { ...request } },
  };
}

/** What a task that is done found, with its year. Throws when there is nothing to check. */
export function guideFound(
  { data, answers }: Pick<TaskResult, "data" | "answers">,
  years: Year[],
): { year: Year; found: FoundSyllabus } {
  const { kind, name, year: folder } = data as unknown as GuideData;
  const year = years.find((one) => one.folder === folder);
  if (!year) throw new Error(t("The year you read this guide for is gone."));
  const [first] = answers;
  const answer = (
    first && "body" in first ? first.body : null
  ) as WaypointImportResponse | null;
  if (!answer) throw new Error(t("This guide wasn't read. Try again."));
  if (answer.kind === "calendar") {
    const events = calendarFound(answer.text, name, "link", year);
    if (!events) throw new Error(emptyCalendar(year));
    return { year, found: events };
  }
  const { deadlines, readings, lectures, topics } = answer.syllabus;
  if (!deadlines.length && !readings.length && !lectures.length && !topics.length)
    throw new Error(
      t("It has no deadlines, readings, lectures or topics we could read."),
    );
  return {
    year,
    found: {
      syllabus: answer.syllabus,
      source: {
        kind,
        name,
        detail:
          answer.pages === null
            ? ""
            : tn(answer.pages, "{count} page", "{count} pages"),
      },
    },
  };
}
