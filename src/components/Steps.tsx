import { useState } from "react";
import { Plus, X } from "lucide-react";
import { DateField } from "@scholarkit/editor/components/DateField";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { monthDay } from "@/lib/labels";
import { isDay, type Day, type Step } from "@/lib/year";
import { BOX } from "./Forms";

const byDay = (steps: Step[]) =>
  [...steps].sort((a, b) => (a.by ?? "9999").localeCompare(b.by ?? "9999"));

/** Steps to tick off, each with its day, and a row to add one. */
export function Steps({
  steps,
  today,
  due,
  onChange,
  placeholder,
}: {
  steps: Step[];
  today: Day;
  /** The last day a new step can have. */
  due?: Day;
  onChange: (change: (steps: Step[]) => Step[]) => void;
  /** An example of a step. */
  placeholder: string;
}) {
  return (
    <>
      <StepList steps={steps} today={today} onChange={onChange} />
      <AddStep
        due={due}
        placeholder={placeholder}
        onAdd={(step) => onChange((all) => byDay([...all, step]))}
      />
    </>
  );
}

/** The steps themselves, without a row to add one. */
export function StepList({
  steps,
  today,
  onChange,
}: {
  steps: Step[];
  today: Day;
  onChange: (change: (steps: Step[]) => Step[]) => void;
}) {
  return (
    <ul className="mt-2">
      {steps.map((step, index) => {
        const late = !step.done && step.by !== null && step.by < today;
        const due = !step.done && step.by === today;
        return (
          <li key={index} className="group flex min-h-8 items-center gap-2.5">
            <input
              type="checkbox"
              checked={step.done}
              aria-label={step.text}
              onChange={() =>
                onChange((all) =>
                  all.map((one, i) =>
                    i === index ? { ...one, done: !one.done } : one,
                  ),
                )
              }
              className="size-4 flex-none accent-[var(--primary-fill)]"
            />
            <span
              className={cn(
                "min-w-0 flex-1 text-[13px]",
                step.done && "text-muted-foreground line-through",
              )}
            >
              {step.text}
            </span>
            {step.by && (
              <span
                className={cn(
                  "flex-none text-xs text-muted-foreground tabular-nums group-hover:hidden",
                  late && "font-medium text-destructive",
                  due && "font-medium text-warning",
                )}
              >
                {due ? t("Today") : monthDay(step.by)}
              </span>
            )}
            <button
              type="button"
              aria-label={t("Remove step {step}", { step: step.text })}
              title={t("Remove step")}
              onClick={() => onChange((all) => all.filter((_, i) => i !== index))}
              className="hidden size-6 flex-none place-items-center rounded-md text-muted-foreground group-hover:grid hover:bg-muted hover:text-foreground focus-visible:grid"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A date beside the step's name: as wide as a date, never the whole row. */
const DATE_INPUT = cn(BOX, "w-[8.5rem] flex-none px-2");

function AddStep({
  due,
  placeholder,
  onAdd,
}: {
  due?: Day;
  placeholder: string;
  onAdd: (step: Step) => void;
}) {
  const [text, setText] = useState("");
  const [by, setBy] = useState("");
  return (
    <form
      className="mt-2 flex gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        onAdd({ text: text.trim(), by: isDay(by) ? by : null, done: false });
        setText("");
        setBy("");
      }}
    >
      <input
        value={text}
        maxLength={160}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        aria-label={t("Step")}
        className={cn(BOX, "flex-1 px-2.5")}
      />
      <DateField
        value={by}
        max={due}
        clearable
        placeholder={t("Done by")}
        onChange={setBy}
        aria-label={t("Done by")}
        className={DATE_INPUT}
      />
      <button
        type="submit"
        aria-label={t("Add step")}
        title={t("Add step")}
        className="grid size-8 flex-none place-items-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </form>
  );
}

/** A panel's small button. */
export function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}
