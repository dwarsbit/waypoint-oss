import { useState } from "react";
import { Dialog } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { t } from "@scholarkit/i18n";
import { gradeExample, readGrade, scaleLabel, scaleOf } from "@/lib/grades";
import { SCALES, type Course, type Scale } from "@/lib/year";
import { DialogButtons, Field, INPUT } from "./Forms";

export interface Grading {
  scale: Scale;
  pass: string;
  goal: string;
  credits: number | null;
}

/** How a course is graded: its scale, the lowest pass, a goal and its credits. */
export function GradingDialog({
  course,
  onSave,
  onClose,
}: {
  course: Course;
  onSave: (grading: Grading) => void;
  onClose: () => void;
}) {
  const [scale, setScale] = useState<Scale>(scaleOf(course));
  const [pass, setPass] = useState(course.pass ?? "");
  const [goal, setGoal] = useState(course.goal ?? "");
  const [credits, setCredits] = useState(course.credits ? String(course.credits) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const passHint = {
    ten: "5.5",
    percent: "50%",
    letters: "D",
    uk: "40",
  }[scale];
  return (
    <Dialog
      title={t("Grading of {course}", { course: course.title })}
      onClose={onClose}
    >
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (pass.trim() && readGrade(scale, pass) === null)
            return setProblem(
              t("The pass mark isn't a grade on {scale}.", {
                scale: scaleLabel(scale),
              }),
            );
          if (goal.trim() && readGrade(scale, goal) === null)
            return setProblem(
              t("The goal isn't a grade on {scale}.", { scale: scaleLabel(scale) }),
            );
          const worth = credits.trim()
            ? Number(credits.trim().replace(",", "."))
            : null;
          if (worth !== null && !(worth > 0 && worth < 1000))
            return setProblem(t("Give the credits as a number, such as 5 or 7.5."));
          onSave({ scale, pass: pass.trim(), goal: goal.trim(), credits: worth });
        }}
      >
        <Field label={t("Grades are given as")}>
          <Select
            value={scale}
            onChange={(next) => setScale(next as Scale)}
            aria-label={t("Grades are given as")}
            className={INPUT}
            options={SCALES.map((one) => ({ value: one, label: scaleLabel(one) }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("Passes from")}>
            <input
              value={pass}
              maxLength={20}
              onChange={(event) => setPass(event.target.value)}
              placeholder={passHint}
              className={INPUT}
            />
          </Field>
          <Field label={t("Your goal")}>
            <input
              value={goal}
              maxLength={20}
              onChange={(event) => setGoal(event.target.value)}
              placeholder={gradeExample(scale)}
              className={INPUT}
            />
          </Field>
        </div>
        <Field label={t("Credits")}>
          <input
            value={credits}
            inputMode="decimal"
            maxLength={6}
            onChange={(event) => setCredits(event.target.value)}
            placeholder={t("5")}
            className={INPUT}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          {t(
            "Leave Passes from empty for the usual pass mark. The goal is only for you.",
          )}
        </p>
        <DialogButtons label={t("Save")} onCancel={onClose} problem={problem} />
      </form>
    </Dialog>
  );
}
