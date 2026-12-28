import { useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarSync,
  Check,
  ChevronRight,
  FileText,
  LayoutTemplate,
  LoaderCircle,
  PencilLine,
  Plus,
  type LucideIcon,
} from "lucide-react";
import {
  BUTTON,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { degreeChoices, OTHER, yearChoices } from "@/lib/degrees";
import { COURSE_COLORS } from "@/lib/find-courses";
import { courseColor } from "@/lib/labels";
import { platformName } from "@/lib/platform";
import {
  courseFiles,
  firstStudies,
  nameOf,
  todayIn,
  yearFiles,
  yearNameOf,
  yearOf,
  type SetUpCourses,
  type SetupNext,
  type Studies,
} from "@/lib/setup";
import {
  foundHint,
  foundText,
  foundTitle,
  periodChoices,
  useFindCourses,
  type FindCourses,
} from "@/lib/use-find-courses";
import type { CalendarFetcher } from "@/lib/use-platform";
import { dayOf, splitYear, type Year } from "@/lib/year";
import {
  DaysFields,
  Field,
  INPUT,
  PeriodRows,
  periodNames,
  spanProblem,
  SPLIT_OPTIONS,
  TEXTAREA,
  yearProblem,
} from "./Forms";
import { isCalendarLink, LINK_STEPS } from "./Platform";

/**
 * Setting up a study plan in two steps: what someone studies, and their courses, which
 * Waypoint finds in the calendar of their learning platform. The same in the browser and the
 * desktop app; the phone has its own screens (phone/PhoneSetup.tsx).
 */

/** Periods for the days of a year, split as asked. */
export const splitInto = (starts: string, ends: string, split: Studies["split"]) =>
  split === "custom" || spanProblem(starts, ends)
    ? []
    : splitYear({ starts, ends }, split, periodNames());

/** Step 1 as it opens. */
export const openStudies = () =>
  firstStudies((starts, ends) => splitInto(starts, ends, "semesters"));

/** What is still wrong with step 1, or null. */
export function studiesProblem(studies: Studies): string | null {
  if (studies.degree === OTHER && !studies.ownDegree.trim())
    return t("Fill in the name of your degree.");
  if (!nameOf(studies)) return t("Fill in what you study.");
  return yearProblem(
    yearNameOf(studies),
    studies.starts,
    studies.ends,
    studies.periods,
  );
}

/** Step 1 with other days or another split, the periods over them. */
export function changeDays(
  studies: Studies,
  change: Partial<Pick<Studies, "starts" | "ends" | "split">>,
): Studies {
  const next = { ...studies, ...change };
  return next.split === "custom"
    ? next
    : { ...next, periods: splitInto(next.starts, next.ends, next.split) };
}

/** The first files of a study plan, with its courses when step 2 gave them. */
export function setupFiles(studies: Studies, courses: SetUpCourses | null) {
  const year = yearOf(studies);
  const files = yearFiles(year);
  return courses
    ? { ...files, ...courseFiles(files, year, courses, dayOf(new Date())) }
    : files;
}

/** Makes the study plan, and opens it on what is next. */
export type CreatePlan = (
  name: string,
  files: Record<string, string>,
  next: SetupNext | null,
) => Promise<void>;

/** The two steps, one after the other, in a card or a dialog. */
export function SetupForm({
  onCreate,
  calendar,
  onSignIn,
  coursesLater = false,
  links,
  children,
}: {
  onCreate: CreatePlan;
  calendar?: CalendarFetcher;
  /** Signs in, which reading a calendar needs: the desktop app's, while signed out. */
  onSignIn?: () => void;
  /** Only step 1: the courses come from a template that goes in next. */
  coursesLater?: boolean;
  /** At the foot of step 1, left of its button: Open folder… */
  links?: ReactNode;
  /** Under step 1: the recent study plans. */
  children?: ReactNode;
}) {
  const [studies, setStudies] = useState(openStudies);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const create = (courses: SetUpCourses | null, next: SetupNext | null) => {
    setBusy(true);
    setProblem(null);
    onCreate(nameOf(studies), setupFiles(studies, courses), next).catch(
      (error: unknown) => {
        setProblem(messageOf(error));
        setBusy(false);
      },
    );
  };
  const wrong = problem && (
    <p className="mt-3 text-xs text-destructive" role="alert">
      {problem}
    </p>
  );

  return (
    <>
      {!coursesLater && <Steps at={step} />}
      {step === 0 ? (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const missing = studiesProblem(studies);
              if (missing) return setProblem(missing);
              if (coursesLater) return create(null, null);
              setProblem(null);
              setStep(1);
            }}
          >
            <StudiesFields studies={studies} onChange={setStudies} />
            {wrong}
            <div className="mt-5 flex items-center gap-2">
              <div className="min-w-0 flex-1">{links}</div>
              <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>
                {coursesLater ? t("Create") : t("Add your courses")}
              </button>
            </div>
          </form>
          {children}
        </>
      ) : (
        <>
          <CoursesStep
            // Other days or another year look for the courses anew.
            key={JSON.stringify(yearOf(studies))}
            year={yearOf(studies)}
            calendar={calendar}
            onSignIn={onSignIn}
            busy={busy}
            onBack={() => {
              setProblem(null);
              setStep(0);
            }}
            onAdd={(courses) => create(courses, "left")}
            onOther={(next) => create(null, next)}
            onLater={() => create(null, null)}
          />
          {wrong}
        </>
      )}
    </>
  );
}

