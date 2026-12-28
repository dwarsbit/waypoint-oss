import { Check, Pencil, Sparkles, Trash2, X } from "lucide-react";
import { BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { courseColor, kindLabel, longDay, statusLabel } from "@/lib/labels";
import { canDraft } from "@/lib/plan";
import type { Course, Day, Deadline, Step } from "@/lib/year";
import { IconButton, Steps } from "./Steps";
import { YourWork } from "./YourWork";

/**
 * One deadline, beside the list: what it is, when, how much it counts and
 * how to hand it in, its notes, the work-back plan you fill in by hand, and
 * the document you write it in.
 */
export function DeadlinePanel({
  course,
  deadline,
  today,
  onClose,
  onEdit,
  onRemove,
  onChange,
  onDraft,
}: {
  course: Course;
  deadline: Deadline;
  today: Day;
  onClose: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onChange: (change: (deadline: Deadline) => Deadline) => void;
  /** Has the assistant draft the plan's steps. */
  onDraft?: () => void;
}) {
  const handedIn = deadline.status === "handed-in";
  const setSteps = (change: (steps: Step[]) => Step[]) =>
    onChange((current) => ({ ...current, steps: change(current.steps) }));

  return (
    <aside
      aria-label={deadline.title}
      className="deadline-panel flex min-h-0 flex-col overflow-y-auto border-l bg-card"
    >
      <div className="border-b px-5 pt-4 pb-4">
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-tint-soft px-2 py-0.5 text-2xs font-medium text-tint-foreground">
            {kindLabel(deadline.kind)}
          </span>
          {deadline.weight && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
              {deadline.weight}
            </span>
          )}
          {deadline.grade && (
            <span className="rounded-full bg-success/10 px-2 py-0.5 text-2xs font-medium text-success">
              {t("Grade {grade}", { grade: deadline.grade })}
            </span>
          )}
          <span className="flex-1" />
          <IconButton label={t("Edit deadline")} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden />
          </IconButton>
          <IconButton label={t("Delete deadline")} onClick={onRemove}>
            <Trash2 className="size-3.5" aria-hidden />
          </IconButton>
          <IconButton label={t("Close")} onClick={onClose}>
            <X className="size-4" aria-hidden />
          </IconButton>
        </div>
        <h2 className="mt-2.5 text-base font-semibold">{deadline.title}</h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className="size-2 flex-none rounded-full"
            style={{ background: courseColor(course.color) }}
          />
          {course.title}
        </p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">{t("Due")}</dt>
          <dd>{longDay(deadline.due, deadline.time)}</dd>
          {deadline.length && (
            <>
              <dt className="text-muted-foreground">{t("Length")}</dt>
              <dd>{deadline.length}</dd>
            </>
          )}
          {deadline.handIn && (
            <>
              <dt className="text-muted-foreground">{t("Hand in")}</dt>
              <dd>{deadline.handIn}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t("Status")}</dt>
          <dd>{statusLabel(deadline.status)}</dd>
        </dl>
        {deadline.notes && (
          <p className="mt-3 text-[13px] whitespace-pre-line text-muted-foreground">
            {deadline.notes}
          </p>
        )}
        <button
          type="button"
          className={cn(BUTTON, "mt-3.5 inline-flex items-center gap-1.5")}
          onClick={() =>
            onChange((current) => ({
              ...current,
              status: handedIn ? "in-progress" : "handed-in",
            }))
          }
        >
          {!handedIn && <Check className="size-3.5" aria-hidden />}
          {handedIn ? t("Mark as not handed in") : t("Mark as handed in")}
        </button>
      </div>

      <section className="px-5 pt-4 pb-5">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-[13px] font-semibold">{t("Work-back plan")}</h3>
          {onDraft && canDraft(deadline, today) && (
            <button
              type="button"
              onClick={onDraft}
              className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-tint-foreground hover:bg-tint-soft"
            >
              <Sparkles className="size-3.5" aria-hidden />
              {deadline.steps.length === 0 ? t("Draft a plan") : t("Draft more steps")}
            </button>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {deadline.steps.length === 0
            ? t("Break the work into steps, each with the day it should be done by.")
            : t("{done} of {count} steps done", {
                done: deadline.steps.filter((step) => step.done).length,
                count: deadline.steps.length,
              })}
        </p>
        <Steps
          steps={deadline.steps}
          today={today}
          due={deadline.due}
          onChange={setSteps}
          placeholder={t("Full draft")}
        />
      </section>
      <YourWork
        course={course}
        deadline={deadline}
        today={today}
        onLink={(document) => onChange((current) => ({ ...current, document }))}
      />
    </aside>
  );
}
