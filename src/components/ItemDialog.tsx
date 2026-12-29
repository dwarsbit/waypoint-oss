import { DateField } from "@scholarkit/editor/components/DateField";
import { useState } from "react";
import { Dialog } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { t } from "@scholarkit/i18n";
import { courseColor, itemLabel } from "@/lib/labels";
import { ITEM_ICONS } from "./ItemParts";
import type { ItemDraft } from "@/lib/use-degree";
import {
  addDays,
  isDay,
  ITEM_KINDS,
  type Course,
  type Day,
  type ItemKind,
  type TrackerItem,
} from "@/lib/year";
import { BinderPicker } from "./BinderPicker";
import {
  DialogButtons,
  Field,
  INPUT,
  MoreOptions,
  Segments,
  TEXTAREA,
  useMoreOptions,
} from "./Forms";

/** The most weeks a repeating item is added for: a year. */
const MAX_WEEKS = 53;

const count = (value: string) => {
  const number = Number(value);
  return value.trim() !== "" && Number.isInteger(number) && number >= 0 ? number : null;
};

/**
 * Adds a reading, exercise or lecture to a course, or changes one. What it is comes first,
 * as three buttons, and decides the fields under it: a reading or an exercise asks how many
 * pages or questions it has, a lecture its time and room and, for a new one, until when it
 * comes back every week. What few entries need waits under More options.
 */