/** Which step it is, of the two. */
function Steps({ at }: { at: number }) {
  return (
    <ol className="mb-5 flex items-center gap-2 text-xs" aria-label={t("Steps")}>
      {[t("Your studies"), t("Your courses")].map((step, n) => (
        <li
          key={step}
          className={cn("flex items-center gap-2", n > 0 && "flex-1")}
          aria-current={n === at ? "step" : undefined}
        >
          {n > 0 && (
            <span
              className={cn(
                "h-px flex-1",
                n <= at ? "bg-[var(--primary-fill)]" : "bg-border",
              )}
            />
          )}
          <span
            className={cn(
              "grid size-5 flex-none place-items-center rounded-full text-2xs font-semibold tabular-nums",
              n < at
                ? "bg-[var(--primary-fill)] text-white dark:text-black"
                : n === at
                  ? "bg-tint-soft text-tint-foreground ring-1 ring-tint-edge"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {n < at ? <Check className="size-3" strokeWidth={3} aria-hidden /> : n + 1}
          </span>
          <span className={cn(n === at ? "font-semibold" : "text-muted-foreground")}>
            {step}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Head({ title, text }: { title: string; text?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {text && (
        <p className="mt-1 text-[13px] leading-[19px] text-muted-foreground">{text}</p>
      )}
    </div>
  );
}

const TRIGGER =
  "h-8 w-full rounded-md border bg-background px-2.5 text-[13px] outline-none focus:border-ring";
/** The degrees and years show without scrolling, where the window has the room. */
const LONG_LIST = 640;

/** Step 1: degree, subject, year and its days. */
function StudiesFields({
  studies,
  onChange,
}: {
  studies: Studies;
  onChange: (studies: Studies) => void;
}) {
  const set = (change: Partial<Studies>) => onChange({ ...studies, ...change });
  const [periodsOpen, setPeriodsOpen] = useState(false);
  const subject = useRef<HTMLInputElement>(null);
  const daysFine = !spanProblem(studies.starts, studies.ends);
  return (
    <>
      <Head title={t("What do you study?")} />
      <div className="grid grid-cols-2 items-start gap-3 max-[480px]:grid-cols-1">
        <Field label={t("Degree")}>
          <Select
            aria-label={t("Degree")}
            value={studies.degree}
            placeholder={t("Choose your degree")}
            onChange={(degree) => {
              set({ degree });
              if (degree !== OTHER) setTimeout(() => subject.current?.focus());
            }}
            options={degreeChoices()}
            className={TRIGGER}
            listHeight={LONG_LIST}
          />
          {studies.degree === OTHER && (
            <input
              autoFocus
              className={cn(INPUT, "mt-2")}
              value={studies.ownDegree}
              maxLength={60}
              onChange={(event) => set({ ownDegree: event.target.value })}
              placeholder={t("Such as Pre-master")}
              aria-label={t("Name of your degree")}
            />
          )}
        </Field>
        <Field label={t("Subject")}>
          <input
            ref={subject}
            className={INPUT}
            value={studies.subject}
            maxLength={80}
            onChange={(event) => set({ subject: event.target.value })}
            placeholder={t("Such as Psychology")}
          />
        </Field>
        <Field label={t("Year")}>
          <Select
            aria-label={t("Year")}
            value={studies.year}
            onChange={(year) => set({ year })}
            options={yearChoices(studies.degree, studies.year)}
            className={TRIGGER}
            listHeight={LONG_LIST}
          />
          {studies.year === OTHER && (
            <input
              autoFocus
              className={cn(INPUT, "mt-2")}
              value={studies.ownYear}
              maxLength={80}
              onChange={(event) => set({ ownYear: event.target.value })}
              placeholder={t("Such as Exchange year")}
              aria-label={t("Name of the year")}
            />
          )}
        </Field>
        <Field label={t("Split into")}>
          <Select
            aria-label={t("Split into")}
            value={studies.split}
            onChange={(split) => onChange(changeDays(studies, { split }))}
            options={splitChoices(studies.split)}
            className={TRIGGER}
          />
        </Field>
      </div>
      <div className="mt-3">
        <DaysFields
          starts={studies.starts}
          ends={studies.ends}
          onChange={(days) => onChange(changeDays(studies, days))}
        />
      </div>
      {periodsOpen && studies.periods.length > 0 && (
        <div className="mt-3">
          <PeriodRows
            periods={studies.periods.map((period) => ({ ...period, was: null }))}
            onChange={(periods) =>
              set({ periods, split: periods.length === 0 ? "none" : "custom" })
            }
          />
        </div>
      )}
      {daysFine && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-muted/70 px-3 py-2 text-xs">
          <CalendarCheck
            className="size-3.5 flex-none text-tint-foreground"
            aria-hidden
          />
          <span className="min-w-0 flex-1">
            {todayIn(yearOf(studies), dayOf(new Date()))}
          </span>
          {!periodsOpen && studies.periods.length > 0 && (
            <button
              type="button"
              className="flex-none font-medium text-tint-foreground hover:underline"
              onClick={() => setPeriodsOpen(true)}
            >
              {t("Change periods…")}
            </button>
          )}
        </p>
      )}
    </>
  );
}

/** The splits, and Your own once a period was changed. */
export const splitChoices = (split: Studies["split"]) => [
  ...SPLIT_OPTIONS(),
  ...(split === "custom" ? [{ value: "custom" as const, label: t("Your own") }] : []),
];

/** The ways to add courses beside the learning platform. */
export const otherWays = (): Array<{
  id: "import" | "template" | "type";
  icon: LucideIcon;
  name: string;
  text: string;
  tag?: string;
}> => [
  {
    id: "import",
    icon: FileText,
    name: t("Read my course guides"),
    text: t("Drop a PDF or paste a link, and check what it found."),
    tag: t("Plus and Pro"),
  },
  {
    id: "template",
    icon: LayoutTemplate,
    name: t("Use my teacher's template"),
    text: t("Paste the link you were given."),
  },
  {
    id: "type",
    icon: PencilLine,
    name: t("Type my courses"),
    text: t("One name per line. Add their deadlines later."),
  },
];

/** Step 2: the courses, from the learning platform or another way. */
export function CoursesStep({
  year,
  calendar,
  link,
  onSignIn,
  busy = false,
  onBack,
  onAdd,
  onOther,
  onLater,
}: {
  year: Year;
  calendar?: CalendarFetcher;
  /** The calendar link the study plan has already. */
  link?: string;
  onSignIn?: () => void;
  /** The study plan is being made. */
  busy?: boolean;
  /** Back to step 1; none in a study plan that exists. */
  onBack?: () => void;
  onAdd: (courses: SetUpCourses) => void;
  onOther: (way: "import" | "template") => void;
  onLater?: () => void;
}) {
  const find = useFindCourses({ year, calendar, link });
  const { stage } = find;
  const back = stage.kind === "ways" ? onBack : find.back;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        if (stage.kind === "ways") {
          if (isCalendarLink(find.link)) void find.find();
        } else if (find.count > 0) onAdd(find.result());
      }}
    >
      {stage.kind === "ways" ? (
        <>
          <Head
            title={t("Where are your courses?")}
            text={
              calendar || onSignIn
                ? t(
                    "The calendar of your university's learning platform has your courses and deadlines. Connect it once, and Waypoint keeps up when they change.",
                  )
                : undefined
            }
          />
          {(calendar || onSignIn) && (
            <ConnectPlatform find={find} onSignIn={calendar ? undefined : onSignIn} />
          )}
          <ul className="mt-3 divide-y overflow-hidden rounded-xl border">
            {otherWays().map(({ id, icon: Icon, name, text, tag }) => (
              <li key={id}>
                <button
                  type="button"
                  disabled={busy}
                  className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-muted/60"
                  onClick={() => (id === "type" ? find.type() : onOther(id))}
                >
                  <Icon
                    className="size-4 flex-none text-muted-foreground"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium">
                      {name}
                      {tag && (
                        <span className="ml-2 rounded bg-tint-soft px-1.5 py-0.5 text-2xs font-semibold text-tint-foreground">
                          {tag}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">{text}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : stage.kind === "type" ? (
        <>
          <Head
            title={t("Type your courses")}
            text={t("One name per line. You can change everything later.")}
          />
          <textarea
            autoFocus
            rows={7}
            className={TEXTAREA}
            value={find.typed}
            onChange={(event) => find.setTyped(event.target.value)}
            placeholder={t("Statistics\nCognitive psychology\nPhilosophy of mind")}
            aria-label={t("Your courses, one name per line")}
          />
        </>
      ) : (
        <FoundCourses find={find} year={year} />
      )}
      <div className="mt-5 flex items-center gap-2">
        {back && (
          <button
            type="button"
            disabled={busy}
            className={cn(BUTTON, "inline-flex items-center gap-1.5")}
            onClick={back}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            {t("Go back")}
          </button>
        )}
        <span className="flex-1" />
        {stage.kind === "ways" ? (
          onLater && (
            <button
              type="button"
              disabled={busy}
              className="h-8 rounded-md px-3 text-[13px] text-muted-foreground hover:text-foreground"
              onClick={onLater}
            >
              {t("Do this later")}
            </button>
          )
        ) : (
          <button
            type="submit"
            className={PRIMARY_BUTTON}
            disabled={busy || find.count === 0}
          >
            {find.addLabel}
          </button>
        )}
      </div>
    </form>
  );
}

/** The learning platform's calendar link, with the steps to it on each platform. */
function ConnectPlatform({
  find,
  onSignIn,
}: {
  find: FindCourses;
  onSignIn?: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  // The link says it itself, once there is one.
  const platform = platformName(find.link) ?? chosen;
  const steps = LINK_STEPS().find(({ name }) => name === platform)?.steps;
  return (
    <div className="rounded-xl border border-tint-edge bg-tint-soft/60 p-3.5">
      <p className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold">
        <CalendarSync className="size-4 text-tint-foreground" aria-hidden />
        {t("Connect your learning platform")}
      </p>
      {onSignIn ? (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1">
            {t(
              "Waypoint reads the calendar through your Scholarkit account, which is free.",
            )}
          </span>
          <button type="button" className={BUTTON} onClick={onSignIn}>
            {t("Sign in")}
          </button>
        </div>
      ) : (
        <>
          <PlatformChips chosen={platform} onChoose={setChosen} />
          {steps && (
            <ol className="mt-3 flex list-decimal flex-col gap-1 pl-4 text-xs text-muted-foreground">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          <div className="mt-3 flex gap-2 max-[480px]:flex-col">
            <input
              className={cn(INPUT, "min-w-0 flex-1 max-[480px]:flex-none")}
              value={find.link}
              onChange={(event) => find.setLink(event.target.value)}
              placeholder={t("Paste the calendar link")}
              aria-label={t("Calendar link")}
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="submit"
              className={cn(
                PRIMARY_BUTTON,
                "inline-flex flex-none items-center justify-center gap-1.5",
              )}
              disabled={find.busy || !isCalendarLink(find.link)}
            >
              {find.busy && (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              )}
              {find.busy ? t("Looking…") : t("Find my courses")}
            </button>
          </div>
          {find.problem && (
            <p className="mt-2 text-xs text-destructive" role="alert">
              {find.problem}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function PlatformChips({
  chosen,
  onChoose,
}: {
  chosen: string | null;
  onChoose: (name: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap gap-1.5"
      role="group"
      aria-label={t("Learning platform")}
    >
      {LINK_STEPS().map(({ name }) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === chosen}
          onClick={() => onChoose(name)}
          className={cn(
            "inline-flex h-7 items-center rounded-full border bg-background px-3 text-xs font-medium",
            name === chosen
              ? "border-tint-edge text-tint-foreground ring-1 ring-tint-edge"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** What the calendar gave, to check before anything is added. */
function FoundCourses({ find, year }: { find: FindCourses; year: Year }) {
  if (find.stage.kind !== "found") return null;
  const { rows, platform } = find.stage;
  let color = 0;
  return (
    <>
      <Head title={foundTitle(find)} text={foundHint(platform, rows)} />
      <ul className="divide-y rounded-xl border">
        {rows.map((row) => {
          const { value, options, of } = periodChoices(year, row);
          const name = row.title || t("New course");
          return (
            <li key={row.id} className="flex items-center gap-2.5 px-3 py-2">
              <input
                type="checkbox"
                checked={row.on}
                onChange={(event) => find.change(row.id, { on: event.target.checked })}
                aria-label={t("Add {name}", { name })}
                className="size-4 flex-none accent-[var(--primary-fill)]"
              />
              <span
                className="size-2.5 flex-none rounded-full"
                style={{
                  background: row.on
                    ? courseColor(COURSE_COLORS[color++ % COURSE_COLORS.length])
                    : "var(--border)",
                }}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <input
                  autoFocus={!row.found}
                  value={row.title}
                  maxLength={120}
                  onChange={(event) =>
                    find.change(row.id, { title: event.target.value })
                  }
                  placeholder={t("Name of the course")}
                  aria-label={t("Name of the course")}
                  className={cn(
                    "-ml-1.5 h-6 w-full rounded border border-transparent bg-transparent px-1.5 text-[13px] font-medium outline-none hover:border-border focus:border-ring",
                    !row.on && "text-muted-foreground",
                  )}
                />
                <span className="ml-px block truncate text-xs text-muted-foreground">
                  {row.found ? foundText(row.found) : t("Not in the calendar")}
                </span>
              </span>
              {row.on && year.periods.length > 0 && (
                <Select
                  value={value}
                  onChange={(next) => find.change(row.id, { periods: of(next) })}
                  aria-label={t("When {name} runs", { name })}
                  className="h-7 w-32 flex-none rounded-md border bg-background px-2 text-xs outline-none focus:border-ring"
                  options={options}
                />
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="mt-2.5 inline-flex h-7 items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground hover:text-foreground"
        onClick={find.addRow}
      >
        <Plus className="size-3.5" aria-hidden />
        {t("Add a course that isn't here")}
      </button>
    </>
  );
}
