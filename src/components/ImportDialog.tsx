import { DateField } from "@scholarkit/editor/components/DateField";
import { useRef, useState } from "react";
import { taskProblem, useAccountPlan, useUpgrade } from "@scholarkit/account-menu";
import { ServerError } from "@scholarkit/editor/lib/account";
import { planNeedsPlan } from "@/lib/plan";
import {
  CalendarDays,
  FileText,
  GraduationCap,
  Link2,
  LoaderCircle,
  ListChecks,
  Presentation,
  Sparkles,
  Upload,
} from "lucide-react";
import type { WaypointImportRequest, Syllabus } from "@scholarkit/contracts";
import {
  BUTTON,
  Dialog,
  PRIMARY_BUTTON,
  messageOf,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { toBase64 } from "@scholarkit/editor/lib/project-doc";
import { formatDate, formatNumber, t, tn } from "@scholarkit/i18n";
import { courseColor, lectureLabel } from "@/lib/labels";
import { isCalendarFile } from "@/lib/ics";
import { calendarFound, emptyCalendar, type FoundSyllabus } from "@/lib/read-guide";
import {
  IMPORT_TABS,
  chosenCount,
  importRows,
  rowsOf,
  type ImportRow,
  type ImportTab,
  type RowChoice,
} from "@/lib/syllabus";
import {
  dateOf,
  isDay,
  type Course,
  type CoursePeriods,
  type Day,
  type Year,
} from "@/lib/year";
import { ITEM_ICONS } from "./ItemParts";
import { importOffer } from "@/lib/upgrade-offers";
import { INPUT } from "./Forms";

/** The largest PDF the server reads. */
const MAX_PDF_BYTES = 20 * 1024 * 1024;

/** Where the rows go: a course of the year, or a new one. */
export type ImportTarget =
  | { kind: "course"; path: string }
  | { kind: "new"; title: string; periods: CoursePeriods | null };

/** A PDF or a link for the assistant to read. */
export interface Guide {
  source: WaypointImportRequest["source"];
  name: string;
}

const NEW = "\u0000new";
const ALL_YEAR = "\u0000all";

const TAB_LABELS: Record<ImportTab, () => string> = {
  deadlines: () => t("Deadlines"),
  readings: () => t("Readings"),
  lectures: () => t("Lectures"),
  topics: () => t("Topics"),
};

const ROW_ICONS = {
  exam: GraduationCap,
  "hand-in": FileText,
  presentation: Presentation,
  reading: ITEM_ICONS.reading,
  exercise: ITEM_ICONS.exercise,
  lecture: ITEM_ICONS.lecture,
  topic: ListChecks,
} satisfies Record<ImportRow["kind"], unknown>;

/** "Mon, Mar 29", with the time after it when there is one. */
const dayText = (day: Day, time: string) => {
  const date = formatDate(dateOf(day), {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return time ? t("{date}, {time}", { date, time }) : date;
};

/** The course a syllabus names, among the year's: by its title, or its code in a title. */
function matchingCourse(courses: Course[], syllabus: Syllabus): Course | null {
  const title = syllabus.course.title.trim().toLowerCase();
  const code = syllabus.course.code.trim().toLowerCase();
  return (
    courses.find(
      (course) =>
        (title &&
          (course.title.toLowerCase() === title ||
            title.includes(course.title.toLowerCase()))) ||
        (code && course.title.toLowerCase().includes(code)),
    ) ?? null
  );
}

/** The period most of a syllabus's days fall in, for a new course; null for all year. */
function periodOf(year: Year, syllabus: Syllabus): string | null {
  const days = [...syllabus.deadlines, ...syllabus.readings, ...syllabus.lectures]
    .map((entry) => entry.on)
    .filter((on) => on !== "");
  let best: string | null = null;
  let most = 0;
  for (const period of year.periods) {
    const count = days.filter((on) => on >= period.starts && on <= period.ends).length;
    if (count > most) [best, most] = [period.name, count];
  }
  return best;
}

/**
 * Import a syllabus: a PDF or a link the assistant reads on our server (Plus and Pro), or a
 * calendar file read here (every plan). Reading a guide takes a minute or two, in the background:
 * the dialog closes, and the tray says when it is done. What was found comes in tabs to tick, and nothing is added
 * until the person confirms.
 */
export function ImportDialog({
  year,
  courses,
  course: preferred,
  found: read,
  onRead,
  onAdd,
  onClose,
}: {
  year: Year;
  courses: Course[];
  /** The course to suggest when the syllabus names none of the year's. */
  course: string | null;
  /** What the assistant found in a guide, to check. */
  found?: FoundSyllabus;
  /** Starts reading a guide, in the background. None where there is no account. */
  onRead?: (guide: Guide) => Promise<void>;
  /** `credits`: what the guide says the course is worth. */
  onAdd: (target: ImportTarget, rows: ImportRow[], credits: number | null) => void;
  onClose: () => void;
}) {
  const [found, setFound] = useState<FoundSyllabus | null>(read ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [dragging, setDragging] = useState(false);
  const [starting, setStarting] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const upgrade = useUpgrade();
  const plan = useAccountPlan();
  const included = plan === "plus" || plan === "pro";

  const ask = async (guide: Guide) => {
    if (!onRead)
      return setProblem(
        t(
          "Sign in to your Scholarkit account to read a PDF or a link. Calendar files (.ics) work without one.",
        ),
      );
    if (plan === "free" && upgrade) return upgrade(importOffer());
    setProblem(null);
    setStarting(true);
    try {
      await onRead(guide);
    } catch (error) {
      setStarting(false);
      if (planNeedsPlan(error) && upgrade) return upgrade(importOffer());
      setProblem(
        error instanceof ServerError
          ? taskProblem({ problem: error })
          : messageOf(error),
      );
    }
  };

  const openFile = async (chosen: File) => {
    const head = await chosen.slice(0, 200).text();
    if (isCalendarFile(chosen.name, head)) {
      const events = calendarFound(await chosen.text(), chosen.name, "calendar", year);
      return events ? setFound(events) : setProblem(emptyCalendar(year));
    }
    if (
      !/\.pdf$/i.test(chosen.name) &&
      chosen.type !== "application/pdf" &&
      !head.startsWith("%PDF")
    )
      return setProblem(t("Waypoint reads PDFs and calendar files (.ics)."));
    if (chosen.size > MAX_PDF_BYTES)
      return setProblem(
        t("This PDF is larger than 20 MB. Try a link to the course page."),
      );
    const data = toBase64(new Uint8Array(await chosen.arrayBuffer()));
    await ask({ source: { kind: "pdf", name: chosen.name, data }, name: chosen.name });
  };

  const openLink = () => {
    const url = link.trim();
    if (!url) return;
    let address: URL;
    try {
      address = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    } catch {
      return setProblem(t("That doesn't look like a link."));
    }
    void ask({ source: { kind: "link", url: address.href }, name: address.host });
  };

  return (
    <Dialog title={t("Import a syllabus")} onClose={onClose}>
      {found ? (
        <Review
          year={year}
          courses={courses}
          preferred={preferred}
          source={found.source}
          syllabus={found.syllabus}
          onAdd={onAdd}
          onClose={onClose}
        />
      ) : (
        <fieldset disabled={starting} className="import import-start mt-3 space-y-3">
          <button
            type="button"
            onClick={() => file.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const dropped = event.dataTransfer.files[0];
              if (dropped) void openFile(dropped);
            }}
            className={cn(
              "flex w-full flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-8 text-center hover:bg-muted/60",
              dragging && "border-ring bg-muted/60",
            )}
          >
            <Upload className="size-5 text-muted-foreground" aria-hidden />
            <span className="text-[13px] font-medium">
              {t("Drop a course guide here, or choose a file")}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("A PDF, or a calendar file (.ics) from your learning platform")}
            </span>
          </button>
          <input
            ref={file}
            type="file"
            accept=".pdf,.ics,application/pdf,text/calendar"
            className="hidden"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (chosen) void openFile(chosen);
            }}
          />
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              openLink();
            }}
          >
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{t("Link to the course page")}</span>
              <Link2
                className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <input
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder={t("Or paste a link to the course page")}
                className={cn(INPUT, "pl-8")}
              />
            </label>
            <button type="submit" className={BUTTON} disabled={!link.trim()}>
              {t("Read")}
            </button>
          </form>
          {problem && (
            <p role="alert" className="text-xs text-destructive">
              {problem}
            </p>
          )}
          {!included && (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="mt-px size-3.5 flex-none" aria-hidden />
              <span>
                {t(
                  "Reading PDFs and links comes with Plus and Pro. Calendar files (.ics) are free.",
                )}
                {upgrade && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="font-medium text-foreground underline-offset-2 hover:underline"
                      onClick={() => upgrade(importOffer())}
                    >
                      {t("See plans")}
                    </button>
                  </>
                )}
              </span>
            </p>
          )}
          {starting && (
            <p className="flex items-center gap-2 text-muted-foreground" role="status">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {t("Starting…")}
            </p>
          )}
        </fieldset>
      )}
    </Dialog>
  );
}

