import { DateField } from "@scholarkit/editor/components/DateField";
import { useState, type ReactNode } from "react";
import { Check, ChevronRight, X, type LucideIcon } from "lucide-react";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import type { QuizSubject } from "@scholarkit/contracts";
import { colorLabel, courseColor } from "@/lib/labels";
import { SUBJECTS, SUBJECT_LABELS } from "@/lib/subjects";
import {
  COLORS,
  isDay,
  splitYear,
  type CourseColor,
  type CoursePeriods,
  type Period,
  type Split,
  type Year,
} from "@/lib/year";

/** A field's box, with no width or padding, for rows that set their own. */
export const BOX =
  "h-8 min-w-0 rounded-md border bg-background text-[13px] outline-none focus:border-ring";
export const INPUT = `${BOX} w-full px-2.5`;
export const TEXTAREA =
  "w-full resize-none rounded-md border bg-background px-2.5 py-2 text-[13px] leading-normal outline-none focus:border-ring";

/** A label over its field. */
export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

/** One of a few things a form can add, such as a reading, an exercise or a lecture. */
export interface Segment<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

/**
 * What a form adds, as buttons in a row over its fields: the choice that decides which
 * fields follow. The arrow keys move the choice, as in any group of radio buttons.
 */
export function Segments<T extends string>({
  label,
  options,
  chosen,
  onChoose,
  className,
}: {
  /** What the choice is, for a screen reader. */
  label: string;
  options: Array<Segment<T>>;
  chosen: T;
  onChoose: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("flex gap-0.5 rounded-lg bg-muted p-0.5", className)}
      onKeyDown={(event) => {
        const step =
          event.key === "ArrowRight" || event.key === "ArrowDown"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? -1
              : 0;
        if (!step) return;
        event.preventDefault();
        const at = options.findIndex((one) => one.id === chosen);
        const next = options[(at + step + options.length) % options.length];
        onChoose(next.id);
        const buttons =
          event.currentTarget.querySelectorAll<HTMLElement>("[role=radio]");
        buttons[options.indexOf(next)]?.focus();
      }}
    >
      {options.map((one) => (
        <button
          key={one.id}
          type="button"
          role="radio"
          aria-checked={chosen === one.id}
          tabIndex={chosen === one.id ? 0 : -1}
          onClick={() => chosen !== one.id && onChoose(one.id)}
          className={cn(
            "inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-1.5 text-[13px]",
            chosen === one.id
              ? "bg-background font-medium text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.06)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <one.icon className="size-3.5 flex-none" aria-hidden />
          <span className="truncate">{one.label}</span>
        </button>
      ))}
    </div>
  );
}

const MORE_KEY = "waypoint.more-options";

/**
 * Whether a form shows the fields few entries need. Someone who opens
 * them keeps them open in the next form; a form that changes an entry
 * starts with them open.
 */
export function useMoreOptions(editing: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    if (editing) return true;
    try {
      return localStorage.getItem(MORE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setOpen((was) => {
      try {
        localStorage.setItem(MORE_KEY, was ? "0" : "1");
      } catch {
        // Not kept: the next form starts short again.
      }
      return !was;
    });
  return [open, toggle];
}

/** The row that shows or hides a form's other fields. */
export function MoreOptions({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="col-span-2 -my-1 inline-flex h-6 items-center gap-1 justify-self-start rounded-md pr-2 text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      <ChevronRight
        className={cn("size-3.5 transition-transform", open && "rotate-90")}
        aria-hidden
      />
      {open ? t("Fewer options") : t("More options")}
    </button>
  );
}

/** Cancel and the dialog's own verb, at its foot. */
export function DialogButtons({
  label,
  onCancel,
  problem,
  children,
}: {
  label: string;
  onCancel: () => void;
  problem?: string | null;
  /** On the left, such as Delete. */
  children?: ReactNode;
}) {
  return (
    <>
      {problem && (
        <p className="mt-3 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      <div className="mt-4 flex items-center gap-2">
        <div className="flex-1">{children}</div>
        <button type="button" onClick={onCancel} className={BUTTON}>
          {t("Cancel")}
        </button>
        <button type="submit" className={PRIMARY_BUTTON}>
          {label}
        </button>
      </div>
    </>
  );
}

/** The eight course colors, as swatches. */
export function ColorPicker({
  value,
  onChange,
}: {
  value: CourseColor;
  onChange: (color: CourseColor) => void;
}) {
  return (
    <div role="radiogroup" aria-label={t("Color")} className="flex flex-wrap gap-1.5">
      {COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={colorLabel(color)}
          title={colorLabel(color)}
          onClick={() => onChange(color)}
          className={cn(
            "grid size-7 place-items-center rounded-full border-2 border-transparent",
            color === value && "border-ring",
          )}
        >
          <span
            className="grid size-5 place-items-center rounded-full text-white"
            style={{ background: courseColor(color) }}
          >
            {color === value && (
              <Check className="size-3" strokeWidth={3} aria-hidden />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The choice of a course that runs all year: not a name a period can have, as it holds a newline. */
const ALL_YEAR = "\nall year";

/** Adds a course, or changes one's name, color and periods. */
export function CourseDialog({
  title,
  label,
  initial,
  periods,
  template,
  tabs,
  onSave,
  onClose,
  extra,
}: {
  title: string;
  label: string;
  initial: {
    title: string;
    color: CourseColor;
    periods: CoursePeriods | null;
    subject?: QuizSubject | null;
  };
  /** The template a course came from, by its name: it can follow the teacher's changes or not. */
  template?: { name: string; updates: boolean };
  /** The year's periods, by name: the course runs over some of them, or all year. */
  periods: string[];
  /** Over the form: what Add to curriculum adds, a course, a thesis or an internship. */
  tabs?: ReactNode;
  onSave: (
    title: string,
    color: CourseColor,
    periods: CoursePeriods | null,
    subject: QuizSubject | null,
    updates?: boolean,
  ) => void;
  onClose: () => void;
  /** At the foot, on the left: Delete for a course that exists. */
  extra?: ReactNode;
}) {
  const [name, setName] = useState(initial.title);
  const [color, setColor] = useState(initial.color);
  const known = (name: string | undefined) =>
    name !== undefined && periods.includes(name) ? name : ALL_YEAR;
  const [from, setFrom] = useState(known(initial.periods?.from));
  const [to, setTo] = useState(known(initial.periods?.to));
  const [subject, setSubject] = useState(initial.subject ?? null);
  const [updates, setUpdates] = useState(template?.updates);
  const [problem, setProblem] = useState<string | null>(null);
  // The subject is seldom changed: it waits under More options, open for a course that exists.
  const [more, toggleMore] = useMoreOptions(Boolean(initial.title));
  const options = [
    { value: ALL_YEAR, label: t("All year") },
    ...periods.map((name) => ({ value: name, label: name })),
  ];
  return (
    <Dialog title={title} onClose={onClose}>
      {tabs}
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return setProblem(t("Give the course a name."));
          if (from === ALL_YEAR)
            return onSave(name.trim(), color, null, subject, updates);
          const last =
            to === ALL_YEAR || periods.indexOf(to) < periods.indexOf(from) ? from : to;
          onSave(name.trim(), color, { from, to: last }, subject, updates);
        }}
      >
        <Field label={t("Name")}>
          <input
            autoFocus
            data-first-focus
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("Statistics with R")}
            className={INPUT}
          />
        </Field>
        {periods.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("Runs from")}>
              <Select
                value={from}
                onChange={(next) => {
                  setFrom(next);
                  if (
                    next === ALL_YEAR ||
                    to === ALL_YEAR ||
                    periods.indexOf(to) < periods.indexOf(next)
                  )
                    setTo(next);
                }}
                aria-label={t("Runs from")}
                className={INPUT}
                options={options}
              />
            </Field>
            {from !== ALL_YEAR && (
              <Field label={t("Until")}>
                <Select
                  value={to}
                  onChange={setTo}
                  aria-label={t("Until")}
                  className={INPUT}
                  options={periods
                    .filter((name) => periods.indexOf(name) >= periods.indexOf(from))
                    .map((name) => ({ value: name, label: name }))}
                />
              </Field>
            )}
          </div>
        )}
        <div>
          <span className="mb-1 block text-xs font-medium text-muted-foreground">
            {t("Color")}
          </span>
          <ColorPicker value={color} onChange={setColor} />
        </div>
        <div className="grid">
          <MoreOptions open={more} onToggle={toggleMore} />
        </div>
        {more && (
          <Field label={t("Subject, for Practice in Primer")}>
            <Select
              value={subject ?? ""}
              onChange={(next) => setSubject(next ? (next as QuizSubject) : null)}
              aria-label={t("Subject, for Practice in Primer")}
              className={INPUT}
              options={[
                { value: "", label: t("From the course's name") },
                ...SUBJECTS.map((one) => ({
                  value: one,
                  label: t(SUBJECT_LABELS[one]),
                })),
              ]}
            />
          </Field>
        )}
        {template && (
          <label className="flex items-start gap-2.5 text-[13px]">
            <input
              type="checkbox"
              checked={updates}
              onChange={(event) => setUpdates(event.target.checked)}
              className="mt-0.5 size-4 flex-none accent-[var(--primary)]"
            />
            <span>
              <span className="block">{t("Follow the teacher's changes")}</span>
              <span className="block text-xs text-muted-foreground">
                {t("From the template {template}. What you changed stays as it is.", {
                  template: template.name,
                })}
              </span>
            </span>
          </label>
        )}
        <DialogButtons label={label} onCancel={onClose} problem={problem}>
          {extra}
        </DialogButtons>
      </form>
    </Dialog>
  );
}

/** What is wrong with a span of days, or null. */
export function spanProblem(starts: string, ends: string): string | null {
  if (!isDay(starts) || !isDay(ends)) return t("Fill in the first and last day.");
  if (ends < starts) return t("The last day comes before the first.");
  return null;
}

/** A first and a last day, side by side. */
export function DaysFields({
  starts,
  ends,
  onChange,
  labels = [t("First day"), t("Last day")],
}: {
  starts: string;
  ends: string;
  onChange: (days: { starts: string; ends: string }) => void;
  labels?: [string, string];
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label={labels[0]}>
        <DateField
          value={starts}
          onChange={(day) => onChange({ starts: day, ends })}
          className={INPUT}
        />
      </Field>
      <Field label={labels[1]}>
        <DateField
          value={ends}
          min={starts || undefined}
          onChange={(day) => onChange({ starts, ends: day })}
          className={INPUT}
        />
      </Field>
    </div>
  );
}

/** The word for a period of each split, in the reader's language. */
export const periodNames = (): Record<Exclude<Split, "none">, string> => ({
  semesters: t("Semester"),
  trimesters: t("Trimester"),
  blocks: t("Block"),
});

export const SPLIT_OPTIONS = (): Array<{ value: Split; label: string }> => [
  { value: "none", label: t("Not split") },
  { value: "semesters", label: t("Two semesters") },
  { value: "trimesters", label: t("Three trimesters") },
  { value: "blocks", label: t("Four blocks") },
];

/** A period being edited: where it came from, so the courses naming it can follow a new name. */
export interface PeriodRow extends Period {
  was: string | null;
}

/** What is wrong with a year as filled in, or null. */
export function yearProblem(
  name: string,
  starts: string,
  ends: string,
  periods: Period[],
) {
  if (!name.trim()) return t("Give the year a name.");
  const days = spanProblem(starts, ends);
  if (days) return days;
  const names = new Set<string>();
  for (const period of periods) {
    if (!period.name.trim()) return t("Give every period a name.");
    if (names.has(period.name.trim().toLowerCase()))
      return t("Two periods are called {name}.", { name: period.name.trim() });
    names.add(period.name.trim().toLowerCase());
    if (spanProblem(period.starts, period.ends))
      return t("Fill in the first and last day of {name}.", {
        name: period.name.trim(),
      });
    if (period.starts < starts || period.ends > ends)
      return t("{name} falls outside the year.", { name: period.name.trim() });
  }
  return null;
}

/** A period's day: half of the line under the name on a narrow screen. */
const PERIOD_DAY =
  "flex-1 px-2 max-[480px]:order-last max-[480px]:flex-none max-[480px]:basis-[calc(50%-3px)]";

/**
 * A year's name, days and periods. Picking a split fills in periods of near
 * equal length, whose names and days can then be changed.
 */
export function YearFields({
  name,
  starts,
  ends,
  periods,
  split: startSplit,
  autoFocus = true,
  onChange,
}: {
  name: string;
  starts: string;
  ends: string;
  periods: PeriodRow[];
  /** How the periods were made, when they come from a split. */
  split?: Split;
  /** Whether the name takes the focus: not when the year sits under another field. */
  autoFocus?: boolean;
  onChange: (year: {
    name: string;
    starts: string;
    ends: string;
    periods: PeriodRow[];
  }) => void;
}) {
  const [split, setSplit] = useState<Split | "custom">(
    startSplit ?? (periods.length === 0 ? "none" : "custom"),
  );
  const year = { name, starts, ends, periods };
  const resplit = (next: Split, days = { starts, ends }) =>
    splitYear(days, next, periodNames()).map((period, index) => ({
      ...period,
      was: periods[index]?.was ?? null,
    }));

  return (
    <div className="year-fields space-y-3">
      <Field label={t("Name")}>
        <input
          autoFocus={autoFocus}
          value={name}
          maxLength={80}
          onChange={(event) => onChange({ ...year, name: event.target.value })}
          placeholder={t("Year 1")}
          className={INPUT}
        />
      </Field>
      <DaysFields
        starts={starts}
        ends={ends}
        onChange={(days) =>
          onChange({
            ...year,
            ...days,
            periods:
              split !== "none" &&
              split !== "custom" &&
              !spanProblem(days.starts, days.ends)
                ? resplit(split, days)
                : periods,
          })
        }
      />
      <Field label={t("Periods")}>
        <Select
          value={split}
          onChange={(next) => {
            setSplit(next);
            if (next === "custom") return;
            onChange({
              ...year,
              periods: spanProblem(starts, ends) ? [] : resplit(next),
            });
          }}
          aria-label={t("Periods")}
          className={INPUT}
          options={[
            ...SPLIT_OPTIONS(),
            ...(split === "custom"
              ? [{ value: "custom" as const, label: t("Your own") }]
              : []),
          ]}
        />
      </Field>
      <PeriodRows
        periods={periods}
        onChange={(next) => {
          setSplit(next.length === 0 ? "none" : "custom");
          onChange({ ...year, periods: next });
        }}
      />
    </div>
  );
}

/** A year's periods, each with its name and days to change. */
export function PeriodRows({
  periods,
  onChange,
}: {
  periods: PeriodRow[];
  onChange: (periods: PeriodRow[]) => void;
}) {
  if (periods.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {periods.map((period, index) => {
        const set = (change: Partial<PeriodRow>) =>
          onChange(
            periods.map((one, i) => (i === index ? { ...one, ...change } : one)),
          );
        return (
          // On a narrow screen the name gets its own line, so the days stay readable.
          <li
            key={index}
            className="flex items-center gap-1.5 max-[480px]:flex-wrap max-[480px]:pb-2"
          >
            <input
              value={period.name}
              maxLength={40}
              aria-label={t("Name of period {number}", { number: index + 1 })}
              onChange={(event) => set({ name: event.target.value })}
              className={cn(
                BOX,
                "w-28 flex-none px-2.5 max-[480px]:w-[calc(100%-38px)]",
              )}
            />
            <DateField
              value={period.starts}
              aria-label={t("First day of {name}", { name: period.name })}
              onChange={(day) => set({ starts: day })}
              className={cn(BOX, PERIOD_DAY)}
            />
            <DateField
              value={period.ends}
              aria-label={t("Last day of {name}", { name: period.name })}
              onChange={(day) => set({ ends: day })}
              className={cn(BOX, PERIOD_DAY)}
            />
            <button
              type="button"
              aria-label={t("Remove {name}", { name: period.name })}
              title={t("Remove period")}
              onClick={() => onChange(periods.filter((_, i) => i !== index))}
              className="grid size-8 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Adds a year to the degree, or changes one. */
export function YearDialog({
  year,
  onSave,
  onClose,
  extra,
}: {
  /** The year to change; none for a new one. */
  year?: Year;
  onSave: (year: Omit<Year, "folder">, renames: Record<string, string>) => void;
  onClose: () => void;
  /** At the foot, on the left: Delete for a year that exists. */
  extra?: ReactNode;
}) {
  const [draft, setDraft] = useState<{
    name: string;
    starts: string;
    ends: string;
    periods: PeriodRow[];
  }>({
    name: year?.name ?? "",
    starts: year?.starts ?? "",
    ends: year?.ends ?? "",
    periods: (year?.periods ?? []).map((period) => ({ ...period, was: period.name })),
  });
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog title={year ? t("Edit year") : t("New year")} onClose={onClose}>
      <form
        className="mt-3 w-[420px] max-w-full"
        onSubmit={(event) => {
          event.preventDefault();
          const periods = draft.periods.map((period) => ({
            ...period,
            name: period.name.trim().replace(/\s+/g, " "),
          }));
          const wrong = yearProblem(draft.name, draft.starts, draft.ends, periods);
          if (wrong) return setProblem(wrong);
          const renames: Record<string, string> = {};
          for (const period of periods)
            if (period.was !== null && period.was !== period.name)
              renames[period.was] = period.name;
          onSave(
            {
              name: draft.name.trim(),
              starts: draft.starts,
              ends: draft.ends,
              periods: periods
                .map(({ name, starts, ends }) => ({ name, starts, ends }))
                .sort((a, b) => a.starts.localeCompare(b.starts)),
            },
            renames,
          );
        }}
      >
        <YearFields {...draft} onChange={setDraft} />
        <DialogButtons
          label={year ? t("Save") : t("Add year")}
          onCancel={onClose}
          problem={problem}
        >
          {extra}
        </DialogButtons>
      </form>
    </Dialog>
  );
}
