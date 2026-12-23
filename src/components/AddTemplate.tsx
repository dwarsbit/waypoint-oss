import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  FileUp,
  Info,
  Link2,
  RefreshCw,
} from "lucide-react";
import { unzipSync, strFromU8 } from "fflate";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, t, tn } from "@scholarkit/i18n";
import {
  addTemplate,
  defaultPeriods,
  electiveOf,
  matchCourse,
  readTemplateInfo,
  shiftDay,
  templateAddress,
  templateYears,
  TEMPLATE_FILE,
  type Added,
  type CourseChoice,
  type YearPlan,
} from "@scholarkit/degree/template";
import { courseColor, shortDay } from "@/lib/labels";
import type { TemplateSource } from "@/lib/server";
import type { TemplateNews } from "@/lib/use-templates";
import {
  coursesOf,
  type Course,
  type Day,
  type TemplateRef,
  type Year,
} from "@/lib/year";
import { Field, INPUT } from "./Forms";
import { Mark } from "./Mark";
import { PrimerMark } from "./PrimerMark";

const HEADING = "text-xs font-medium text-muted-foreground";
const PILL = "inline-flex h-5 items-center rounded-[5px] px-1.5 text-2xs font-semibold";

/** A template to add: its files, and what its page says about it. */
export interface OpenedTemplate {
  /** What the courses remember it by: its address on scholark.it, or the file's name. */
  source: string;
  version: number;
  name: string;
  for: string;
  /** The teacher's name, or their username for a file. */
  by: string;
  files: Record<string, string>;
  /** Whether the courses can follow its changes: only one from its address can. */
  follows: boolean;
  /** The cards of its Primer deck: 0 for none. */
  cards: number;
}

/** A template from a .zip: its files, from the folder that holds template.md. */
export function templateFromZip(name: string, bytes: Uint8Array): OpenedTemplate {
  const entries = unzipSync(bytes);
  const info = Object.keys(entries).find(
    (path) => path === TEMPLATE_FILE || path.endsWith(`/${TEMPLATE_FILE}`),
  );
  if (!info) throw new Error(t("This file isn't a study plan template."));
  const root = info.slice(0, -TEMPLATE_FILE.length);
  const files: Record<string, string> = {};
  for (const [path, data] of Object.entries(entries)) {
    if (!path.startsWith(root) || !/\.md$/i.test(path)) continue;
    files[path.slice(root.length)] = strFromU8(data);
  }
  const read = readTemplateInfo(files[TEMPLATE_FILE]);
  if (!read) throw new Error(t("This file isn't a study plan template."));
  return {
    source: name,
    version: read.version,
    name: read.name || name.replace(/\.zip$/i, ""),
    for: read.for,
    by: read.by,
    files,
    follows: false,
    cards: 0,
  };
}

/** The template's courses that are electives, by group, and the others. */
function split(courses: Course[]) {
  const core: Course[] = [];
  const groups = new Map<string, Course[]>();
  for (const course of courses) {
    const group = electiveOf(course);
    if (!group) core.push(course);
    else groups.set(group, [...(groups.get(group) ?? []), course]);
  }
  return { core, groups };
}

const countsOf = (course: Course) => ({
  deadlines: course.deadlines.length,
  readings: course.items.filter((one) => one.kind === "reading").length,
  lectures: course.items.filter((one) => one.kind === "lecture").length,
  topics: course.topics.length,
});

function holdsLine(counts: ReturnType<typeof countsOf>) {
  return formatList(
    [
      counts.deadlines
        ? tn(counts.deadlines, "{count} deadline", "{count} deadlines")
        : "",
      counts.readings ? tn(counts.readings, "{count} reading", "{count} readings") : "",
      counts.lectures ? tn(counts.lectures, "{count} lecture", "{count} lectures") : "",
      counts.topics ? tn(counts.topics, "{count} topic", "{count} topics") : "",
    ].filter(Boolean),
  );
}

/** The student's year a template's year goes to, to start with: the one with its name, else the one it overlaps most. */
function likelyYear(from: Year, years: Year[]): string | null {
  const named = years.find(
    (one) => one.name.trim().toLowerCase() === from.name.trim().toLowerCase(),
  );
  if (named) return named.folder;
  let best: { folder: string; days: number } | null = null;
  for (const year of years) {
    const start = Math.max(Date.parse(from.starts), Date.parse(year.starts));
    const end = Math.min(Date.parse(from.ends), Date.parse(year.ends));
    const days = end - start;
    if (days > 0 && (!best || days > best.days)) best = { folder: year.folder, days };
  }
  return best?.folder ?? years.at(-1)?.folder ?? null;
}

