import { Check, FileText, GraduationCap, Presentation, X } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatNumber, t } from "@scholarkit/i18n";
import { useDocumentState, wordTarget } from "@/lib/documents";
import { CalendarMark, MovedFrom } from "./Platform";
import { TemplateMark } from "./AddTemplate";
import {
  courseColor,
  fromToday,
  kindPlural,
  shortDay,
  statusLabel,
  wordsLabel,
} from "@/lib/labels";
import {
  groupOf,
  isBehind,
  KINDS,
  type Course,
  type DatedDeadline,
  type Day,
  type Deadline,
  type DeadlineKind,
  type Group,
  type Span,
} from "@/lib/year";
import { WeekStrip } from "./WeekStrip";

export const KIND_ICONS = {
  exam: GraduationCap,
  "hand-in": FileText,
  presentation: Presentation,
} satisfies Record<DeadlineKind, unknown>;

const GROUPS: Array<{ id: Group; label: () => string }> = [
  { id: "overdue", label: () => t("Overdue") },
  { id: "this-week", label: () => t("This week") },
  { id: "next-two-weeks", label: () => t("Next two weeks") },
  { id: "later", label: () => t("Later") },
  { id: "done", label: () => t("Handed in") },
];

export interface DeadlineFilter {
  kind: DeadlineKind | null;
  course: string | null;
  showDone: boolean;
}

export const keyOf = (entry: DatedDeadline) =>
  `${entry.course.path}#${entry.deadline.id}`;

export const CHIP =
  "inline-flex h-7 items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-medium hover:bg-muted";
export const CHIP_ON =
  "border-tint-edge bg-tint-soft text-tint-foreground hover:bg-tint-soft";

/**
 * A year's deadlines: the strip of a period or the year over a list grouped by
 * how soon each one is due, with filters for the kind and the course.
 */
