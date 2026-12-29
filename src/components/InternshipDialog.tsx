import { useState, type ReactNode } from "react";
import { DateField } from "@scholarkit/editor/components/DateField";
import { Dialog } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { t, tn } from "@scholarkit/i18n";
import type { Internship } from "@scholarkit/degree/internship";
import type { Course, CourseColor, Day, Span } from "@/lib/year";
import {
  ColorPicker,
  DialogButtons,
  Field,
  INPUT,
  MoreOptions,
  spanProblem,
  useMoreOptions,
} from "./Forms";

/** The days a week a form offers: a working week at most, unless the file says more. */
const WORK_DAYS = [1, 2, 3, 4, 5];

/**
 * Adds an internship, or changes one: a course with its own first and last day, where it
 * is, how many days a week it takes and who supervises it. A new one can get the day its
 * report is due, which becomes a deadline of the course.
 */
export function InternshipDialog({
  course,
  first,
  color: firstColor,
  tabs,
  onSave,
  onClose,
  extra,
}: {
  /** The course that is the internship; null for a new one. */
  course: Course | null;
  /** The days a new internship starts with. */
  first: Span;
  /** The color a new internship starts with. */
  color: CourseColor;
  /** Over the form: what Add to curriculum adds, a course, a thesis or an internship. */
  tabs?: ReactNode;
  /** `report` is the day a new internship's report is due, or empty for none. */
  onSave: (
    title: string,
    color: CourseColor,
    internship: Internship,
    report: Day | "",
  ) => void;
  onClose: () => void;
  /** At the foot, on the left: Delete for an internship that exists. */
  extra?: ReactNode;
}) {
  const internship = course?.internship ?? null;
  const [title, setTitle] = useState(course?.title ?? "");
  const [where, setWhere] = useState(internship?.where ?? "");
  const [starts, setStarts] = useState<string>(internship?.starts ?? first.starts);
  const [ends, setEnds] = useState<string>(internship?.ends ?? first.ends);
  const [color, setColor] = useState(course?.color ?? firstColor);
  const [days, setDays] = useState(internship?.days ?? null);
  const [supervisor, setSupervisor] = useState(internship?.supervisor ?? "");
  const [report, setReport] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [more, toggleMore] = useMoreOptions(Boolean(course));
  return (
    <Dialog
      title={course ? t("Edit internship") : t("Add to curriculum")}
      onClose={onClose}
    >
      {tabs}
      <form
        className="mt-3 grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setProblem(t("Give the internship a name."));
          const wrong = spanProblem(starts, ends);
          if (wrong) return setProblem(wrong);
          onSave(
            title.trim(),
            color,
            {
              where: where.trim(),
              starts,
              ends,
              days,
              supervisor: supervisor.trim(),
              notes: internship?.notes ?? "",
              otherLines: internship?.otherLines ?? [],
            },
            report,
          );
        }}
      >
        <Field label={t("Name")} className="col-span-2">
          <input
            autoFocus
            data-first-focus
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("Research internship")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Where")} className="col-span-2">
          <input
            value={where}
            maxLength={120}
            onChange={(event) => setWhere(event.target.value)}
            placeholder={t("Company or organization")}
            className={INPUT}
          />
        </Field>
        <Field label={t("First day")}>
          <DateField value={starts} onChange={setStarts} className={INPUT} />
        </Field>
        <Field label={t("Last day")}>
          <DateField
            value={ends}
            min={starts || undefined}
            onChange={setEnds}
            className={INPUT}
          />
        </Field>
        <div className="col-span-2">
          <span className="mb-1 block text-xs font-medium text-muted-foreground">
            {t("Color")}
          </span>
          <ColorPicker value={color} onChange={setColor} />
        </div>
        <MoreOptions open={more} onToggle={toggleMore} />
        {more && (
          <>
            <Field label={t("Days a week")}>
              <Select
                value={days ? String(days) : ""}
                onChange={(next) => setDays(next ? Number(next) : null)}
                aria-label={t("Days a week")}
                className={INPUT}
                options={[
                  { value: "", label: t("Not set") },
                  ...[
                    ...WORK_DAYS,
                    ...(days && !WORK_DAYS.includes(days) ? [days] : []),
                  ].map((count) => ({
                    value: String(count),
                    label: tn(count, "{count} day", "{count} days", { count }),
                  })),
                ]}
              />
            </Field>
            <Field label={t("Supervisor")}>
              <input
                value={supervisor}
                maxLength={120}
                onChange={(event) => setSupervisor(event.target.value)}
                placeholder={t("Dr. Bakker")}
                className={INPUT}
              />
            </Field>
            {!course && (
              <Field label={t("Report due")} className="col-span-2">
                <DateField
                  value={report}
                  min={starts || undefined}
                  clearable
                  placeholder={t("No report")}
                  onChange={setReport}
                  className={INPUT}
                />
              </Field>
            )}
          </>
        )}
        <div className="col-span-2 -mt-1">
          <DialogButtons
            label={course ? t("Save") : t("Add internship")}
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
