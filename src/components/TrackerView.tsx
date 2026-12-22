import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import {
  courseColor,
  itemPlural,
  nearDay,
  progressLabel,
  shortDay,
} from "@/lib/labels";
import { summarize, type DatedItem } from "@/lib/tracker";
import {
  addDays,
  ITEM_KINDS,
  type Course,
  type DatedDeadline,
  type Day,
  type ItemKind,
} from "@/lib/year";
import { CHIP, CHIP_ON, PILL } from "./DeadlinesView";
import { NotesButton } from "./LectureNotes";
import { CalendarMark } from "./Platform";
import { TemplateMark } from "./AddTemplate";
import {
  Bar,
  BinderChip,
  DoneBox,
  ITEM_ICONS,
  itemKey,
  progressText,
  recordingLink,
  whenText,
} from "./ItemParts";

export type Grouping = "kind" | "course" | "day";

/**
 * A week of the tracker: how each kind stands, then the readings, exercises and lectures
 * of the week, by kind, course or day.
 */
export function TrackerView({
  week,
  weekLabel,
  onWeek,
  isThisWeek,
  items,
  courses,
  deadlines,
  today,
  grouping,
  onGrouping,
  banner,
  onToggle,
  onOpen,
  onMenu,
}: {
  /** The Monday of the week shown. */
  week: Day;
  /** "Semester 2, week 7 · March 15 to March 21". */
  weekLabel: string;
  /** Shows another week: one before or after, or this one. */
  onWeek: (monday: Day) => void;
  isThisWeek: boolean;
  /** The items of the week, filtered as the sidebar says. */
  items: DatedItem[];
  courses: Course[];
  deadlines: DatedDeadline[];
  today: Day;
  grouping: Grouping;
  onGrouping: (grouping: Grouping) => void;
  /** Over the list: what slipped. */
  banner?: React.ReactNode;
  onToggle: (entry: DatedItem) => void;
  onOpen: (entry: DatedItem) => void;
  /** An item's right-click menu. */
  onMenu?: (event: React.MouseEvent, entry: DatedItem) => void;
}) {
  const summary = summarize(items, today);
  const groups: Array<{
    key: string;
    label: string;
    icon?: ItemKind;
    entries: DatedItem[];
  }> =
    grouping === "kind"
      ? ITEM_KINDS.map((kind) => ({
          key: kind,
          label: itemPlural(kind),
          icon: kind,
          entries: items.filter((entry) => entry.item.kind === kind),
        }))
      : grouping === "course"
        ? courses.map((course) => ({
            key: course.path,
            label: course.title,
            entries: items.filter((entry) => entry.course.path === course.path),
          }))
        : Array.from({ length: 7 }, (_, n) => {
            const day = addDays(week, n);
            return {
              key: day,
              label: day === today ? t("Today") : shortDay(day),
              entries: items.filter((entry) => entry.item.on === day),
            };
          });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center gap-2 px-5 pt-3">
        <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-0.5">
          <button
            type="button"
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t("Week before")}
            title={t("Week before")}
            onClick={() => onWeek(addDays(week, -7))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={t("Week after")}
            title={t("Week after")}
            onClick={() => onWeek(addDays(week, 7))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <span className="ml-1.5 min-w-0 text-[13px] font-medium">{weekLabel}</span>
        </div>
        {!isThisWeek && (
          <button type="button" className={CHIP} onClick={() => onWeek("")}>
            {t("This week")}
          </button>
        )}
        <span className="flex-1" />
        <div role="group" aria-label={t("Group by")} className="flex gap-1.5">
          {(
            [
              ["kind", t("By kind")],
              ["course", t("By course")],
              ["day", t("By day")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={grouping === id}
              className={cn(CHIP, grouping === id && CHIP_ON)}
              onClick={() => onGrouping(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="tracker-cards grid gap-3 px-5 pt-3">
        {ITEM_KINDS.map((kind) => {
          const Icon = ITEM_ICONS[kind];
          const one = summary[kind];
          return (
            <div
              key={kind}
              className="tracker-card rounded-lg border bg-background px-3.5 py-3"
            >
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="size-3.5" aria-hidden />
                {itemPlural(kind)}
              </p>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-lg font-semibold tabular-nums">
                  {t("{done} of {count}", { done: one.done, count: one.total })}
                </span>
                <span className="tracker-units text-xs text-muted-foreground">
                  {kind === "lecture"
                    ? one.toWatch > 0
                      ? tn(
                          one.toWatch,
                          "{count} recording to watch",
                          "{count} recordings to watch",
                        )
                      : ""
                    : one.units
                      ? progressLabel(kind, one.units.done, one.units.total)
                      : ""}
                </span>
              </p>
              <Bar done={one.done} total={one.total} className="mt-2.5" />
            </div>
          );
        })}
      </div>

      {banner && <div className="px-5 pt-3">{banner}</div>}

      {items.length === 0 ? (
        <p className="my-auto px-5 py-10 text-center text-[13px] text-muted-foreground">
          {t("Nothing in the tracker this week.")}
        </p>
      ) : (
        <div role="table" aria-label={t("Tracker")} className="pt-2 pb-6 text-[13px]">
          {groups.map((group) => {
            if (group.entries.length === 0) return null;
            const Icon = group.icon ? ITEM_ICONS[group.icon] : null;
            return (
              <div role="rowgroup" key={group.key}>
                <div
                  role="row"
                  className="flex items-center gap-1.5 border-b px-5 pt-3 pb-1.5 text-xs font-medium text-muted-foreground"
                >
                  <span role="cell" className="flex items-center gap-1.5">
                    {Icon && <Icon className="size-3.5" aria-hidden />}
                    {group.label}
                  </span>
                </div>
                {group.entries.map((entry) => (
                  <ItemRow
                    key={itemKey(entry)}
                    entry={entry}
                    deadlines={deadlines}
                    today={today}
                    showCourse={grouping !== "course"}
                    onToggle={() => onToggle(entry)}
                    onOpen={() => onOpen(entry)}
                    onMenu={onMenu && ((event) => onMenu(event, entry))}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ItemRow({
  entry,
  deadlines,
  today,
  showCourse,
  onToggle,
  onOpen,
  onMenu,
}: {
  entry: DatedItem;
  deadlines: DatedDeadline[];
  today: Day;
  showCourse: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMenu?: (event: React.MouseEvent) => void;
}) {
  const { course, item } = entry;
  const done = item.done !== null;
  const towards = item.for
    ? deadlines.find(
        (one) => one.course.path === course.path && one.deadline.title === item.for,
      )?.deadline
    : undefined;
  const link = recordingLink(item);
  const progress =
    item.progress && item.kind !== "lecture" ? (
      <Bar
        done={done ? item.progress.total : item.progress.done}
        total={item.progress.total}
        className="w-16 flex-none"
      />
    ) : null;
  return (
    <div
      role="row"
      tabIndex={0}
      onClick={onOpen}
      onContextMenu={onMenu}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="tracker-row min-h-11 cursor-pointer border-b py-2 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
    >
      <span role="cell" className="flex min-w-0 items-center gap-2.5">
        <DoneBox item={item} onToggle={onToggle} />
        <span className="min-w-0">
          <span
            className={cn(
              "block truncate",
              done && "text-muted-foreground line-through",
            )}
          >
            {item.title}
          </span>
          <span className="tracker-narrow flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            {showCourse && (
              <span
                className="size-1.5 flex-none rounded-full"
                style={{ background: courseColor(course.color) }}
              />
            )}
            <span className="truncate">
              {[showCourse ? course.title : "", progressText(item)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </span>
      </span>
      <span
        role="cell"
        className="tracker-wide flex min-w-0 items-center gap-1.5 text-muted-foreground"
      >
        {showCourse && (
          <>
            <span
              className="size-2 flex-none rounded-full"
              style={{ background: courseColor(course.color) }}
            />
            <span className="truncate">{course.title}</span>
          </>
        )}
      </span>
      <span
        role="cell"
        className="tracker-wide flex min-w-0 items-center gap-2 text-muted-foreground"
      >
        {progress}
        <span className="truncate">{progressText(item)}</span>
        <CalendarMark calendar={item.calendar} />
        <TemplateMark template={item.template} />
        <BinderChip item={item} />
        <NotesButton course={course} item={item} />
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="flex-none text-tint-foreground hover:underline"
            aria-label={t("Open the recording")}
            title={t("Open the recording")}
          >
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </span>
      <span role="cell" className="tracker-wide min-w-0">
        {towards && towards.status !== "handed-in" && (
          <span
            className={cn(PILL, "bg-tint-soft text-tint-foreground")}
            title={towards.title}
          >
            {t("Due {day}", { day: nearDay(towards.due, today) })}
          </span>
        )}
      </span>
      <span
        role="cell"
        className={cn(
          "text-right text-xs whitespace-nowrap text-muted-foreground",
          !done && item.on < today && "text-warning",
        )}
      >
        {whenText(item, today)}
      </span>
    </div>
  );
}
