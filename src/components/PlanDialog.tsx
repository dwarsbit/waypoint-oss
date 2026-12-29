import { DateField } from "@scholarkit/editor/components/DateField";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import {
  type TaskPlace,
  moreAssistantOffer,
  useAccountPlan,
  useBuyCredits,
  useUpgrade,
} from "@scholarkit/account-menu";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t, tn } from "@scholarkit/i18n";
import {
  planNeedsPlan,
  planProblem,
  planTask,
  planUsedUp,
  type StartWork,
} from "@/lib/plan";
import { isDay, type Course, type Day, type Deadline, type Step } from "@/lib/year";
import { planOffer } from "@/lib/upgrade-offers";
import { BOX } from "./Forms";

type Stage =
  | { kind: "starting" }
  | { kind: "failed"; problem: string; plans?: boolean; usedUp?: boolean }
  | { kind: "review"; steps: Array<Step & { include: boolean }> };

/**
 * Draft a work-back plan: the assistant suggests the steps towards a deadline, each with the day
 * it should be done by. That is work in the background: this dialog starts it and closes, and
 * opens again with the steps, to change, untick or keep before they are added to the plan.
 */
export function PlanDialog({
  course,
  deadline,
  others,
  today,
  place,
  steps,
  work,
  onPlans,
  onSave,
  onClose,
}: {
  course: Course;
  deadline: Deadline;
  /** The other deadlines of the year, so the plan keeps their days free. */
  others: Array<{ course: Course; deadline: Deadline }>;
  today: Day;
  /** The study plan, as the list of work in the background names it. */
  place: TaskPlace;
  /** The steps the assistant drafted, to check; without them it is asked for some. */
  steps?: Step[];
  /** Starts work on our model; none where there is no account, as in the demo. */
  work?: StartWork;
  /** Opens the plans of the account, for Free; none without an account. */
  onPlans?: () => void;
  onSave: (steps: Step[]) => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>(() =>
    steps
      ? { kind: "review", steps: steps.map((step) => ({ ...step, include: true })) }
      : work
        ? { kind: "starting" }
        : {
            kind: "failed",
            problem: t("Sign in to your Scholarkit account to draft a plan."),
          },
  );

  // On Free, the upgrade dialog opens over the failed draft; See plans opens it again.
  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();
  const buyCredits = useBuyCredits();
  const seePlans = upgrade ? () => upgrade(planOffer()) : onPlans;
  useEffect(() => {
    if (stage.kind === "failed" && stage.plans) upgrade?.(planOffer());
  }, [stage, upgrade]);

  const start = () => {
    if (!work) return;
    setStage({ kind: "starting" });
    work(planTask(place, course, deadline, today, currentLanguage(), others)).then(
      onClose,
      (error: unknown) =>
        setStage({
          kind: "failed",
          problem: planProblem(error),
          plans: planNeedsPlan(error),
          usedUp: planUsedUp(error),
        }),
    );
  };
  // Asked once, also where React runs effects twice.
  const asked = useRef(false);
  useEffect(() => {
    if (steps || asked.current) return;
    asked.current = true;
    start();
  });

  const chosen =
    stage.kind === "review" ? stage.steps.filter((step) => step.include) : [];
  const change = (index: number, next: Partial<Step & { include: boolean }>) =>
    setStage((current) =>
      current.kind === "review"
        ? {
            ...current,
            steps: current.steps.map((step, i) =>
              i === index ? { ...step, ...next } : step,
            ),
          }
        : current,
    );

  return (
    <Dialog
      title={t("Draft a plan for {deadline}", { deadline: deadline.title })}
      onClose={onClose}
    >
      <div className="plan-draft mt-3 text-[13px]">
        {stage.kind === "starting" && (
          <>
            <p
              className="flex items-center gap-2 py-6 text-muted-foreground"
              role="status"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {t("Starting…")}
            </p>
            <div className="flex justify-end">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Cancel")}
              </button>
            </div>
          </>
        )}

        {stage.kind === "failed" && (
          <>
            <p className="py-4" role="alert">
              {stage.problem}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Close")}
              </button>
              {stage.usedUp && buyCredits ? (
                <>
                  {accountPlan === "plus" && upgrade && (
                    <button
                      type="button"
                      className={BUTTON}
                      onClick={() => upgrade(moreAssistantOffer())}
                    >
                      {t("Upgrade to Pro")}
                    </button>
                  )}
                  <button type="button" className={PRIMARY_BUTTON} onClick={buyCredits}>
                    {t("Buy credits")}
                  </button>
                </>
              ) : stage.plans ? (
                seePlans && (
                  <button type="button" className={PRIMARY_BUTTON} onClick={seePlans}>
                    {t("See plans")}
                  </button>
                )
              ) : (
                work && (
                  <button type="button" className={PRIMARY_BUTTON} onClick={start}>
                    {t("Try again")}
                  </button>
                )
              )}
            </div>
          </>
        )}

        {stage.kind === "review" && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (chosen.length === 0) return;
              onSave(
                chosen.map(({ text, by }) => ({
                  text: text.trim().replace(/\s+/g, " ").replace(/·/g, "-"),
                  by: by && isDay(by) ? by : null,
                  done: false,
                })),
              );
            }}
          >
            <p className="text-xs text-muted-foreground">
              {t("Change the steps or their days, and untick the ones you don't want.")}
            </p>
            <ul className="mt-2 space-y-1.5">
              {stage.steps.map((step, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap"
                >
                  <input
                    type="checkbox"
                    checked={step.include}
                    aria-label={step.text}
                    onChange={(event) =>
                      change(index, { include: event.target.checked })
                    }
                    className="size-4 flex-none accent-[var(--primary-fill)]"
                  />
                  <input
                    value={step.text}
                    maxLength={160}
                    aria-label={t("Step")}
                    onChange={(event) => change(index, { text: event.target.value })}
                    className={cn(
                      BOX,
                      "min-w-0 flex-1 basis-[calc(100%-1.5rem)] px-2.5 sm:basis-0",
                      !step.include && "text-muted-foreground line-through",
                    )}
                  />
                  <DateField
                    value={step.by ?? ""}
                    min={today}
                    max={deadline.due}
                    clearable
                    aria-label={t("Done by")}
                    onChange={(day) => change(index, { by: isDay(day) ? day : null })}
                    className={cn(BOX, "ml-6 w-[8.5rem] flex-none px-2 sm:ml-0")}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
              <p className="flex min-w-0 flex-1 items-start gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="mt-px size-3.5 flex-none" aria-hidden />
                {t("Drafted by the assistant. Nothing is added until you confirm.")}
              </p>
              <div className="ml-auto flex gap-2">
                <button type="button" className={BUTTON} onClick={onClose}>
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  className={PRIMARY_BUTTON}
                  disabled={chosen.length === 0}
                >
                  {tn(chosen.length, "Add {count} step", "Add {count} steps")}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}
