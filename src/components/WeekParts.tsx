import { useState } from "react";
import {
  BookOpen,
  CalendarCheck,
  ListTodo,
  PencilLine,
  PenLine,
  Presentation,
  RotateCcw,
  Target,
  Users,
} from "lucide-react";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import {
  duration,
  stepOf,
  studyTime,
  studyTimes,
  weekdayName,
  workTitle,
} from "@/lib/labels";
import { countPlanned, type PlanChange } from "@/lib/use-week";
import {
  FIRST_HOURS,
  type Hours,
  type Planned,
  type StudySettings,
} from "@/lib/week-plan";
import type { SittingKind } from "@/lib/year";
import { BOX } from "./Forms";

/** The icon of each kind of planned work. */
export const WORK_ICONS = {
  reading: BookOpen,
  exercise: PencilLine,
  lecture: Presentation,
  step: ListTodo,
  review: Target,
  write: PenLine,
  revise: RotateCcw,
  meeting: Users,
} satisfies Record<SittingKind, unknown>;

/** What a sitting is called. */
export const plannedTitle = ({ sitting, title, words }: Planned) =>
  workTitle({ kind: sitting.kind, title, words });

/** The day a sitting's thing is due, when it is planned after that. */
export function isAfterDue({ course, deadline, item, sitting }: Planned): boolean {
  const due =
    deadline ??
    (item?.for ? course.deadlines.find((one) => one.title === item.for) : undefined);
  return due !== undefined && due.status !== "handed-in" && sitting.day > due.due;
}

/** How long a sitting is, which part of the thing it is, and what a step is for. */
export const plannedDetails = (one: Planned): string[] =>
  [
    one.guess
      ? t("about {time}", { time: duration(one.sitting.minutes) })
      : duration(one.sitting.minutes),
    one.parts > 1
      ? t("part {part} of {count}", { part: one.part, count: one.parts })
      : "",
    one.sitting.kind === "step" ? stepOf(one) : "",
    !one.done && isAfterDue(one) ? t("after it is due") : "",
  ].filter(Boolean);

/** The box that ticks a sitting off. */
export function PlannedBox({
  planned,
  onToggle,
  className,
}: {
  planned: Planned;
  onToggle: () => void;
  className?: string;
}) {
  const name = plannedTitle(planned);
  return (
    <input
      type="checkbox"
      checked={planned.done}
      disabled={planned.deadline?.status === "handed-in"}
      onChange={onToggle}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      aria-label={
        planned.done ? t("{name}, done", { name }) : t("Mark {name} as done", { name })
      }
      className={cn(
        "size-4 flex-none cursor-pointer accent-[var(--primary-fill)]",
        className,
      )}
    />
  );
}

/** "13 things planned, about 9 h 40 min", and what didn't fit. */
export function changeText({ after, left }: PlanChange): string {
  const { things, minutes } = countPlanned(after.filter((one) => !one.done));
  const said = tn(
    things,
    "{count} thing planned, about {time}.",
    "{count} things planned, about {time}.",
    { time: duration(minutes) },
  );
  const over = left.reduce((sum, one) => sum + one.minutes, 0);
  return over > 0
    ? `${said} ${t("{time} doesn't fit.", { time: duration(over) })}`
    : said;
}

/** An offer over a list: to plan the week, or to plan the rest of it again. */
export function WeekOffer({
  text,
  action,
  again = false,
  onAccept,
  onDismiss,
}: {
  text: string;
  action: string;
  again?: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const Icon = again ? RotateCcw : CalendarCheck;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]"
    >
      <Icon className="size-3.5 flex-none text-tint-foreground" aria-hidden />
      <span className="min-w-0 flex-1 basis-60">{text}</span>
      <span className="flex flex-none gap-2">
        <button type="button" className={BUTTON} onClick={onDismiss}>
          {t("Not now")}
        </button>
        <button type="button" className={PRIMARY_BUTTON} onClick={onAccept}>
          {action}
        </button>
      </span>
    </div>
  );
}

/** How much someone can study on each day of a normal week. */
export function StudyHoursDialog({
  study,
  planning,
  onSave,
  onClose,
}: {
  study: StudySettings;
  /** Asked on the way to a plan: the button plans the week. */
  planning: boolean;
  onSave: (hours: Hours, reviews: boolean) => void;
  onClose: () => void;
}) {
  const [hours, setHours] = useState<Hours>(study.hours ?? FIRST_HOURS);
  const [reviews, setReviews] = useState(study.reviews);
  return (
    <Dialog title={t("How much can you study?")} onClose={onClose}>
      <form
        className="text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(hours, reviews);
        }}
      >
        <p className="mt-1.5 mb-3.5 text-muted-foreground">
          {t(
            "For a normal week, beside your lectures. You can change a single day in the week itself.",
          )}
        </p>
        <ul className="flex flex-col gap-1.5">
          {hours.map((minutes, n) => (
            <li key={n} className="flex items-center gap-2">
              <span className="flex-1">{weekdayName(n)}</span>
              <Select
                value={String(minutes)}
                options={studyTimes(minutes).map((one) => ({
                  value: String(one),
                  label: studyTime(one),
                }))}
                onChange={(value) =>
                  setHours(hours.map((one, i) => (i === n ? Number(value) : one)))
                }
                aria-label={weekdayName(n)}
                className={cn(BOX, "w-28 flex-none px-2.5")}
              />
            </li>
          ))}
        </ul>
        <label className="mt-4 flex items-start gap-2 border-t pt-3.5 leading-[18px]">
          <input
            type="checkbox"
            checked={reviews}
            onChange={(event) => setReviews(event.target.checked)}
            className="mt-px size-4 flex-none accent-[var(--primary-fill)]"
          />
          <span>
            {t("Review weak spots before an exam")}
            <span className="block text-xs text-muted-foreground">
              {t("Half an hour each, in the two weeks before it")}
            </span>
          </span>
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            type="submit"
            className={PRIMARY_BUTTON}
            disabled={hours.every((minutes) => minutes === 0)}
          >
            {planning ? t("Plan my week") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