/** What was found, to tick, with the course it goes into. */
function Review({
  year,
  courses,
  preferred,
  source,
  syllabus,
  onAdd,
  onClose,
}: {
  year: Year;
  courses: Course[];
  preferred: string | null;
  source: FoundSyllabus["source"];
  syllabus: Syllabus;
  onAdd: (target: ImportTarget, rows: ImportRow[], credits: number | null) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState(() => {
    const match = matchingCourse(courses, syllabus);
    if (match) return match.path;
    if (syllabus.course.title.trim()) return NEW;
    return courses.find((course) => course.path === preferred)?.path ?? NEW;
  });
  const [title, setTitle] = useState(syllabus.course.title.trim());
  const [period, setPeriod] = useState(() => periodOf(year, syllabus) ?? ALL_YEAR);
  const [choices, setChoices] = useState<Record<string, RowChoice>>({});
  const [tab, setTab] = useState<ImportTab>(
    () =>
      IMPORT_TABS.find((one) => rowsOf(importRows(syllabus, null), one).length > 0) ??
      "deadlines",
  );
  const [problem, setProblem] = useState<string | null>(null);

  const course = courses.find((one) => one.path === target) ?? null;
  const rows = importRows(syllabus, course, choices);
  const count = chosenCount(rows);
  const choose = (key: string, choice: RowChoice) =>
    setChoices((current) => ({ ...current, [key]: { ...current[key], ...choice } }));

  const Icon =
    source.kind === "pdf" ? FileText : source.kind === "link" ? Link2 : CalendarDays;
  const code = syllabus.course.code.trim();

  return (
    <form
      className="import mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (count === 0) return;
        if (target === NEW) {
          if (!title.trim()) return setProblem(t("Give the course a name."));
          return onAdd(
            {
              kind: "new",
              title: title.trim(),
              periods: period === ALL_YEAR ? null : { from: period, to: period },
            },
            rows,
            syllabus.course.credits,
          );
        }
        onAdd({ kind: "course", path: target }, rows, syllabus.course.credits);
      }}
    >
      <div className="import-review">
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border p-2.5">
            <span className="grid size-8 flex-none place-items-center rounded-md bg-muted">
              <Icon className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="min-w-0">
              <span
                className="block truncate text-[13px] font-medium"
                title={source.name}
              >
                {source.name}
              </span>
              {source.detail && (
                <span className="block text-xs text-muted-foreground">
                  {source.detail}
                </span>
              )}
            </span>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">
              {t("Course")}
            </span>
            <Select
              value={target}
              onChange={setTarget}
              aria-label={t("Course")}
              className={INPUT}
              options={[
                ...courses.map((one) => ({
                  value: one.path,
                  label: one.title,
                  icon: (
                    <span
                      className="size-2 rounded-full"
                      style={{ background: courseColor(one.color) }}
                    />
                  ),
                })),
                { value: NEW, label: t("New course") },
              ]}
            />
          </label>
          {target === NEW && (
            <>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t("Name")}
                </span>
                <input
                  value={title}
                  maxLength={120}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={t("Statistics with R")}
                  className={INPUT}
                />
              </label>
              {year.periods.length > 0 && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    {t("Runs in")}
                  </span>
                  <Select
                    value={period}
                    onChange={setPeriod}
                    aria-label={t("Runs in")}
                    className={INPUT}
                    options={[
                      { value: ALL_YEAR, label: t("All year") },
                      ...year.periods.map((one) => ({
                        value: one.name,
                        label: one.name,
                      })),
                    ]}
                  />
                </label>
              )}
            </>
          )}
          {code && (
            <p className="text-xs text-muted-foreground">
              {t("Course code in the guide: {code}", { code })}
            </p>
          )}
          {syllabus.course.credits && course?.credits == null && (
            <p className="text-xs text-muted-foreground">
              {t("Credits in the guide: {credits}", {
                credits: formatNumber(syllabus.course.credits),
              })}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <div role="tablist" className="flex gap-1 overflow-x-auto border-b">
            {IMPORT_TABS.map((one) => {
              const total = rowsOf(rows, one).length;
              return (
                <button
                  key={one}
                  type="button"
                  role="tab"
                  aria-selected={tab === one}
                  onClick={() => setTab(one)}
                  className={cn(
                    "-mb-px flex flex-none items-center gap-1.5 border-b-2 px-2 py-1.5 text-[13px]",
                    tab === one
                      ? "border-primary font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {TAB_LABELS[one]()}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-2xs tabular-nums",
                      tab === one ? "bg-primary/15 text-primary" : "bg-muted",
                    )}
                  >
                    {total}
                  </span>
                </button>
              );
            })}
          </div>
          <ul className="import-rows" role="tabpanel">
            {rowsOf(rows, tab).map((row) => (
              <ImportRowView
                key={row.key}
                row={row}
                year={year}
                onChoose={(choice) => choose(row.key, choice)}
              />
            ))}
            {rowsOf(rows, tab).length === 0 && (
              <li className="px-2 py-6 text-center text-xs text-muted-foreground">
                {t("None found.")}
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
        <p className="flex min-w-0 flex-1 items-start gap-1.5 text-xs text-muted-foreground">
          {problem ? (
            <span role="alert" className="text-destructive">
              {problem}
            </span>
          ) : (
            <>
              {source.kind !== "calendar" && (
                <Sparkles className="mt-px size-3.5 flex-none" aria-hidden />
              )}
              {source.kind === "calendar"
                ? t("Read from the calendar. Nothing is added until you confirm.")
                : t(
                    "The assistant read the guide. Nothing is added until you confirm.",
                  )}
            </>
          )}
        </p>
        <div className="ml-auto flex gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={count === 0}>
            {tn(count, "Add {count} item", "Add {count} items")}
          </button>
        </div>
      </div>
    </form>
  );
}

/** One thing found: ticked or not, what it is, when, and its day to check. */
function ImportRowView({
  row,
  year,
  onChoose,
}: {
  row: ImportRow;
  year: Year;
  onChoose: (choice: RowChoice) => void;
}) {
  const [picking, setPicking] = useState(false);
  const Icon = ROW_ICONS[row.kind];
  const dated = row.tab !== "topics";
  const when =
    row.tab === "topics"
      ? row.lecture
        ? lectureLabel(row.lecture)
        : ""
      : row.unsure && row.when
        ? row.when
        : row.on
          ? dayText(row.on, row.time)
          : row.when || t("No day given");
  const detail =
    row.tab === "deadlines"
      ? row.weight
      : row.tab === "readings"
        ? row.pages > 0
          ? tn(row.pages, "{count} page", "{count} pages")
          : ""
        : row.where;
  return (
    <li className={cn("import-row", row.known && "opacity-70")}>
      <input
        type="checkbox"
        checked={row.include}
        disabled={dated && !row.on}
        onChange={(event) => onChoose({ include: event.target.checked })}
        aria-label={row.title}
        className="size-4 accent-[var(--primary)]"
      />
      <span className="grid size-7 flex-none place-items-center rounded-md bg-muted">
        <Icon className="size-3.5 text-muted-foreground" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px]" title={row.title}>
          {row.title}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {row.known ? t("Already in the course") : when}
        </span>
      </span>
      <span className="import-detail truncate text-xs text-muted-foreground">
        {detail}
      </span>
      <span className="flex justify-end">
        {dated && (row.unsure || !row.on) ? (
          picking || !row.on ? (
            <DateField
              aria-label={t("Day of {title}", { title: row.title })}
              value={row.on}
              min={year.starts}
              max={year.ends}
              placeholder={t("Pick a day")}
              autoOpen={picking}
              onChange={(day) => {
                if (isDay(day)) onChoose({ on: day, include: true });
              }}
              className="h-7 w-[8.5rem] rounded-md border bg-background px-2 text-xs"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="h-6 rounded-full bg-warning/15 px-2 text-2xs font-medium whitespace-nowrap text-warning hover:bg-warning/25"
            >
              {t("Check date")}
            </button>
          )
        ) : null}
      </span>
    </li>
  );
}
