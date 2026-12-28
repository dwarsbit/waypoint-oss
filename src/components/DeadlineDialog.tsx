import { DateField } from "@scholarkit/editor/components/DateField";
import { useState } from "react";
import { Dialog } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { t } from "@scholarkit/i18n";
import { courseColor, kindLabel, statusLabel } from "@/lib/labels";
import {
  isDay,
  KINDS,
  STATUSES,
  type Course,
  type Deadline,
  type DeadlineKind,
  type DeadlineStatus,
} from "@/lib/year";
import type { DeadlineDraft } from "@/lib/use-degree";
import {
  DialogButtons,
  Field,
  INPUT,
  MoreOptions,
  TEXTAREA,
  useMoreOptions,
} from "./Forms";

/**
 * Adds a deadline to a course, or changes one: its name, course, kind, day
 * and time, weight, status, length, how to hand it in and notes.
 */
export function DeadlineDialog({
  courses,
  course: startCourse,
  deadline,
  onSave,
  onClose,
}: {
  courses: Course[];
  /** The course it is in, or the one to add it to. */
  course: string;
  /** The deadline to change; none for a new one. */
  deadline?: Deadline;
  onSave: (course: string, draft: DeadlineDraft) => void;
  onClose: () => void;
}) {
  const [course, setCourse] = useState(startCourse);
  const [title, setTitle] = useState(deadline?.title ?? "");
  const [kind, setKind] = useState<DeadlineKind>(deadline?.kind ?? "hand-in");
  const [due, setDue] = useState<string>(deadline?.due ?? "");
  const [time, setTime] = useState(deadline?.time ?? "");
  const [weight, setWeight] = useState(deadline?.weight ?? "");
  const [grade, setGrade] = useState(deadline?.grade ?? "");
  const [status, setStatus] = useState<DeadlineStatus>(
    deadline?.status ?? "not-started",
  );
  const [length, setLength] = useState(deadline?.length ?? "");
  const [handIn, setHandIn] = useState(deadline?.handIn ?? "");
  const [notes, setNotes] = useState(deadline?.notes ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [more, toggleMore] = useMoreOptions(Boolean(deadline));

  return (
    <Dialog title={deadline ? t("Edit deadline") : t("New deadline")} onClose={onClose}>
      <form
        className="mt-3 grid w-[460px] max-w-full grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setProblem(t("Give the deadline a name."));
          if (!isDay(due)) return setProblem(t("Fill in the day it is due."));
          onSave(course, {
            id: deadline?.id,
            title: title.trim().replace(/\s+/g, " "),
            kind,
            due,
            time: time || null,
            weight: weight.trim(),
            grade: grade.trim().replace(/\s+/g, " "),
            status,
            length: length.trim(),
            handIn: handIn.trim(),
            notes: notes.trim(),
            steps: deadline?.steps ?? [],
            otherLines: deadline?.otherLines ?? [],
            otherPlanLines: deadline?.otherPlanLines ?? [],
          });
        }}
      >
        <Field label={t("Name")} className="col-span-2">
          <input
            autoFocus
            value={title}
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("Literature review")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Course")}>
          <Select
            value={course}
            onChange={setCourse}
            aria-label={t("Course")}
            className="w-full"
            options={courses.map((entry) => ({
              value: entry.path,
              label: entry.title,
              icon: (
                <span
                  className="size-2 rounded-full"
                  style={{ background: courseColor(entry.color) }}
                />
              ),
            }))}
          />
        </Field>
        <Field label={t("Kind")}>
          <Select
            value={kind}
            onChange={setKind}
            aria-label={t("Kind")}
            className="w-full"
            options={KINDS.map((value) => ({ value, label: kindLabel(value) }))}
          />
        </Field>
        <Field label={t("Due")}>
          <DateField value={due} onChange={setDue} className={INPUT} />
        </Field>
        <MoreOptions open={more} onToggle={toggleMore} />
        {more && (
          <>
            <Field label={t("Time, if any")}>
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={INPUT}
              />
            </Field>
            <Field label={t("Weight")}>
              <input
                value={weight}
                maxLength={40}
                onChange={(event) => setWeight(event.target.value)}
                placeholder={t("25% or pass or fail")}
                className={INPUT}
              />
            </Field>
            <Field label={t("Grade, once marked")}>
              <input
                value={grade}
                maxLength={20}
                onChange={(event) => setGrade(event.target.value)}
                placeholder={t("7.5, 82% or B+")}
                className={INPUT}
              />
            </Field>
            <Field label={t("Status")}>
              <Select
                value={status}
                onChange={setStatus}
                aria-label={t("Status")}
                className="w-full"
                options={STATUSES.map((value) => ({
                  value,
                  label: statusLabel(value),
                }))}
              />
            </Field>
            <Field label={t("Length")}>
              <input
                value={length}
                maxLength={120}
                onChange={(event) => setLength(event.target.value)}
                placeholder={t("2,500 words, APA 7")}
                className={INPUT}
              />
            </Field>
            <Field label={t("Hand in")} className="col-span-2">
              <input
                value={handIn}
                maxLength={120}
                onChange={(event) => setHandIn(event.target.value)}
                placeholder={t("PDF via the course page")}
                className={INPUT}
              />
            </Field>
            <Field label={t("Notes")} className="col-span-2">
              <textarea
                value={notes}
                rows={3}
                onChange={(event) => setNotes(event.target.value)}
                className={TEXTAREA}
              />
            </Field>
          </>
        )}
        <div className="col-span-2 -mt-1">
          <DialogButtons
            label={deadline ? t("Save") : t("Add deadline")}
            onCancel={onClose}
            problem={problem}
          />
        </div>
      </form>
    </Dialog>
  );
}
