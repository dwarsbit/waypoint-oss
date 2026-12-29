import { useEffect, useState } from "react";
import { BookOpen, Info } from "lucide-react";
import type { BinderStatus, WaypointReadingsResponse } from "@scholarkit/contracts";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  useBinderSource,
  type CitableBinder,
} from "@scholarkit/editor/references/binders";
import { t, tn } from "@scholarkit/i18n";
import { binderStatusLabel } from "@/lib/binder-links";
import type { BinderWriter } from "@/lib/binder-writes";
import { courseColor, shortDay } from "@/lib/labels";
import type { BinderRef, Course, TrackerItem } from "@/lib/year";
import { Field, INPUT } from "./Forms";

/** A course's readings that aren't linked to Binder yet, by day. */
export const unlinkedReadings = (course: Course): TrackerItem[] =>
  course.items
    .filter((item) => item.kind === "reading" && !item.binder)
    .sort((a, b) => a.on.localeCompare(b.on));

const NEW = "new";
const STARTS: BinderStatus[] = ["to-read", "inbox", "reading"];

/**
 * Add readings to a binder: the course's readings that aren't in Binder yet go to a binder of
 * the account, or to a new one named after the course. Those with a DOI or ISBN are looked up
 * first. Each then keeps its item (`Binder`), so its status shows here and goes both ways.
 */