export function DeadlinesView({
  span,
  scope,
  courses,
  all,
  today,
  banner,
  filter,
  onFilter,
  selected,
  onSelect,
}: {
  /** The weeks the strip shows. */
  span: Span;
  /** Over the strip: which period it shows. */
  scope?: React.ReactNode;
  courses: Course[];
  all: DatedDeadline[];
  today: Day;
  /** Over the list: what the learning platform changed. */
  banner?: React.ReactNode;
  filter: DeadlineFilter;
  onFilter: (filter: DeadlineFilter) => void;
  selected: string | null;
  onSelect: (entry: DatedDeadline) => void;
}) {
  const shown = all.filter(
    (entry) =>
      (filter.kind === null || entry.deadline.kind === filter.kind) &&
      (filter.course === null || entry.course.path === filter.course) &&
      (filter.showDone || entry.deadline.status !== "handed-in"),
  );
  const filteredCourse = courses.find((course) => course.path === filter.course);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {scope}
      <WeekStrip
        span={span}
        deadlines={all}
        today={today}
        selected={selected}
        onSelect={onSelect}
      />
      {banner && <div className="px-5 pt-3">{banner}</div>}
      <div className="flex flex-wrap items-center gap-1.5 px-5 pt-3 pb-2">
        <button
          type="button"
          aria-pressed={filter.kind === null}
          className={cn(CHIP, filter.kind === null && CHIP_ON)}
          onClick={() => onFilter({ ...filter, kind: null })}
        >
          {t("All")}
        </button>
        {KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={filter.kind === kind}
            className={cn(CHIP, filter.kind === kind && CHIP_ON)}
            onClick={() =>
              onFilter({ ...filter, kind: filter.kind === kind ? null : kind })
            }
          >
            {kindPlural(kind)}
          </button>
        ))}
        {filteredCourse && (
          <button
            type="button"
            className={cn(CHIP, CHIP_ON)}
            onClick={() => onFilter({ ...filter, course: null })}
            aria-label={t("Show every course, not only {course}", {
              course: filteredCourse.title,
            })}
          >
            <span
              className="size-2 rounded-full"
              style={{ background: courseColor(filteredCourse.color) }}
            />
            {filteredCourse.title}
            <X className="size-3" aria-hidden />
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={filter.showDone}
          className={cn(CHIP, filter.showDone && CHIP_ON)}
          onClick={() => onFilter({ ...filter, showDone: !filter.showDone })}
        >
          <Check className="size-3.5" aria-hidden />
          {t("Show handed in")}
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="my-auto px-5 py-8 text-center text-[13px] text-muted-foreground">
          {t("No deadlines to show")}
        </p>
      ) : (
        <div role="table" aria-label={t("Deadlines")} className="pb-6 text-[13px]">
          <div
            role="row"
            className="deadline-row h-8 border-b text-xs text-muted-foreground"
          >
            <span role="columnheader">{t("Deadline")}</span>
            <span role="columnheader" className="deadline-wide">
              {t("Course")}
            </span>
            <span role="columnheader">{t("Due")}</span>
            <span role="columnheader" className="deadline-wide">
              {t("Weight")}
            </span>
            <span role="columnheader" className="deadline-wide">
              {t("Status")}
            </span>
          </div>
          {GROUPS.map((group) => {
            const entries = shown.filter(
              (entry) => groupOf(entry.deadline, today) === group.id,
            );
            if (entries.length === 0) return null;
            return (
              <div role="rowgroup" key={group.id}>
                <div
                  role="row"
                  className={cn(
                    "border-b px-5 pt-3 pb-1.5 text-xs font-medium text-muted-foreground",
                    group.id === "overdue" && "text-destructive",
                  )}
                >
                  <span role="cell">{group.label()}</span>
                </div>
                {entries.map((entry) => (
                  <DeadlineRow
                    key={keyOf(entry)}
                    entry={entry}
                    today={today}
                    selected={selected === keyOf(entry)}
                    onSelect={() => onSelect(entry)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DeadlineRow({
  entry,
  today,
  selected,
  onSelect,
}: {
  entry: DatedDeadline;
  today: Day;
  selected: boolean;
  onSelect: () => void;
}) {
  const { course, deadline } = entry;
  const Icon = KIND_ICONS[deadline.kind];
  const done = deadline.status === "handed-in";
  return (
    <div
      role="row"
      aria-selected={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "deadline-row min-h-12 cursor-pointer border-b py-2 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
        selected && "bg-tint-soft hover:bg-tint-soft",
      )}
    >
      <span role="cell" className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-7 flex-none place-items-center rounded-md border bg-background text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "truncate font-medium",
                done && "text-muted-foreground line-through",
              )}
            >
              {deadline.title}
            </span>
            <CalendarMark calendar={deadline.calendar} />
            <TemplateMark template={deadline.template} />
          </span>
          <span className="deadline-narrow flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <span
              className="size-1.5 flex-none rounded-full"
              style={{ background: courseColor(course.color) }}
            />
            {course.title}
          </span>
        </span>
      </span>
      <span
        role="cell"
        className="deadline-wide flex min-w-0 items-center gap-1.5 text-muted-foreground"
      >
        <span
          className="size-2 flex-none rounded-full"
          style={{ background: courseColor(course.color) }}
        />
        <span className="truncate">{course.title}</span>
      </span>
      <span role="cell" className="min-w-0">
        <span className="block whitespace-nowrap">
          <MovedFrom calendar={deadline.calendar} template={deadline.template} />
          {shortDay(deadline.due)}
        </span>
        <span
          className={cn(
            "block text-xs whitespace-nowrap text-muted-foreground",
            !done && deadline.due < today && "text-destructive",
          )}
        >
          {fromToday(deadline.due, today)}
        </span>
      </span>
      <span role="cell" className="deadline-wide truncate">
        {deadline.weight}
      </span>
      <span role="cell" className="deadline-wide min-w-0">
        <StatusCell deadline={deadline} today={today} />
      </span>
    </div>
  );
}

export const PILL =
  "inline-flex h-5 items-center rounded-[5px] px-1.5 text-2xs font-semibold";

/**
 * How far a deadline is: handed in, ready, behind its plan, the words of its document, its
 * steps done, or its status.
 */
export function StatusCell({ deadline, today }: { deadline: Deadline; today: Day }) {
  const document = useDocumentState(deadline);
  const target = wordTarget(deadline.length);
  if (deadline.status === "handed-in")
    return (
      <span className={cn(PILL, "gap-1 bg-muted text-muted-foreground")}>
        <Check className="size-3" aria-hidden />
        {statusLabel("handed-in")}
      </span>
    );
  if (deadline.status === "ready")
    return (
      <span className={cn(PILL, "bg-success/12 text-success")}>
        {statusLabel("ready")}
      </span>
    );
  if (isBehind(deadline, today))
    return (
      <span className={cn(PILL, "bg-warning/14 text-warning")}>{t("Behind plan")}</span>
    );
  if (document?.state === "found" && (document.words > 0 || target !== null))
    return (
      <span className="flex items-center gap-2">
        {target !== null && (
          <span
            className="h-1 w-16 flex-none overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={target}
            aria-valuenow={Math.min(document.words, target)}
            aria-label={t("Words written")}
          >
            <span
              className="block h-full rounded-full bg-primary-fill"
              style={{ width: `${Math.min(1, document.words / target) * 100}%` }}
            />
          </span>
        )}
        <span
          className="text-xs whitespace-nowrap text-muted-foreground"
          title={wordsLabel(document.words, target)}
        >
          {target === null
            ? wordsLabel(document.words, null)
            : t("{done} of {count}", {
                done: formatNumber(document.words),
                count: formatNumber(target),
              })}
        </span>
      </span>
    );
  if (deadline.steps.length > 0) {
    const done = deadline.steps.filter((step) => step.done).length;
    return (
      <span className="flex items-center gap-2">
        <span
          className="h-1 w-16 flex-none overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={deadline.steps.length}
          aria-valuenow={done}
          aria-label={t("Steps done")}
        >
          <span
            className="block h-full rounded-full bg-primary-fill"
            style={{ width: `${(done / deadline.steps.length) * 100}%` }}
          />
        </span>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {t("{done} of {count}", { done, count: deadline.steps.length })}
        </span>
      </span>
    );
  }
  if (deadline.status === "in-progress")
    return (
      <span className={cn(PILL, "bg-tint-soft text-tint-foreground")}>
        {statusLabel("in-progress")}
      </span>
    );
  return (
    <span className={cn(PILL, "bg-muted text-muted-foreground")}>
      {statusLabel("not-started")}
    </span>
  );
}
