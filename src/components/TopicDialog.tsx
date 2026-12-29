import { DateField } from "@scholarkit/editor/components/DateField";
import { useState } from "react";
import { Dialog } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { t } from "@scholarkit/i18n";
import type { TopicDraft } from "@/lib/use-degree";
import { isDay, type Check, type Course, type Day, type Topic } from "@/lib/year";
import { DialogButtons, Field, INPUT, TEXTAREA } from "./Forms";

const count = (value: string) => {
  const number = Number(value);
  return value.trim() !== "" && Number.isInteger(number) && number >= 0 ? number : null;
};

/** Adds a topic to a course, or changes one: its name, lecture, exam, what it covers and notes. */
export function TopicDialog({
  course,
  topic,
  onSave,
  onClose,
  extra,
}: {
  course: Course;
  /** The topic to change; none for a new one. */
  topic?: Topic;
  onSave: (draft: TopicDraft) => void;
  onClose: () => void;
  /** Left of the buttons, such as Delete. */
  extra?: React.ReactNode;
}) {
  const [title, setTitle] = useState(topic?.title ?? "");
  const [lecture, setLecture] = useState(topic?.lecture ?? "");
  const [exam, setExam] = useState(topic?.for ?? "");
  const [covers, setCovers] = useState(topic?.covers ?? "");
  const [notes, setNotes] = useState(topic?.notes ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const exams = course.deadlines.filter((deadline) => deadline.kind === "exam");

  return (
    <Dialog title={topic ? t("Edit topic") : t("Add topic")} onClose={onClose}>
      <form
        className="mt-3 grid w-[440px] max-w-full grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setProblem(t("Give it a name."));
          onSave({
            id: topic?.id,
            title: title.trim().replace(/\s+/g, " "),
            lecture: lecture.trim(),
            for: exam,
            covers: covers.trim().replace(/\s+/g, " "),
            notes: notes.trim(),
            checks: topic?.checks ?? [],
            otherLines: topic?.otherLines ?? [],
            otherCheckLines: topic?.otherCheckLines ?? [],
          });
        }}
      >
        <Field label={t("Name")} className="col-span-2">
          <input
            autoFocus
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("Regression assumptions")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Lecture or week, if any")}>
          <input
            value={lecture}
            maxLength={40}
            onChange={(event) => setLecture(event.target.value)}
            placeholder="5"
            className={INPUT}
          />
        </Field>
        <Field label={t("Exam")}>
          <Select
            value={exam}
            onChange={setExam}
            aria-label={t("Exam")}
            className={INPUT}
            options={[
              { value: "", label: t("Every exam") },
              ...exams.map((deadline) => ({
                value: deadline.title,
                label: deadline.title,
              })),
              // One the course no longer has, as the file names it.
              ...(exam && !exams.some((deadline) => deadline.title === exam)
                ? [{ value: exam, label: exam }]
                : []),
            ]}
          />
        </Field>
        <Field label={t("What it covers")} className="col-span-2">
          <input
            value={covers}
            maxLength={300}
            onChange={(event) => setCovers(event.target.value)}
            placeholder={t("Linearity, independence, equal variance, normal residuals")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Notes")} className="col-span-2">
          <textarea
            value={notes}
            rows={2}
            onChange={(event) => setNotes(event.target.value)}
            className={TEXTAREA}
          />
        </Field>
        <div className="col-span-2 -mt-1">
          <DialogButtons
            label={topic ? t("Save") : t("Add")}
            onCancel={onClose}
            problem={problem}
          >
            {extra}
          </DialogButtons>
        </div>
      </form>
    </Dialog>
  );
}

/** Adds a score to a topic: from what, how many of how many, on which day, what went wrong. */
export function ScoreDialog({
  topic,
  today,
  onSave,
  onClose,
}: {
  topic: Topic;
  today: Day;
  onSave: (check: Check) => void;
  onClose: () => void;
}) {
  const [source, setSource] = useState("");
  const [done, setDone] = useState("");
  const [total, setTotal] = useState("");
  const [on, setOn] = useState<string>(today);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <Dialog
      title={t("Add a score to {topic}", { topic: topic.title })}
      onClose={onClose}
    >
      <form
        className="mt-3 grid w-[420px] max-w-full grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!source.trim()) return setProblem(t("Say what the score is from."));
          const right = count(done);
          const out = count(total);
          if (right === null || !out || right > out)
            return setProblem(
              t("Fill in how many you got right, and out of how many."),
            );
          if (!isDay(on)) return setProblem(t("Fill in the day."));
          onSave({
            on,
            // The format joins its parts with " · ".
            source: source.trim().replace(/\s+/g, " ").replace(/·/g, "-"),
            score: { done: right, total: out },
            rating: null,
            note: note.trim().replace(/\s+/g, " "),
          });
        }}
      >
        <Field label={t("From")} className="col-span-2">
          <input
            autoFocus
            value={source}
            maxLength={120}
            onChange={(event) => setSource(event.target.value)}
            placeholder={t("Problem set 3")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Right")}>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={done}
            onChange={(event) => setDone(event.target.value)}
            placeholder="2"
            className={INPUT}
          />
        </Field>
        <Field label={t("Out of")}>
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={total}
            onChange={(event) => setTotal(event.target.value)}
            placeholder="5"
            className={INPUT}
          />
        </Field>
        <Field label={t("Day")}>
          <DateField value={on} max={today} onChange={setOn} className={INPUT} />
        </Field>
        <Field label={t("What went wrong, if anything")} className="col-span-2">
          <input
            value={note}
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("Mixed up equal variance and normal residuals")}
            className={INPUT}
          />
        </Field>
        <div className="col-span-2 -mt-1">
          <DialogButtons label={t("Add")} onCancel={onClose} problem={problem} />
        </div>
      </form>
    </Dialog>
  );
}