export function ReadingsDialog({
  courses,
  course: startCourse,
  writer,
  onAdded,
  onClose,
}: {
  /** The courses that have readings to add. */
  courses: Course[];
  course: string;
  writer: BinderWriter;
  /** Each added reading, by its id in the course, with the item it now is. */
  onAdded: (course: string, links: Array<{ id: string; ref: BinderRef }>) => void;
  onClose: () => void;
}) {
  const source = useBinderSource();
  const [coursePath, setCoursePath] = useState(startCourse);
  const course = courses.find((one) => one.path === coursePath) ?? courses[0];
  const readings = course ? unlinkedReadings(course) : [];
  const [binders, setBinders] = useState<CitableBinder[] | null>(null);
  const [binder, setBinder] = useState(NEW);
  const [status, setStatus] = useState<BinderStatus>("to-read");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<WaypointReadingsResponse | null>(null);

  useEffect(() => {
    let current = true;
    source?.binders().then(
      (found) => current && setBinders(found.filter((one) => !one.shared)),
      () => current && setBinders([]),
    );
    return () => {
      current = false;
    };
  }, [source]);

  const chosen = readings.filter((reading) => !off.has(reading.id));
  const newName = course?.title ?? "";

  const add = async () => {
    if (!course || chosen.length === 0) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await writer.addReadings({
        binder: binder === NEW ? { name: newName } : { id: binder },
        status,
        readings: chosen.map((reading) => ({
          title: reading.title,
          doi: reading.doi ?? "",
          isbn: reading.isbn ?? "",
        })),
      });
      onAdded(
        course.path,
        answer.readings.map((item, n) => ({
          id: chosen[n].id,
          ref: { binder: answer.binder.id, item: item.item, path: item.path },
        })),
      );
      setDone(answer);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    const looked = done.readings.filter((one) => one.found === "looked-up").length;
    const already = done.readings.filter((one) => one.found === "already").length;
    return (
      <Dialog
        title={t("Added to {binder}", { binder: done.binder.name })}
        onClose={onClose}
      >
        <div className="mt-2 w-[420px] max-w-full space-y-2 text-[13px]">
          <p>
            {tn(
              done.readings.length,
              "{count} reading is now in Binder. Its status shows in the tracker.",
              "{count} readings are now in Binder. Their status shows in the tracker.",
            )}
          </p>
          {(looked > 0 || already > 0) && (
            <p className="text-muted-foreground">
              {[
                looked > 0 &&
                  tn(
                    looked,
                    "{count} was looked up by its DOI or ISBN.",
                    "{count} were looked up by their DOI or ISBN.",
                  ),
                already > 0 &&
                  tn(
                    already,
                    "{count} was in the binder already.",
                    "{count} were in the binder already.",
                  ),
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          )}
          <p className="text-muted-foreground">
            {t(
              "From now on, a reading you finish here is Processed in Binder, and one you process in Binder is done here.",
            )}
          </p>
          <div className="flex justify-end pt-2">
            <button type="button" className={PRIMARY_BUTTON} onClick={onClose}>
              {t("Close")}
            </button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={t("Add readings to a binder")} onClose={onClose}>
      <form
        className="readings-to-binder mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem]">
          {courses.length > 1 ? (
            <Field label={t("Course")}>
              <Select
                value={course?.path ?? ""}
                onChange={(path) => {
                  setCoursePath(path);
                  setOff(new Set());
                }}
                aria-label={t("Course")}
                className={INPUT}
                options={courses.map((one) => ({
                  value: one.path,
                  label: one.title,
                  icon: (
                    <span
                      className="size-2 rounded-full"
                      style={{ background: courseColor(one.color) }}
                    />
                  ),
                }))}
              />
            </Field>
          ) : null}
          <Field
            label={t("Binder")}
            className={cn(courses.length <= 1 && "sm:col-span-2")}
          >
            <Select
              value={binder}
              onChange={setBinder}
              aria-label={t("Binder")}
              className={INPUT}
              options={[
                { value: NEW, label: t("New binder: {name}", { name: newName }) },
                ...(binders ?? []).map((one) => ({ value: one.id, label: one.name })),
              ]}
            />
          </Field>
          <Field label={t("Status in Binder")}>
            <Select
              value={status}
              onChange={(next) => setStatus(next as BinderStatus)}
              aria-label={t("Status in Binder")}
              className={INPUT}
              options={STARTS.map((one) => ({
                value: one,
                label: binderStatusLabel(one),
              }))}
            />
          </Field>
        </div>

        <p className="mt-4 mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          {t("Readings")}
          <span className="rounded-full bg-tint-soft px-1.5 text-2xs text-tint-foreground">
            {chosen.length}
          </span>
        </p>
        {readings.length === 0 ? (
          <p className="rounded-lg border px-3 py-4 text-center text-[13px] text-muted-foreground">
            {t("Every reading of this course is in Binder already.")}
          </p>
        ) : (
          <ul className="max-h-[50vh] overflow-y-auto rounded-lg border">
            {readings.map((reading) => {
              const id = reading.doi?.trim()
                ? t("DOI {id}", { id: reading.doi.trim() })
                : reading.isbn?.trim()
                  ? t("ISBN {id}", { id: reading.isbn.trim() })
                  : t("No DOI or ISBN");
              const byTitle = !reading.doi?.trim() && !reading.isbn?.trim();
              return (
                <li
                  key={reading.id}
                  className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0"
                >
                  <input
                    type="checkbox"
                    checked={!off.has(reading.id)}
                    onChange={(event) =>
                      setOff((current) => {
                        const next = new Set(current);
                        if (event.target.checked) next.delete(reading.id);
                        else next.add(reading.id);
                        return next;
                      })
                    }
                    aria-label={reading.title}
                    className="size-4 flex-none accent-[var(--primary)]"
                  />
                  <span className="grid size-7 flex-none place-items-center rounded-md bg-muted">
                    <BookOpen className="size-3.5 text-muted-foreground" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px]" title={reading.title}>
                      {reading.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {shortDay(reading.on)} · {id}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex-none rounded-full px-2 py-0.5 text-2xs font-medium",
                      byTitle
                        ? "bg-warning/15 text-warning"
                        : "bg-success/10 text-success",
                    )}
                  >
                    {byTitle ? t("By title") : t("Looked up")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {problem && (
          <p className="mt-3 text-xs text-destructive" role="alert">
            {problem}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
            <Info className="size-3.5 flex-none" aria-hidden />
            {t("Details are looked up by DOI and ISBN before anything is added.")}
          </p>
          <button type="button" onClick={onClose} className={BUTTON}>
            {t("Not now")}
          </button>
          <button
            type="submit"
            className={PRIMARY_BUTTON}
            disabled={busy || chosen.length === 0}
          >
            {busy
              ? t("Adding…")
              : tn(chosen.length, "Add {count} reading", "Add {count} readings")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
