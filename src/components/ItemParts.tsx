import {
  BookMarked,
  BookOpen,
  PencilLine,
  Presentation,
  RotateCcw,
} from "lucide-react";
import { BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatDate, t, tn } from "@scholarkit/i18n";
import { duration, progressLabel, weekday } from "@/lib/labels";
import { binderStatusLabel, openInBinder, useBinderState } from "@/lib/binder-links";
import type { DatedItem } from "@/lib/tracker";
import { dateOf, type Day, type ItemKind, type TrackerItem } from "@/lib/year";

export const ITEM_ICONS = {
  reading: BookOpen,
  exercise: PencilLine,
  lecture: Presentation,
} satisfies Record<ItemKind, unknown>;

/** The key of an item in the lists: its course and id. */
export const itemKey = (entry: DatedItem) => `${entry.course.path}#${entry.item.id}`;

/** The box that ticks an item off. */
export function DoneBox({
  item,
  onToggle,
}: {
  item: TrackerItem;
  onToggle: () => void;
}) {
  return (
    <input
      type="checkbox"
      checked={item.done !== null}
      onChange={onToggle}
      onClick={(event) => event.stopPropagation()}
      aria-label={
        item.done !== null
          ? t("{name}, done", { name: item.title })
          : t("Mark {name} as done", { name: item.title })
      }
      className="size-4 flex-none cursor-pointer accent-[var(--primary-fill)]"
    />
  );
}

/** A thin bar for how far something is. */
export function Bar({
  done,
  total,
  className,
}: {
  done: number;
  total: number;
  className?: string;
}) {
  const share = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <span
      className={cn("block h-1 overflow-hidden rounded-full bg-muted", className)}
      aria-hidden
    >
      <span
        className="block h-full rounded-full bg-tint"
        style={{ width: `${Math.round(share * 100)}%` }}
      />
    </span>
  );
}

/** How far an item is, in words: "12 of 24 pages", "Recording, 1 h 35 min", "Attended". */
export function progressText(item: TrackerItem): string {
  if (item.kind === "lecture") {
    if (item.recording.trim())
      return item.done !== null
        ? t("Watched")
        : item.takes
          ? t("Recording, {length}", { length: duration(item.takes) })
          : t("Recording");
    if (item.done !== null) return t("Attended");
    return item.where;
  }
  if (!item.progress) return item.done !== null ? t("Done") : "";
  const done = item.done !== null ? item.progress.total : item.progress.done;
  return progressLabel(item.kind, done, item.progress.total);
}

/** When an item is, seen from today: "Done Mon", "Today", "Wed", "Tue 09:00". */
export function whenText(item: TrackerItem, today: Day): string {
  if (item.done === today) return t("Done today");
  if (item.done !== null) return t("Done {day}", { day: weekday(item.done) });
  const day = item.on === today ? t("Today") : weekday(item.on);
  return item.time ? t("{day} {time}", { day, time: item.time }) : day;
}

/** Where an item opens: a teacher's quiz or assignment, or a lecture's recording when that is a link. */
export function itemLink(item: TrackerItem): { href: string; label: string } | null {
  if (item.quiz) return { href: item.quiz, label: t("Open in Primer") };
  const value = item.recording.trim();
  return /^https?:\/\/\S+$/i.test(value)
    ? { href: value, label: t("Open the recording") }
    : null;
}

/**
 * What slipped from earlier days, with the offer to move it to the day with the most room.
 */
export function SlippedBanner({
  entries,
  to,
  today,
  onMove,
  onDismiss,
}: {
  entries: DatedItem[];
  /** The day to move them to. */
  to: Day;
  today: Day;
  onMove: () => void;
  onDismiss: () => void;
}) {
  const courses = new Set(entries.map((entry) => entry.course.path));
  const course = courses.size === 1 ? entries[0].course.title : null;
  const day = to === today ? null : formatDate(dateOf(to), { weekday: "long" });
  const said = course
    ? tn(
        entries.length,
        "{count} thing from earlier isn't done yet in {course}.",
        "{count} things from earlier aren't done yet in {course}.",
        { course },
      )
    : tn(
        entries.length,
        "{count} thing from earlier isn't done yet.",
        "{count} things from earlier aren't done yet.",
      );
  const offer =
    day === null
      ? tn(entries.length, "Do it today?", "Do them today?")
      : tn(
          entries.length,
          "Move it to {day}, where you have room?",
          "Move them to {day}, where you have room?",
          { day },
        );
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]"
    >
      <RotateCcw className="size-3.5 flex-none text-tint-foreground" aria-hidden />
      <span className="min-w-0 flex-1 basis-60">
        {said} {offer}
      </span>
      <span className="flex flex-none gap-2">
        <button type="button" className={BUTTON} onClick={onDismiss}>
          {t("Not now")}
        </button>
        <button type="button" className={PRIMARY_BUTTON} onClick={onMove}>
          {day === null ? t("Move to today") : t("Move to {day}", { day })}
        </button>
      </span>
    </div>
  );
}

/** A reading's Binder item: how far it is there, and a click opens it in Binder. */
export function BinderChip({
  item,
  className,
}: {
  item: TrackerItem;
  className?: string;
}) {
  const state = useBinderState(item.binder);
  const ref = item.binder;
  if (!ref) return null;
  const label =
    state?.state === "missing"
      ? t("Not in Binder now")
      : state?.work?.status
        ? binderStatusLabel(state.work.status)
        : t("In Binder");
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        openInBinder(ref, state?.work);
      }}
      title={t("Open in Binder")}
      aria-label={t("Open in Binder: {status}", { status: label })}
      className={cn(
        "inline-flex h-5 flex-none items-center gap-1 rounded-[5px] bg-[var(--binder-soft)] px-1.5 text-2xs font-semibold whitespace-nowrap text-[var(--binder)] hover:underline",
        className,
      )}
    >
      <BookMarked className="size-3" aria-hidden />
      {label}
    </button>
  );
}