/** The first dated entry of these courses, to show how days move. */
function firstDated(courses: Course[]): { title: string; day: Day } | null {
  const dated = courses
    .flatMap((course) => [
      ...course.items.map((one) => ({ title: one.title, day: one.on })),
      ...course.deadlines.map((one) => ({ title: one.title, day: one.due })),
    ])
    .filter((one) => one.day)
    .sort((a, b) => a.day.localeCompare(b.day));
  return dated[0] ?? null;
}

function lastDated(courses: Course[]): { title: string; day: Day } | null {
  const dated = courses
    .flatMap((course) =>
      course.deadlines.map((one) => ({ title: one.title, day: one.due })),
    )
    .filter((one) => one.day)
    .sort((a, b) => b.day.localeCompare(a.day));
  return dated[0] ?? null;
}

type Stage = "open" | "pick" | "fit" | "done";

/**
 * Add a template: open it from its link or a file, choose what to add, then fit it in: which
 * of your years each of its years goes to, and for each course whether it merges into one you
 * have, comes as a new one, or stays out. Days move to your own periods, on the same weekday.
 */
export function AddTemplateDialog({
  pages,
  years,
  planName,
  source,
  project,
  opened: startOpened,
  address: startAddress,
  onAdd,
  onReadings,
  onClose,
}: {
  pages: Record<string, string>;
  years: Year[];
  planName: string;
  /** Our server, to open a template from its link. None in the demo without a server. */
  source?: TemplateSource;
  /** The study plan in the account, for a copy of the template's Primer deck. */
  project?: string;
  /** A template opened already. */
  opened?: OpenedTemplate;
  /** A template's address to open at once, as the Add to my study plan link gives it. */
  address?: string;
  /** Writes the files. */
  onAdd: (added: Added, template: OpenedTemplate) => void;
  /** Add readings to Binder: after adding, for courses with readings. */
  onReadings?: () => void;
  onClose: () => void;
}) {
  const [opened, setOpened] = useState<OpenedTemplate | null>(startOpened ?? null);
  const [stage, setStage] = useState<Stage>(startOpened ? "pick" : "open");
  const [link, setLink] = useState(startAddress ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const [deck, setDeck] = useState<{ name: string; cards: number } | "busy" | null>(
    null,
  );

  async function copyDeck() {
    const address = opened && templateAddress(opened.source);
    if (!address || !source) return;
    setDeck("busy");
    setProblem(null);
    try {
      setDeck(await source.deck(address, project ?? null));
    } catch (error) {
      setDeck(null);
      setProblem(messageOf(error));
    }
  }

  async function open(value: string) {
    const address = templateAddress(value.trim());
    if (!address || !source) {
      setProblem(t("Paste the template's link, such as scholark.it/@name/course."));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const got = await source.get(address);
      const template: OpenedTemplate = {
        source: got.source,
        version: got.version,
        name: got.name,
        for: got.for,
        by: got.by.name,
        files: got.files,
        follows: true,
        cards: got.cards,
      };
      startPicking(template);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function openFile(file: File) {
    setProblem(null);
    try {
      startPicking(
        templateFromZip(file.name, new Uint8Array(await file.arrayBuffer())),
      );
    } catch (error) {
      setProblem(messageOf(error));
    }
  }

  const tyears = useMemo(() => (opened ? templateYears(opened.files) : []), [opened]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<Record<string, string | null>>({});
  const [periodMaps, setPeriodMaps] = useState<Record<string, Record<string, string>>>(
    {},
  );
  const [choices, setChoices] = useState<Record<string, CourseChoice>>({});
  const [follow, setFollow] = useState(true);

  function startPicking(template: OpenedTemplate) {
    const found = templateYears(template.files);
    const today = new Date().toISOString().slice(0, 10);
    // One year: all of it. Several: the year it is now, by the teacher's days, else the first.
    const now =
      found.length === 1
        ? found[0]
        : (found.find((one) => one.year.starts <= today && today <= one.year.ends) ??
          found[0]);
    const start = new Set<string>();
    if (now) for (const course of split(now.courses).core) start.add(course.path);
    setOpened(template);
    setPicked(start);
    setStage("pick");
  }

  // The address from the page's link opens at once.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !startAddress || startOpened || !source) return;
    asked.current = true;
    void open(startAddress);
    // Once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each picked template year, with where it goes, its periods and its courses.
  const fits = tyears
    .map(({ year, courses }) => {
      const chosen = courses.filter((one) => picked.has(one.path));
      const to =
        year.folder in targets ? targets[year.folder]! : likelyYear(year, years);
      const studentYear = to ? (years.find((one) => one.folder === to) ?? null) : null;
      const periods = studentYear
        ? { ...defaultPeriods(year, studentYear), ...periodMaps[year.folder] }
        : {};
      const own = studentYear ? coursesOf(pages, studentYear.folder) : [];
      return { year, chosen, to, studentYear, periods, own };
    })
    .filter((one) => one.chosen.length > 0);

  const choiceOf = (fit: (typeof fits)[number], course: Course): CourseChoice => {
    const given = choices[course.path];
    const match = matchCourse(course, fit.own);
    if (given && !(given.action === "merge" && !match)) return given;
    return match ? { action: "merge", into: match.path } : { action: "new" };
  };

  const chosenCourses = fits.flatMap((one) => one.chosen);
  const total = chosenCourses.map(countsOf).reduce(
    (sum, one) => ({
      deadlines: sum.deadlines + one.deadlines,
      readings: sum.readings + one.readings,
      lectures: sum.lectures + one.lectures,
      topics: sum.topics + one.topics,
    }),
    { deadlines: 0, readings: 0, lectures: 0, topics: 0 },
  );
  const target =
    fits.length === 1 ? (fits[0]!.studentYear?.name ?? fits[0]!.year.name) : planName;

  function add() {
    if (!opened) return;
    const plan: YearPlan[] = fits.map((fit) => ({
      from: fit.year.folder,
      to: fit.to,
      periods: fit.studentYear ? fit.periods : {},
      courses: Object.fromEntries(
        fit.chosen.map((course) => [course.path, choiceOf(fit, course)]),
      ),
    }));
    const result = addTemplate(opened.files, pages, {
      source: opened.source,
      version: opened.version,
      years: plan,
      updates: opened.follows && follow,
    });
    onAdd(result, opened);
    setAdded(result);
    setStage("done");
  }

  const steps = (
    <span className="ml-auto mr-8 hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
      <StepDot n={1} on={stage === "pick"} label={t("Choose what to add")} />
      <span aria-hidden>·</span>
      <StepDot n={2} on={stage === "fit"} label={t("Fit it in")} />
    </span>
  );

  if (stage === "open")
    return (
      <Dialog title={t("Add a template")} onClose={onClose}>
        <form
          className="mt-3 w-[440px] max-w-full space-y-3 text-[13px]"
          onSubmit={(event) => {
            event.preventDefault();
            void open(link);
          }}
        >
          <p className="text-muted-foreground">
            {t(
              "A teacher's study plan, year or course, to add to yours. Days move to your own periods.",
            )}
          </p>
          {source && (
            <Field label={t("Link to the template")}>
              <span className="flex gap-2">
                <span
                  className={cn(
                    INPUT,
                    "flex items-center gap-1.5 focus-within:border-ring",
                  )}
                >
                  <Link2
                    className="size-3.5 flex-none text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    className="min-w-0 flex-1 bg-transparent outline-none"
                    value={link}
                    autoFocus
                    placeholder="scholark.it/@name/course"
                    onChange={(event) => setLink(event.target.value)}
                  />
                </span>
                <button
                  type="submit"
                  className={PRIMARY_BUTTON}
                  disabled={busy || !link.trim()}
                >
                  {busy ? t("Opening…") : t("Open")}
                </button>
              </span>
            </Field>
          )}
          <label
            className={cn(BUTTON, "inline-flex cursor-pointer items-center gap-1.5")}
          >
            <FileUp className="size-3.5" aria-hidden />
            {t("Choose a template file…")}
            <input
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void openFile(file);
              }}
            />
          </label>
          {problem && <p className="text-xs text-destructive">{problem}</p>}
        </form>
      </Dialog>
    );

  if (stage === "done" && added && opened)
    return (
      <Dialog title={t("The template is added")} onClose={onClose}>
        <div className="mt-3 w-[440px] max-w-full space-y-3 text-[13px]">
          <p>
            {formatList(
              [
                added.courses.length
                  ? tn(
                      added.courses.length,
                      "{count} new course",
                      "{count} new courses",
                    )
                  : "",
                added.merged.length
                  ? tn(
                      added.merged.length,
                      "{count} course you had, filled in",
                      "{count} courses you had, filled in",
                    )
                  : "",
              ].filter(Boolean),
            )}
            {". "}
            {t("Nothing you wrote was changed.")}
          </p>
          {added.checks.length > 0 && (
            <div className="rounded-lg border border-tint-edge bg-tint-soft px-3 py-2">
              <p className="font-medium">{t("Check these days")}</p>
              <p className="text-xs text-muted-foreground">
                {t(
                  "They fall after the end of your period, so they are on its last week for now.",
                )}
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {added.checks.map((one) => (
                  <li key={one.course}>
                    {one.course}: {formatList(one.titles)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {opened.follows && follow && (
            <p className="flex gap-2 text-xs text-muted-foreground">
              <RefreshCw className="mt-0.5 size-3.5 flex-none" aria-hidden />
              {t(
                "When the teacher changes the template, your copy follows, marked as changed.",
              )}
            </p>
          )}
          {opened.cards > 0 && opened.follows && source && (
            <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2">
              <PrimerMark className="size-4 flex-none" />
              <span className="min-w-0 flex-1">
                {deck && deck !== "busy"
                  ? tn(
                      deck.cards,
                      "{name} is in Primer now, with {count} card.",
                      "{name} is in Primer now, with {count} cards.",
                      { name: deck.name },
                    )
                  : tn(
                      opened.cards,
                      "The template comes with a Primer deck of {count} card.",
                      "The template comes with a Primer deck of {count} cards.",
                    )}
              </span>
              {(!deck || deck === "busy") && (
                <button
                  type="button"
                  className={BUTTON}
                  disabled={deck === "busy"}
                  onClick={() => void copyDeck()}
                >
                  {deck === "busy" ? t("Adding…") : t("Add to Primer")}
                </button>
              )}
            </div>
          )}
          {problem && <p className="text-xs text-destructive">{problem}</p>}
          <div className="flex justify-end gap-2 pt-1">
            {onReadings && total.readings > 0 && (
              <button type="button" className={BUTTON} onClick={onReadings}>
                {t("Add readings to Binder")}
              </button>
            )}
            <button type="button" className={PRIMARY_BUTTON} onClick={onClose}>
              {t("Done")}
            </button>
          </div>
        </div>
      </Dialog>
    );

  if (!opened) return null;

  const allCourses = tyears.flatMap((one) => one.courses);
  const toggle = (paths: string[], on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      for (const path of paths)
        if (on) next.add(path);
        else next.delete(path);
      return next;
    });

  return (
    <Dialog title={t("Add a template")} onClose={onClose} className="template-dialog">
      <div className="-mt-6 mb-3 flex h-6 items-center">{steps}</div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        {stage === "pick" ? (
          <div className="flex flex-col gap-3 text-[13px]">
            <div className="flex gap-3 rounded-lg border px-3 py-2.5">
              <Mark className="mt-0.5 size-5 flex-none" />
              <div className="min-w-0">
                <p className="font-medium">{opened.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    opened.by,
                    tn(tyears.length, "{count} year", "{count} years"),
                    tn(allCourses.length, "{count} course", "{count} courses"),
                    t("Version {version}", { version: opened.version }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
            {opened.for && <p className="text-muted-foreground">{opened.for}</p>}
            <p className="text-xs text-muted-foreground">
              {t(
                "A template is a whole study plan, a year or one course. Add all of it, or only what you need now: you can add more later from the same link.",
              )}
            </p>
            <p className="mt-auto flex gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 flex-none" aria-hidden />
              {t("Electives are left out until you pick them.")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-[13px]">
            {fits.map((fit) => (
              <div key={fit.year.folder} className="space-y-2">
                <Field
                  label={t("The template's {year} goes to", { year: fit.year.name })}
                >
                  <Select
                    value={fit.to ?? ""}
                    onChange={(value) =>
                      setTargets((current) => ({
                        ...current,
                        [fit.year.folder]: value || null,
                      }))
                    }
                    aria-label={t("The template's {year} goes to", {
                      year: fit.year.name,
                    })}
                    className="w-full"
                    options={[
                      ...years.map((one) => ({ value: one.folder, label: one.name })),
                      {
                        value: "",
                        label: t("A new year: {year}", { year: fit.year.name }),
                      },
                    ]}
                  />
                </Field>
                {fit.studentYear && fit.year.periods.length > 0 && (
                  <div>
                    <p className={HEADING}>{t("Periods")}</p>
                    <ul className="mt-1 space-y-1">
                      {fit.year.periods.map((period) => (
                        <li key={period.name} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate">{period.name}</span>
                          <ArrowRight
                            className="size-3.5 flex-none text-muted-foreground"
                            aria-hidden
                          />
                          <Select
                            value={fit.periods[period.name] ?? ""}
                            onChange={(value) =>
                              setPeriodMaps((current) => ({
                                ...current,
                                [fit.year.folder]: {
                                  ...current[fit.year.folder],
                                  [period.name]: value,
                                },
                              }))
                            }
                            aria-label={period.name}
                            className="h-7 min-w-0 flex-1"
                            options={[
                              ...fit.studentYear!.periods.map((one) => ({
                                value: one.name,
                                label: one.name,
                              })),
                              { value: "", label: t("The whole year") },
                            ]}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
            {opened.follows && (
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={follow}
                  onChange={(event) => setFollow(event.target.checked)}
                  className="mt-0.5 size-4 flex-none accent-[var(--primary)]"
                />
                <span>
                  <span className="block">{t("Follow the teacher's changes")}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(
                      "Your copy gets them, marked as changed. Turn it off for a course in Edit course.",
                    )}
                  </span>
                </span>
              </label>
            )}
          </div>
        )}

        <div className="min-w-0">
          {stage === "pick" ? (
            <div className="max-h-[26rem] overflow-y-auto rounded-lg border">
              {tyears.map(({ year, courses }) => {
                const { core, groups } = split(courses);
                const inYear = courses.filter((one) => picked.has(one.path)).length;
                return (
                  <div key={year.folder} className="border-b last:border-b-0">
                    <label className="flex h-8 items-center gap-2.5 bg-muted/50 px-3 text-[13px] font-medium">
                      <input
                        type="checkbox"
                        checked={
                          core.length > 0 && core.every((one) => picked.has(one.path))
                        }
                        onChange={(event) =>
                          toggle(
                            core.map((one) => one.path),
                            event.target.checked,
                          )
                        }
                        aria-label={year.name}
                        className="size-4 flex-none accent-[var(--primary)]"
                      />
                      <span className="flex-1 truncate">{year.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {t("{count} of {total}", {
                          count: inYear,
                          total: courses.length,
                        })}
                      </span>
                    </label>
                    <CourseRows courses={core} picked={picked} toggle={toggle} />
                    {[...groups].map(([group, list]) => (
                      <div key={group}>
                        <p className="flex h-7 items-center bg-muted/30 px-3 pl-8 text-xs font-medium text-muted-foreground">
                          {t("Electives: {group}", { group })}
                        </p>
                        <CourseRows courses={list} picked={picked} toggle={toggle} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {fits.map((fit) => {
                const shift = fit.studentYear
                  ? { from: fit.year, to: fit.studentYear, periods: fit.periods }
                  : null;
                const first = firstDated(fit.chosen);
                const last = lastDated(fit.chosen);
                const examples = shift
                  ? [first, last]
                      .filter((one): one is { title: string; day: Day } => Boolean(one))
                      .filter(
                        (one, i, all) =>
                          all.findIndex((x) => x.title === one.title) === i,
                      )
                      .map((one) => ({ ...one, to: shiftDay(one.day, shift).day }))
                  : [];
                const moves = examples.some((one) => one.to !== one.day);
                return (
                  <div key={fit.year.folder} className="space-y-2">
                    {shift && (
                      <div className="flex gap-3 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]">
                        <CalendarClock
                          className="mt-0.5 size-4 flex-none text-tint-foreground"
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <p>
                            {moves
                              ? t(
                                  "The template's dates move to your {year}, on the same weekdays.",
                                  { year: fit.studentYear!.name },
                                )
                              : t(
                                  "Your {year} has the template's days: dates stay as they are.",
                                  {
                                    year: fit.studentYear!.name,
                                  },
                                )}
                          </p>
                          {moves && (
                            <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                              {examples.map((one) => (
                                <span
                                  key={one.title}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <span className="max-w-40 truncate">{one.title}</span>
                                  <s>{shortDay(one.day)}</s>
                                  <ArrowRight className="size-3" aria-hidden />
                                  <span className="text-foreground">
                                    {shortDay(one.to)}
                                  </span>
                                </span>
                              ))}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                    <ul className="divide-y rounded-lg border">
                      {fit.chosen.map((course) => {
                        const choice = choiceOf(fit, course);
                        const match = matchCourse(course, fit.own);
                        const counts = countsOf(course);
                        return (
                          <li
                            key={course.path}
                            className="flex items-start gap-3 px-3 py-2.5"
                          >
                            <span
                              className="mt-1.5 size-2 flex-none rounded-full"
                              style={{ background: courseColor(course.color) }}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-medium">
                                {course.title}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {choice.action === "merge"
                                  ? t(
                                      "Already in your {year}. Keeps everything you wrote, fills in what's missing and adds the rest.",
                                      { year: fit.studentYear?.name ?? "" },
                                    )
                                  : choice.action === "new"
                                    ? t("Adds {what}.", {
                                        what: holdsLine(counts) || t("the course"),
                                      })
                                    : t("Left out.")}
                              </span>
                            </span>
                            <span
                              className="flex flex-none rounded-md border p-0.5"
                              role="radiogroup"
                            >
                              {(
                                [
                                  ...(match ? [["merge", t("Merge")] as const] : []),
                                  ["new", t("Add as new")] as const,
                                  ["skip", t("Skip")] as const,
                                ] as const
                              ).map(([action, label]) => (
                                <button
                                  key={action}
                                  type="button"
                                  role="radio"
                                  aria-checked={choice.action === action}
                                  onClick={() =>
                                    setChoices((current) => ({
                                      ...current,
                                      [course.path]:
                                        action === "merge"
                                          ? { action, into: match!.path }
                                          : { action },
                                    }))
                                  }
                                  className={cn(
                                    "h-6 rounded-[5px] px-2 text-xs",
                                    choice.action === action
                                      ? "bg-muted font-medium text-foreground"
                                      : "text-muted-foreground hover:text-foreground",
                                  )}
                                >
                                  {label}
                                </button>
                              ))}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {problem && <p className="mt-3 text-xs text-destructive">{problem}</p>}
      <div className="mt-4 flex items-center gap-2 border-t pt-3">
        <p className="flex-1 text-xs text-muted-foreground">
          {stage === "pick"
            ? chosenCourses.length > 0
              ? `${tn(chosenCourses.length, "{count} course", "{count} courses")}: ${holdsLine(total)}`
              : t("Choose the courses to add.")
            : t("Nothing you wrote is changed or removed.")}
        </p>
        {stage === "pick" ? (
          <>
            <button type="button" className={BUTTON} onClick={onClose}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className={PRIMARY_BUTTON}
              disabled={chosenCourses.length === 0}
              onClick={() => setStage("fit")}
            >
              {t("Next")}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={BUTTON} onClick={() => setStage("pick")}>
              {t("Go back")}
            </button>
            <button type="button" className={PRIMARY_BUTTON} onClick={add}>
              {t("Add to {target}", { target })}
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}

function StepDot({ n, on, label }: { n: number; on: boolean; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", on && "text-foreground")}>
      <span
        className={cn(
          "grid size-4 place-items-center rounded-full text-2xs font-semibold",
          on ? "bg-primary-fill text-primary-foreground" : "bg-muted",
        )}
      >
        {n}
      </span>
      {label}
    </span>
  );
}

function CourseRows({
  courses,
  picked,
  toggle,
}: {
  courses: Course[];
  picked: Set<string>;
  toggle: (paths: string[], on: boolean) => void;
}) {
  return (
    <ul>
      {courses.map((course) => (
        <li key={course.path}>
          <label
            className={cn(
              "flex items-center gap-2.5 px-3 py-2 pl-8 text-[13px]",
              !picked.has(course.path) && "text-muted-foreground",
            )}
          >
            <input
              type="checkbox"
              checked={picked.has(course.path)}
              onChange={(event) => toggle([course.path], event.target.checked)}
              aria-label={course.title}
              className="size-4 flex-none accent-[var(--primary)]"
            />
            <span
              className="size-2 flex-none rounded-full"
              style={{ background: courseColor(course.color) }}
            />
            <span className="min-w-0 flex-1 truncate">{course.title}</span>
            {course.periods && (
              <span className="flex-none text-xs text-muted-foreground">
                {course.periods.from === course.periods.to
                  ? course.periods.from
                  : t("{from} to {to}", { ...course.periods })}
              </span>
            )}
            {course.credits !== null && (
              <span className="w-20 flex-none text-right text-xs text-muted-foreground">
                {t("{count} credits", { count: course.credits })}
              </span>
            )}
          </label>
        </li>
      ))}
    </ul>
  );
}

/** What the teacher changed on an entry, until it is seen. */
export function TemplateMark({
  template,
  quiz,
}: {
  template?: TemplateRef | null;
  /** The quiz it is, for one a teacher gave in Primer. */
  quiz?: string;
}) {
  const change = template?.change;
  if (!change) return null;
  if (change.kind === "removed")
    return (
      <span
        className={cn(PILL, "flex-none bg-destructive/10 text-destructive")}
        title={
          quiz
            ? t("Your teacher took this back. Waypoint keeps it until you delete it.")
            : t(
                "Your teacher took it out of the template. Waypoint keeps it until you delete it.",
              )
        }
      >
        {quiz ? t("Taken back") : t("Removed from the template")}
      </span>
    );
  return change.kind === "new" ? (
    <span className={cn(PILL, "flex-none bg-success/10 text-success")}>{t("New")}</span>
  ) : (
    <span
      className={cn(PILL, "flex-none bg-warning/10 text-warning")}
      title={t("Your teacher moved it from {day}.", { day: shortDay(change.from) })}
    >
      {t("Moved")}
    </span>
  );
}

/**
 * What teachers changed in templates that isn't seen yet, over Deadlines and the Tracker:
 * "Anna Jansen changed Cognitive neuroscience: 2 new, 1 moved." Mark as seen takes the marks off.
 */
export function TemplateBanner({
  courses,
  news,
  onSeen,
}: {
  courses: Course[];
  news: Map<string, TemplateNews>;
  onSeen: () => void;
}) {
  const counts = { added: 0, moved: 0, removed: 0 };
  const sources = new Set<string>();
  // Quizzes and assignments come from the teacher's class in Primer, not from a new version of the template.
  let quizzesOnly = true;
  for (const course of courses)
    for (const entry of [...course.deadlines, ...course.items, ...course.topics]) {
      const change = entry.template?.change;
      if (!change || (change.kind === "removed" && change.seen)) continue;
      if (!("quiz" in entry && entry.quiz)) quizzesOnly = false;
      if (course.template) sources.add(course.template.source);
      if (change.kind === "new") counts.added++;
      else if (change.kind === "moved") counts.moved++;
      else counts.removed++;
    }
  if (counts.added + counts.moved + counts.removed === 0) return null;
  const about = [...sources]
    .map((source) => news.get(source))
    .filter(Boolean) as TemplateNews[];
  const first = about[0];
  const parts = formatList(
    [
      counts.added ? t("{count} new", { count: counts.added }) : "",
      counts.moved ? t("{count} moved", { count: counts.moved }) : "",
      counts.removed ? t("{count} removed", { count: counts.removed }) : "",
    ].filter(Boolean),
  );
  const note = first?.notes[0]?.note;
  return (
    <div
      role="status"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]"
    >
      <RefreshCw
        className="mt-0.5 size-3.5 flex-none text-tint-foreground"
        aria-hidden
      />
      <span className="min-w-0 flex-1 basis-60">
        <span className="font-semibold">
          {quizzesOnly
            ? t("Work from your teachers in Primer")
            : first && about.length === 1
              ? t("{teacher} changed {template}", {
                  teacher: first.by,
                  template: first.name,
                })
              : t("Your teachers changed their templates")}
        </span>
        : {parts}. {t("What you wrote stays as it was.")}
        {note && !quizzesOnly && (
          <span className="mt-0.5 block text-muted-foreground">“{note}”</span>
        )}
      </span>
      {first && about.length === 1 && !quizzesOnly && (
        <a
          className={BUTTON + " inline-flex items-center"}
          href={first.url}
          target="_blank"
          rel="noopener"
        >
          {t("See the template")}
        </a>
      )}
      <button type="button" className={PRIMARY_BUTTON} onClick={onSeen}>
        {t("Mark as seen")}
      </button>
    </div>
  );
}
