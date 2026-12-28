import { useId, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  CalendarSync,
  Check,
  ChevronDown,
  ChevronRight,
  PencilLine,
  Plus,
  X,
} from "lucide-react";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  ActionButton,
  CheckBox,
  Chips,
  Field,
  haptic,
  Sheet,
  useBack,
} from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { degreeChoices, OTHER, yearChoices, type Choice } from "@/lib/degrees";
import { COURSE_COLORS } from "@/lib/find-courses";
import { courseColor, dayRange } from "@/lib/labels";
import { platformName } from "@/lib/platform";
import {
  nameOf,
  todayIn,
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
  type CourseRow,
  type FindCourses,
} from "@/lib/use-find-courses";
import type { CalendarFetcher } from "@/lib/use-platform";
import { dayOf, type Split, type Year } from "@/lib/year";
import { spanProblem } from "../Forms";
import { isCalendarLink, LINK_STEPS } from "../Platform";
import {
  changeDays,
  openStudies,
  otherWays,
  splitChoices,
  studiesProblem,
} from "../Setup";

/**
 * Setting up a study plan on the phone: the two steps of components/Setup.tsx, each a screen
 * of its own, with lists that open as sheets.
 */

/** One step: back or close and how far it is at the top, the button at the foot. */
function Step({
  at,
  title,
  text,
  onBack,
  back = "back",
  end,
  problem,
  button,
  onSubmit,
  children,
}: {
  /** Which of the two steps it is; none outside a new study plan. */
  at?: number;
  title: string;
  text?: string;
  onBack: () => void;
  back?: "back" | "close";
  /** At the top's end: Later. */
  end?: ReactNode;
  problem?: string | null;
  button?: { label: string; busy?: boolean; busyLabel?: string; disabled?: boolean };
  onSubmit: () => void;
  children: ReactNode;
}) {
  const heading = useId();
  useBack(true, onBack, true);
  return (
    <form
      role="dialog"
      aria-modal="true"
      aria-labelledby={heading}
      className="phone-setup"
      onSubmit={(event) => {
        event.preventDefault();
        if (!button?.busy && !button?.disabled) onSubmit();
      }}
    >
      <div className="flex min-h-11 flex-none items-center gap-3 px-3">
        <button
          type="button"
          className="grid size-11 flex-none place-items-center"
          aria-label={back === "back" ? t("Go back") : t("Close")}
          onClick={onBack}
        >
          {back === "back" ? (
            <ArrowLeft className="size-[22px]" aria-hidden />
          ) : (
            <X className="size-[22px]" aria-hidden />
          )}
        </button>
        <span className="flex flex-1 gap-1.5" aria-hidden>
          {at !== undefined &&
            [0, 1].map((n) => (
              <span
                key={n}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  n <= at ? "bg-[var(--primary-fill)]" : "bg-muted",
                )}
              />
            ))}
        </span>
        <span className="flex min-w-11 flex-none justify-end pr-2">{end}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
        <h1 id={heading} className="pt-3 text-[24px] leading-[29px] font-bold">
          {title}
        </h1>
        {text && (
          <p className="mt-2 text-[14px] leading-[20px] text-muted-foreground">
            {text}
          </p>
        )}
        {children}
        {problem && (
          <p className="phone-problem phone-new-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
      {button && (
        <div className="phone-foot">
          <ActionButton
            type="submit"
            className="phone-button phone-primary"
            state={button.busy ? "busy" : "idle"}
            busyLabel={button.busyLabel ?? button.label}
            disabled={button.disabled}
          >
            {button.label}
          </ActionButton>
        </div>
      )}
    </form>
  );
}

