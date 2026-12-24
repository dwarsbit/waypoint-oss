import { ChevronLeft, ChevronRight } from "lucide-react";
import { Chips } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { courseColor, itemLabel } from "@/lib/labels";
import type { DatedItem } from "@/lib/tracker";
import type { Course, Day } from "@/lib/year";
import { itemKey, progressText, whenText } from "../ItemParts";
import { PhoneItem } from "./PhoneItem";

const ALL = "\nall";

/**
 * The Tracker on the phone (mock 4): a week at a time, with chips for one course, how much is
 * done on a bar, and every reading, exercise and lecture with a box to tick it off.
 */
export function TrackerPhone({
  weekLabel,
  isThisWeek,
  onPrevious,
  onNext,
  onThisWeek,
  items,
  courses,
  course,
  onCourse,
  today,
  banner,
  onToggle,
  onOpen,
}: {
  /** "Semester 1, week 6 · November 30 to December 6". */
  weekLabel: string;
  isThisWeek: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onThisWeek: () => void;
  /** The week's items, for the chosen course. */
  items: DatedItem[];
  courses: Course[];
  /** The chosen course's path, or null for all. */
  course: string | null;
  onCourse: (path: string | null) => void;
  today: Day;
  banner?: React.ReactNode;
  onToggle: (entry: DatedItem) => void;
  onOpen: (entry: DatedItem) => void;
}) {
  const done = items.filter((entry) => entry.item.done !== null).length;
  const share = items.length > 0 ? done / items.length : 0;
  return (
    <div className="phone-scroll">
      {banner && <div className="mx-4 mt-3">{banner}</div>}
      {courses.length > 1 && (
        <Chips
          label={t("Courses")}
          chosen={course ?? ALL}
          onChoose={(id) => onCourse(id === ALL ? null : id)}
          chips={[
            { id: ALL, label: t("All courses") },
            ...courses.map((one) => ({
              id: one.path,
              label: one.title,
              dot: courseColor(one.color),
            })),
          ]}
        />
      )}
      <div className="flex items-center gap-1 px-3 pt-5 pb-2 text-[13px] font-semibold text-muted-foreground">
        <button
          type="button"
          className="grid size-9 flex-none place-items-center rounded-full transition-colors duration-200 active:bg-muted active:duration-75"
          aria-label={t("Previous week")}
          onClick={onPrevious}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="min-w-0 flex-1 truncate text-center">{weekLabel}</span>
        <button
          type="button"
          className="grid size-9 flex-none place-items-center rounded-full transition-colors duration-200 active:bg-muted active:duration-75"
          aria-label={t("Next week")}
          onClick={onNext}
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex items-center gap-3 px-5 pb-3">
        <span className="phone-track flex-1" aria-hidden>
          <span style={{ width: `${Math.round(share * 100)}%` }} />
        </span>
        <span className="flex-none text-[13px] text-muted-foreground tabular-nums">
          {t("{done} of {count} done", { done, count: items.length })}
        </span>
      </div>
      {!isThisWeek && (
        <div className="px-5 pb-2 text-center">
          <button type="button" className="phone-link" onClick={onThisWeek}>
            {t("Back to this week")}
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="phone-empty">{t("Nothing in the tracker this week.")}</p>
      ) : (
        <div className="phone-card">
          {items.map((entry) => (
            <PhoneItem
              key={itemKey(entry)}
              entry={entry}
              check
              details={[
                itemLabel(entry.item.kind),
                progressText(entry.item),
                whenText(entry.item, today),
              ]}
              onToggle={() => onToggle(entry)}
              onOpen={() => onOpen(entry)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
