import { DateField } from "@scholarkit/editor/components/DateField";
import { useRef, useState } from "react";
import { useUpgrade } from "@scholarkit/account-menu";
import { ServerError } from "@scholarkit/editor/lib/account";
import {
  CalendarDays,
  FileText,
  GraduationCap,
  Link2,
  ListChecks,
  LoaderCircle,
  Presentation,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  WaypointImportRequest,
  WaypointImportResponse,
  Syllabus,
} from "@scholarkit/contracts";
import {
  BUTTON,
  Dialog,
  PRIMARY_BUTTON,
  messageOf,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { toBase64 } from "@scholarkit/editor/lib/project-doc";
import { currentLanguage, formatDate, t, tn } from "@scholarkit/i18n";
import { courseColor, lectureLabel } from "@/lib/labels";
import { isCalendarFile, readCalendar } from "@/lib/ics";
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

/** How long a promise takes to settle, in whole seconds, at least one. */
async function timed<T>(promise: Promise<T>): Promise<{ value: T; seconds: number }> {
  const started = Date.now();
  const value = await promise;
  return { value, seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) };
}

/** The largest PDF the server reads. */
const MAX_PDF_BYTES = 20 * 1024 * 1024;

/** Reads a guide on the server: a PDF or a link. None where there is no account. */
export type Importer = (
  request: WaypointImportRequest,
) => Promise<WaypointImportResponse>;

/** Where the rows go: a course of the year, or a new one. */
export type ImportTarget =
  | { kind: "course"; path: string }
  | { kind: "new"; title: string; periods: CoursePeriods | null };

interface Source {
  kind: "pdf" | "link" | "calendar";
  name: string;
  /** "14 pages · read in 9 seconds". */
  detail: string;
}

type Stage =
  | { kind: "start"; problem: string | null }
  | { kind: "reading"; name: string }
  | { kind: "review"; source: Source; syllabus: Syllabus };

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
 * calendar file read here (every plan). What it found comes in tabs to tick, and nothing is
 * added until the person confirms.
 */
export function ImportDialog({
  year,
  courses,
  course: preferred,
  today,
  read,
  onAdd,
  onClose,
}: {
  year: Year;
  courses: Course[];
  /** The course to suggest when the syllabus names none of the year's. */
  course: string | null;
  today: Day;
  read?: Importer;
  onAdd: (target: ImportTarget, rows: ImportRow[]) => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>({ kind: "start", problem: null });
  const [link, setLink] = useState("");
  const [dragging, setDragging] = useState(false);
  // Whether the dialog is still open, for a reading that ends after it closed.
  const open = useRef(true);
  const file = useRef<HTMLInputElement>(null);

  const close = () => {
    open.current = false;
    onClose();
  };
  const upgrade = useUpgrade();
  const failed = (problem: string) => {
    if (open.current) setStage({ kind: "start", problem });
  };
  const signIn = t(
    "Sign in to your Scholarkit account to read a PDF or a link. Calendar files (.ics) work without one.",
  );

  const context = (): WaypointImportRequest["context"] => ({
    today,
    starts: year.starts,
    ends: year.ends,
    periods: year.periods.map(({ name, starts, ends }) => ({ name, starts, ends })),
    language: currentLanguage(),
  });

  /** Sends a guide to the server, and shows what it found. */
  const ask = async (source: WaypointImportRequest["source"], name: string) => {
    if (!read) return failed(signIn);
    setStage({ kind: "reading", name });
    try {
      const { value: answer, seconds } = await timed(
        read({ source, context: context() }),
      );
      if (!open.current) return;
      if (answer.kind === "calendar") return showCalendar(answer.text, name, "link");
      const took = tn(seconds, "read in {count} second", "read in {count} seconds");
      setStage({
        kind: "review",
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
      });
    } catch (error) {
      failed(messageOf(error));
      if (error instanceof ServerError && error.code === "plus_needed")
        upgrade?.(importOffer());
    }
  };

  const showCalendar = (text: string, name: string, from: "file" | "link") => {
    const syllabus = readCalendar(text, year);
    const found =
      syllabus.deadlines.length + syllabus.readings.length + syllabus.lectures.length;
    if (found === 0)
      return failed(
        t("The calendar has nothing between {from} and {to}.", {
          from: formatDate(dateOf(year.starts), { month: "long", day: "numeric" }),
          to: formatDate(dateOf(year.ends), { month: "long", day: "numeric" }),
        }),
      );
    setStage({
      kind: "review",
      syllabus,
      source: {
        kind: from === "link" ? "link" : "calendar",
        name,
        detail: tn(found, "Calendar, {count} event", "Calendar, {count} events"),
      },
    });
  };

  const openFile = async (chosen: File) => {
    const head = await chosen.slice(0, 200).text();
    if (isCalendarFile(chosen.name, head))
      return showCalendar(await chosen.text(), chosen.name, "file");
    if (
      !/\.pdf$/i.test(chosen.name) &&
      chosen.type !== "application/pdf" &&
      !head.startsWith("%PDF")
    )
      return failed(t("Waypoint reads PDFs and calendar files (.ics)."));
    if (chosen.size > MAX_PDF_BYTES)
      return failed(t("This PDF is larger than 20 MB. Try a link to the course page."));
    const data = toBase64(new Uint8Array(await chosen.arrayBuffer()));
    await ask({ kind: "pdf", name: chosen.name, data }, chosen.name);
  };

  const openLink = () => {
    const url = link.trim();
    if (!url) return;
    let address: URL;
    try {
      address = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    } catch {
      return failed(t("That doesn't look like a link."));
    }
    void ask({ kind: "link", url: address.href }, address.host);
  };

  return (
    <Dialog title={t("Import a syllabus")} onClose={close}>
      {stage.kind === "review" ? (
        <Review
          key={stage.source.name}
          year={year}
          courses={courses}
          preferred={preferred}
          source={stage.source}
          syllabus={stage.syllabus}
          onAdd={(target, rows) => {
            open.current = false;
            onAdd(target, rows);
          }}
          onClose={close}
        />
      ) : stage.kind === "reading" ? (
        <div className="import import-start flex flex-col items-center justify-center gap-2 py-12 text-center">
          <LoaderCircle
            className="size-5 animate-spin text-muted-foreground"
            aria-hidden
          />
          <p className="text-[13px] font-medium">
            {t("Reading {name}…", { name: stage.name })}
          </p>
          <p className="max-w-80 text-xs text-muted-foreground">
            {t(
              "The assistant reads the whole guide. This takes up to a minute or two.",
            )}
          </p>
          <button type="button" className={cn(BUTTON, "mt-2")} onClick={close}>
            {t("Cancel")}
          </button>
        </div>
      ) : (
        <div className="import import-start mt-3 space-y-3">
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
          {stage.problem && (
            <p role="alert" className="text-xs text-destructive">
              {stage.problem}
            </p>
          )}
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
        </div>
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
  source: Source;
  syllabus: Syllabus;
  onAdd: (target: ImportTarget, rows: ImportRow[]) => void;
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
          );
        }
        onAdd({ kind: "course", path: target }, rows);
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
              <span className="block text-xs text-muted-foreground">
                {source.detail}
              </span>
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
              className="w-full"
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
                    className="w-full"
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