export function ItemDialog({
  courses,
  course: startCourse,
  item,
  day,
  kind: startKind = "reading",
  onSave,
  onClose,
  extra,
}: {
  courses: Course[];
  /** The course it is in, or the one to add it to. */
  course: string;
  /** The item to change; none for a new one. */
  item?: TrackerItem;
  /** The day a new one is on. */
  day: Day;
  kind?: ItemKind;
  /** Saves the items: one, or one a week for a repeating new one. */
  onSave: (course: string, drafts: ItemDraft[]) => void;
  onClose: () => void;
  /** Left of the buttons, such as Delete. */
  extra?: React.ReactNode;
}) {
  const [course, setCourse] = useState(startCourse);
  const [title, setTitle] = useState(item?.title ?? "");
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? startKind);
  const [on, setOn] = useState<string>(item?.on ?? day);
  const [time, setTime] = useState(item?.time ?? "");
  const [done, setDone] = useState(item?.progress ? String(item.progress.done) : "");
  const [total, setTotal] = useState(item?.progress ? String(item.progress.total) : "");
  const [takes, setTakes] = useState(item?.takes ? String(item.takes) : "");
  const [where, setWhere] = useState(item?.where ?? "");
  const [recording, setRecording] = useState(item?.recording ?? "");
  const [towards, setTowards] = useState(item?.for ?? "");
  const [binder, setBinder] = useState(item?.binder ?? null);
  const [workId, setWorkId] = useState(item?.doi ?? item?.isbn ?? "");
  const [until, setUntil] = useState("");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [more, toggleMore] = useMoreOptions(Boolean(item));

  const deadlines = courses.find((entry) => entry.path === course)?.deadlines ?? [];
  const counted = kind !== "lecture";

  return (
    <Dialog title={item ? t("Edit item") : t("Add to tracker")} onClose={onClose}>
      <form
        className="mt-3 grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setProblem(t("Give it a name."));
          if (!isDay(on)) return setProblem(t("Fill in the day it is on."));
          const pages = count(total);
          const read = count(done) ?? 0;
          if (counted && total.trim() && !pages)
            return setProblem(
              kind === "exercise"
                ? t("Fill in how many questions there are.")
                : t("Fill in how many pages there are."),
            );
          const minutes = count(takes);
          if (takes.trim() && !minutes)
            return setProblem(t("Fill in how long it takes in minutes."));
          if (until && (!isDay(until) || until < on))
            return setProblem(t("The last week comes before the first."));
          const draft: ItemDraft = {
            id: item?.id,
            title: title.trim().replace(/\s+/g, " "),
            kind,
            on,
            time: time || null,
            progress:
              counted && pages ? { done: Math.min(read, pages), total: pages } : null,
            takes: minutes || null,
            where: kind === "lecture" ? where.trim() : "",
            recording: kind === "lecture" ? recording.trim() : "",
            for: towards,
            binder: kind === "reading" ? binder : null,
            // The lecture's notes page stays linked: Take notes links it, not this dialog.
            page: kind === "lecture" ? (item?.page ?? null) : null,
            ...(kind === "reading" ? splitWorkId(workId) : {}),
            ...(item?.quiz ? { quiz: item.quiz } : {}),
            done: item?.done ?? null,
            notes: notes.trim(),
            otherLines: item?.otherLines ?? [],
          };
          const drafts = [draft];
          if (!item && until)
            for (let week = 1; week < MAX_WEEKS; week++) {
              const next = addDays(on, week * 7);
              if (next > until) break;
              drafts.push({ ...draft, on: next });
            }
          onSave(course, drafts);
        }}
      >
        <Segments
          label={t("Kind")}
          className="col-span-2"
          chosen={kind}
          onChoose={setKind}
          options={ITEM_KINDS.map((id) => ({
            id,
            label: itemLabel(id),
            icon: ITEM_ICONS[id],
          }))}
        />
        <Field label={t("Name")} className="col-span-2">
          <input
            autoFocus
            data-first-focus
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={
              kind === "lecture"
                ? t("Lecture 7: Predictive coding")
                : kind === "exercise"
                  ? t("Problem set 4")
                  : t("Clark (2013), Whatever next?")
            }
            className={INPUT}
          />
        </Field>
        <Field label={t("Course")} className="col-span-2">
          <Select
            value={course}
            onChange={(next) => {
              setCourse(next);
              setTowards("");
            }}
            aria-label={t("Course")}
            className={INPUT}
            options={courses.map((entry) => ({
              value: entry.path,
              label: entry.title,
              icon: (
                <span
                  className="size-2 flex-none rounded-full"
                  style={{ background: courseColor(entry.color) }}
                />
              ),
            }))}
          />
        </Field>
        <Field label={t("Day")}>
          <DateField value={on} onChange={setOn} className={INPUT} />
        </Field>
        {counted ? (
          <Field label={kind === "exercise" ? t("Questions") : t("Pages")}>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              value={total}
              onChange={(event) => setTotal(event.target.value)}
              placeholder={kind === "exercise" ? "6" : "24"}
              className={INPUT}
            />
          </Field>
        ) : (
          <>
            <Field label={t("Time")}>
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={INPUT}
              />
            </Field>
            <Field label={t("Where")} className={item ? "col-span-2" : undefined}>
              <input
                value={where}
                maxLength={120}
                onChange={(event) => setWhere(event.target.value)}
                placeholder={t("Room C1.12")}
                className={INPUT}
              />
            </Field>
            {!item && (
              <Field label={t("Every week until")}>
                <DateField
                  value={until}
                  min={on}
                  clearable
                  placeholder={t("Doesn't repeat")}
                  onChange={setUntil}
                  className={INPUT}
                />
              </Field>
            )}
          </>
        )}
        <MoreOptions open={more} onToggle={toggleMore} />
        {more && (
          <>
            {counted ? (
              <>
                <Field label={t("Time, if any")}>
                  <input
                    type="time"
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className={INPUT}
                  />
                </Field>
                <Field
                  label={kind === "exercise" ? t("Questions done") : t("Pages read")}
                >
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={done}
                    onChange={(event) => setDone(event.target.value)}
                    placeholder="0"
                    className={INPUT}
                  />
                </Field>
              </>
            ) : (
              <Field label={t("Recording, if any")}>
                <input
                  value={recording}
                  maxLength={500}
                  onChange={(event) => setRecording(event.target.value)}
                  placeholder={t("A link, or yes")}
                  className={INPUT}
                />
              </Field>
            )}
            <Field label={t("Takes, in minutes")}>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={takes}
                onChange={(event) => setTakes(event.target.value)}
                placeholder="40"
                className={INPUT}
              />
            </Field>
            <Field
              label={t("For a deadline")}
              className={counted ? undefined : "col-span-2"}
            >
              <Select
                value={towards}
                onChange={setTowards}
                aria-label={t("For a deadline")}
                className={INPUT}
                options={[
                  { value: "", label: t("None") },
                  ...deadlines.map((deadline) => ({
                    value: deadline.title,
                    label: deadline.title,
                  })),
                  // One the course no longer has, as the file names it.
                  ...(towards &&
                  !deadlines.some((deadline) => deadline.title === towards)
                    ? [{ value: towards, label: towards }]
                    : []),
                ]}
              />
            </Field>
            {kind === "reading" && (
              <BinderPickerField
                value={binder}
                start={title}
                onChange={(ref, work) => {
                  setBinder(ref);
                  if (work && !title.trim()) setTitle(work.title);
                }}
              />
            )}
            {kind === "reading" && !binder && (
              <Field label={t("DOI or ISBN, if any")} className="col-span-2">
                <input
                  value={workId}
                  maxLength={220}
                  onChange={(event) => setWorkId(event.target.value)}
                  placeholder="10.1017/S0140525X12000477"
                  className={INPUT}
                />
              </Field>
            )}
            {!item && counted && (
              <Field
                label={t("Every week until, if it repeats")}
                className="col-span-2"
              >
                <DateField
                  value={until}
                  min={on}
                  clearable
                  placeholder={t("Doesn't repeat")}
                  onChange={setUntil}
                  className={INPUT}
                />
              </Field>
            )}
            <Field label={t("Notes")} className="col-span-2">
              <textarea
                value={notes}
                rows={2}
                onChange={(event) => setNotes(event.target.value)}
                className={TEXTAREA}
              />
            </Field>
          </>
        )}
        <div className="col-span-2 -mt-1">
          <DialogButtons
            label={item ? t("Save") : t("Add")}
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

/** The Binder item field, labelled, when there is one to show. */
function BinderPickerField(props: React.ComponentProps<typeof BinderPicker>) {
  return (
    <div className="col-span-2 empty:hidden">
      <BinderPicker {...props} />
    </div>
  );
}

/** A DOI or an ISBN as typed: an ISBN is 10 or 13 digits (the last of 10 may be X). */
export function splitWorkId(value: string): { doi?: string; isbn?: string } {
  const text = value.trim();
  if (!text) return {};
  const digits = text.replace(/^isbn:?\s*/i, "").replace(/[\s-]/g, "");
  return /^(\d{9}[\dXx]|\d{13})$/.test(digits)
    ? { isbn: digits.toUpperCase() }
    : { doi: text };
}