/** A field whose choices open in a sheet; a pinned one, such as Other…, stays in view. */
function Pick({
  label,
  value,
  choices,
  placeholder,
  onChoose,
}: {
  label: string;
  value: string;
  choices: Choice[];
  placeholder?: string;
  onChoose: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const chosen = choices.find((one) => one.value === value);
  const last = choices.find((one) => one.pinned);
  const choose = (next: string) => {
    haptic("select");
    onChoose(next);
    setOpen(false);
  };
  return (
    <div className="phone-field">
      <span className="phone-field-label">{label}</span>
      <button
        type="button"
        aria-label={`${label}: ${chosen?.label ?? placeholder ?? ""}`}
        aria-haspopup="dialog"
        className="phone-input flex! items-center gap-2 text-left"
        onClick={() => setOpen(true)}
      >
        <span
          className={cn("min-w-0 flex-1 truncate", !chosen && "text-muted-foreground")}
        >
          {chosen?.label ?? placeholder}
        </span>
        {chosen?.note && <span className="text-muted-foreground">{chosen.note}</span>}
        <ChevronDown className="size-4 flex-none text-muted-foreground" aria-hidden />
      </button>
      {open && (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <div role="listbox" aria-label={label}>
            {choices.map((one) =>
              one === last ? null : (
                <div key={one.value} className="border-b last:border-b-0">
                  {one.heading && (
                    <p className="pt-4 pb-1 text-[13px] text-muted-foreground">
                      {one.heading}
                    </p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={one.value === value}
                    className={cn(
                      "flex min-h-[46px] w-full items-center gap-3 text-left text-[16px]",
                      one.value === value && "font-medium text-tint-foreground",
                    )}
                    onClick={() => choose(one.value)}
                  >
                    <span className="flex-1">{one.label}</span>
                    {one.value === value ? (
                      <Check className="size-[18px]" aria-hidden />
                    ) : (
                      one.note && (
                        <span className="text-[14px] text-muted-foreground">
                          {one.note}
                        </span>
                      )
                    )}
                  </button>
                </div>
              ),
            )}
            {last && (
              <button
                type="button"
                role="option"
                aria-selected={last.value === value}
                className="sticky bottom-0 flex min-h-[52px] w-full items-center gap-3 border-t bg-card text-left text-[16px]"
                onClick={() => choose(last.value)}
              >
                <PencilLine
                  className="size-[18px] flex-none text-muted-foreground"
                  aria-hidden
                />
                <span className="flex-1">{last.label}</span>
                {last.value === value && (
                  <Check className="size-[18px] text-tint-foreground" aria-hidden />
                )}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Step 1 on the phone. */
function PhoneStudies({
  studies,
  onChange,
}: {
  studies: Studies;
  onChange: (studies: Studies) => void;
}) {
  const set = (change: Partial<Studies>) => onChange({ ...studies, ...change });
  const [days, setDays] = useState(false);
  return (
    <>
      <Pick
        label={t("Degree")}
        value={studies.degree}
        placeholder={t("Choose your degree")}
        choices={degreeChoices()}
        onChoose={(degree) => set({ degree })}
      />
      {studies.degree === OTHER && (
        <input
          autoFocus
          className="phone-input mt-2"
          value={studies.ownDegree}
          maxLength={60}
          autoComplete="off"
          placeholder={t("Such as Pre-master")}
          aria-label={t("Name of your degree")}
          onChange={(event) => set({ ownDegree: event.target.value })}
        />
      )}
      <Field label={t("Subject")}>
        <input
          className="phone-input"
          value={studies.subject}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={t("Such as Psychology")}
          onChange={(event) => set({ subject: event.target.value })}
        />
      </Field>
      <Pick
        label={t("Year")}
        value={studies.year}
        choices={yearChoices(studies.degree, studies.year)}
        onChoose={(year) => set({ year })}
      />
      {studies.year === OTHER && (
        <input
          autoFocus
          className="phone-input mt-2"
          value={studies.ownYear}
          maxLength={80}
          autoComplete="off"
          placeholder={t("Such as Exchange year")}
          aria-label={t("Name of the year")}
          onChange={(event) => set({ ownYear: event.target.value })}
        />
      )}
      <Pick
        label={t("Split into")}
        value={studies.split}
        choices={splitChoices(studies.split)}
        onChoose={(split) =>
          onChange(changeDays(studies, { split: split as Split | "custom" }))
        }
      />
      <div className="mt-4 rounded-xl bg-muted/70 px-3.5 py-3 text-[14px]">
        {spanProblem(studies.starts, studies.ends) ?? (
          <>
            {todayIn(yearOf(studies), dayOf(new Date()))}
            <span className="mt-0.5 block text-[13px] text-muted-foreground">
              {dayRange(studies.starts, studies.ends)}
            </span>
          </>
        )}
        <button
          type="button"
          className="mt-1 block min-h-8 font-medium text-tint-foreground"
          onClick={() => setDays(true)}
        >
          {t("Change dates…")}
        </button>
      </div>
      {days && (
        <DaysSheet
          studies={studies}
          onChange={onChange}
          onClose={() => setDays(false)}
        />
      )}
    </>
  );
}

/** The days of the year and of each period. */
function DaysSheet({
  studies,
  onChange,
  onClose,
}: {
  studies: Studies;
  onChange: (studies: Studies) => void;
  onClose: () => void;
}) {
  const day = (
    label: string,
    value: string,
    change: (day: string) => void,
    min?: string,
  ) => (
    <Field label={label}>
      <input
        type="date"
        className="phone-input"
        value={value}
        min={min || undefined}
        onChange={(event) => change(event.target.value)}
      />
    </Field>
  );
  return (
    <Sheet title={t("Dates")} closeLabel={t("Done")} onClose={onClose}>
      <div className="phone-fields">
        {day(t("First day"), studies.starts, (starts) =>
          onChange(changeDays(studies, { starts })),
        )}
        {day(
          t("Last day"),
          studies.ends,
          (ends) => onChange(changeDays(studies, { ends })),
          studies.starts,
        )}
      </div>
      {studies.periods.map((period, index) => {
        const set = (change: Partial<typeof period>) =>
          onChange({
            ...studies,
            split: "custom",
            periods: studies.periods.map((one, n) =>
              n === index ? { ...one, ...change } : one,
            ),
          });
        return (
          <div key={index} className="mt-5">
            <p className="text-[15px] font-semibold">{period.name}</p>
            <div className="phone-fields -mt-1">
              {day(t("First day"), period.starts, (starts) => set({ starts }))}
              {day(t("Last day"), period.ends, (ends) => set({ ends }), period.starts)}
            </div>
          </div>
        );
      })}
    </Sheet>
  );
}

/** Step 2 on the phone: the ways to add courses, typing them, or what the calendar gave. */
export function PhoneCourses({
  at,
  year,
  calendar,
  link,
  busy = false,
  problem,
  onBack,
  onClose,
  onAdd,
  onOther,
  onLater,
}: {
  /** The step it is, in a new study plan. */
  at?: number;
  year: Year;
  calendar?: CalendarFetcher;
  link?: string;
  busy?: boolean;
  problem?: string | null;
  /** Back to step 1. */
  onBack?: () => void;
  /** Closes it, in a study plan that exists. */
  onClose?: () => void;
  onAdd: (courses: SetUpCourses) => void;
  onOther: (way: "import" | "template") => void;
  onLater?: () => void;
}) {
  const find = useFindCourses({ year, calendar, link });
  const { stage } = find;
  const leave = () => {
    if (busy) return;
    if (stage.kind !== "ways") find.back();
    else (onBack ?? onClose)?.();
  };
  const shell = {
    at,
    onBack: leave,
    back: stage.kind === "ways" && !onBack ? ("close" as const) : ("back" as const),
    problem: problem ?? null,
  };
  if (stage.kind === "ways")
    return (
      <Step
        {...shell}
        title={t("Where are your courses?")}
        end={
          onLater && (
            <button
              type="button"
              className="phone-link"
              disabled={busy}
              onClick={onLater}
            >
              {t("Later")}
            </button>
          )
        }
        button={
          calendar && {
            label: t("Find my courses"),
            busy: find.busy || busy,
            busyLabel: busy ? t("Creating…") : t("Looking…"),
            disabled: !isCalendarLink(find.link),
          }
        }
        onSubmit={() => void find.find()}
      >
        {calendar && <PhonePlatform find={find} />}
        <ul className="mt-4 divide-y">
          {otherWays().map(({ id, icon: Icon, name, tag }) => (
            <li key={id}>
              <button
                type="button"
                disabled={busy}
                className="flex min-h-[52px] w-full items-center gap-3 text-left text-[15px]"
                onClick={() => (id === "type" ? find.type() : onOther(id))}
              >
                <Icon
                  className="size-[18px] flex-none text-muted-foreground"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  {name}
                  {tag && (
                    <span className="block text-[13px] text-muted-foreground">
                      {tag}
                    </span>
                  )}
                </span>
                <ChevronRight
                  className="size-4 flex-none text-muted-foreground"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
        {calendar && onLater && (
          <p className="mt-3 text-[13px] leading-[18px] text-muted-foreground">
            {t(
              "Is the link easier to find on your computer? Choose Later. This step waits for you in Waypoint there.",
            )}
          </p>
        )}
      </Step>
    );
  const button = {
    label: find.addLabel,
    busy,
    busyLabel: t("Adding…"),
    disabled: find.count === 0,
  };
  if (stage.kind === "type")
    return (
      <Step
        {...shell}
        title={t("Type your courses")}
        text={t("One name per line. You can change everything later.")}
        button={button}
        onSubmit={() => onAdd(find.result())}
      >
        <textarea
          autoFocus
          rows={7}
          className="phone-input mt-4 h-auto! resize-none py-3!"
          value={find.typed}
          onChange={(event) => find.setTyped(event.target.value)}
          placeholder={t("Statistics\nCognitive psychology\nPhilosophy of mind")}
          aria-label={t("Your courses, one name per line")}
        />
      </Step>
    );
  return (
    <Step
      {...shell}
      title={foundTitle(find)}
      text={foundHint(stage.platform, stage.rows)}
      button={button}
      onSubmit={() => onAdd(find.result())}
    >
      <PhoneFound find={find} rows={stage.rows} year={year} />
    </Step>
  );
}

/** The learning platform's calendar link, with the steps to it. */
function PhonePlatform({ find }: { find: FindCourses }) {
  const [chosen, setChosen] = useState("");
  const platform = platformName(find.link) ?? chosen;
  const steps = LINK_STEPS().find(({ name }) => name === platform)?.steps;
  return (
    <div className="mt-4 rounded-2xl border border-tint-edge bg-tint-soft/60 p-4">
      <p className="mb-3 flex items-center gap-2 text-[15px] font-semibold">
        <CalendarSync className="size-[18px] text-tint-foreground" aria-hidden />
        {t("Connect your learning platform")}
      </p>
      <div className="phone-wrap-chips">
        <Chips
          label={t("Learning platform")}
          chips={LINK_STEPS().map(({ name }) => ({ id: name, label: name }))}
          chosen={platform}
          onChoose={setChosen}
        />
      </div>
      {steps && (
        <ol className="mt-3 list-decimal space-y-1 pl-4 text-[13px] leading-[18px] text-muted-foreground">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      <input
        className="phone-input mt-3"
        type="url"
        value={find.link}
        onChange={(event) => find.setLink(event.target.value)}
        placeholder={t("Paste the calendar link")}
        aria-label={t("Calendar link")}
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
      />
      {find.problem && (
        <p className="mt-2 text-[13px] text-destructive" role="alert">
          {find.problem}
        </p>
      )}
    </div>
  );
}

/** The found courses: tap a box to leave one out, the pencil to rename one. */
function PhoneFound({
  find,
  rows,
  year,
}: {
  find: FindCourses;
  rows: CourseRow[];
  year: Year;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const edited = rows.find((row) => row.id === editing);
  let color = 0;
  return (
    <>
      <ul className="mt-3 divide-y">
        {rows.map((row) => {
          const name = row.title || t("New course");
          const { value, options } = periodChoices(year, row);
          const runs = options.find((one) => one.value === value)?.label;
          return (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <CheckBox
                checked={row.on}
                label={t("Add {name}", { name })}
                onChange={() => find.change(row.id, { on: !row.on })}
              />
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                aria-label={t("Change {name}", { name })}
                onClick={() => setEditing(row.id)}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "flex items-center gap-2 text-[15px] font-medium",
                      !row.on && "text-muted-foreground",
                    )}
                  >
                    {row.on && (
                      <span
                        className="size-2.5 flex-none rounded-full"
                        style={{
                          background: courseColor(
                            COURSE_COLORS[color++ % COURSE_COLORS.length],
                          ),
                        }}
                        aria-hidden
                      />
                    )}
                    <span className="min-w-0 truncate">{name}</span>
                  </span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">
                    {[
                      row.on && year.periods.length > 0 && runs,
                      row.found ? foundText(row.found) : t("Not in the calendar"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <PencilLine
                  className="size-4 flex-none text-muted-foreground"
                  aria-hidden
                />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="mt-1 flex min-h-11 items-center gap-2 text-[15px] font-medium text-tint-foreground"
        onClick={() => {
          find.addRow();
          setEditing(`added-${rows.length}`);
        }}
      >
        <Plus className="size-[18px]" aria-hidden />
        {t("Add a course that isn't here")}
      </button>
      {edited && (
        <CourseSheet
          row={edited}
          year={year}
          onChange={(change) => find.change(edited.id, change)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

/** One found course: its name, and when it runs. */
function CourseSheet({
  row,
  year,
  onChange,
  onClose,
}: {
  row: CourseRow;
  year: Year;
  onChange: (change: Partial<CourseRow>) => void;
  onClose: () => void;
}) {
  const { value, options, of } = periodChoices(year, row);
  return (
    <Sheet
      title={row.found ? t("Edit course") : t("New course")}
      closeLabel={t("Done")}
      onClose={onClose}
    >
      <Field label={t("Name of the course")}>
        <input
          autoFocus
          className="phone-input"
          value={row.title}
          maxLength={120}
          autoComplete="off"
          enterKeyHint="done"
          onKeyDown={(event) => event.key === "Enter" && onClose()}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </Field>
      {year.periods.length > 0 && (
        <div className="phone-field pb-2">
          <span className="phone-field-label">{t("Runs in")}</span>
          <div className="phone-wrap-chips">
            <Chips
              label={t("Runs in")}
              chosen={value}
              onChoose={(next) => onChange({ periods: of(next) })}
              chips={options.map((one) => ({ id: one.value, label: one.label }))}
            />
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** The two steps of a new study plan on the phone. */
export function PhoneSetup({
  calendar,
  onCreate,
  onClose,
}: {
  calendar?: CalendarFetcher;
  /** Makes the study plan, and opens it on what is next. */
  onCreate: (
    name: string,
    studies: Studies,
    courses: SetUpCourses | null,
    next: SetupNext | null,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [studies, setStudies] = useState(openStudies);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const create = async (courses: SetUpCourses | null, next: SetupNext | null) => {
    setBusy(true);
    setProblem(null);
    try {
      await onCreate(nameOf(studies), studies, courses, next);
      haptic("success");
    } catch (error) {
      haptic("error");
      setProblem(messageOf(error));
      setBusy(false);
    }
  };

  if (step === 0)
    return (
      <Step
        at={0}
        title={t("What do you study?")}
        back="close"
        onBack={onClose}
        problem={problem}
        button={{ label: t("Add your courses") }}
        onSubmit={() => {
          const missing = studiesProblem(studies);
          setProblem(missing);
          if (!missing) setStep(1);
        }}
      >
        <PhoneStudies studies={studies} onChange={setStudies} />
      </Step>
    );
  return (
    <PhoneCourses
      at={1}
      year={yearOf(studies)}
      calendar={calendar}
      busy={busy}
      problem={problem}
      onBack={() => {
        setProblem(null);
        setStep(0);
      }}
      onAdd={(courses) => void create(courses, "left")}
      onOther={(next) => void create(null, next)}
      onLater={() => void create(null, null)}
    />
  );
}
