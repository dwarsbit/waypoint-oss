import { ExternalLink } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatDate, formatList, t, tn } from "@scholarkit/i18n";
import {
  courseColor,
  duration,
  fromToday,
  kindLabel,
  longDay,
  nearDay,
  ratingLabel,
  ratingTone,
  wordsLabel,
} from "@/lib/labels";
import { useDocumentState, wordTarget } from "@/lib/documents";
import { ConfidenceBars, TONE_TEXT } from "./AuditView";
import { NotesButton } from "./LectureNotes";
import { CalendarMark } from "./Platform";
import { TemplateMark } from "./AddTemplate";
import type { WeakSpot } from "@/lib/audit";
import { minutesLeft, onDay, type DatedItem } from "@/lib/tracker";
import {
  addDays,
  dateOf,
  KINDS,
  mondayOf,
  type DatedDeadline,
  type Day,
  type DeadlineKind,
} from "@/lib/year";
import {
  Bar,
  DoneBox,
  ITEM_ICONS,
  itemKey,
  progressText,
  recordingLink,
  BinderChip,
} from "./ItemParts";

/** How many days after today Today looks ahead. */
const AHEAD = 6;

const KIND_COUNTS: Record<DeadlineKind, [string, string]> = {
  exam: ["{count} exam", "{count} exams"],
  "hand-in": ["{count} hand-in", "{count} hand-ins"],
  presentation: ["{count} presentation", "{count} presentations"],
};

/**
 * Today: what to do today and in the days after it, with the deadlines coming up beside it.
 */
export function TodayView({
  today,
  items,
  deadlines,
  banner,
  onToggle,
  onOpen,
  onMenu,
  onDeadline,
  onAllDeadlines,
  spots,
  onSpot,
  onAudit,
}: {
  today: Day;
  /** The year's items, by day. */
  items: DatedItem[];
  /** The year's deadlines, soonest first. */
  deadlines: DatedDeadline[];
  /** Under the headline: what slipped. */
  banner?: React.ReactNode;
  onToggle: (entry: DatedItem) => void;
  onOpen: (entry: DatedItem) => void;
  /** An item's right-click menu. */
  onMenu?: (event: React.MouseEvent, entry: DatedItem) => void;
  onDeadline: (entry: DatedDeadline) => void;
  onAllDeadlines: () => void;
  /** The weak spots before the exams coming up. */
  spots: WeakSpot[];
  onSpot: (spot: WeakSpot) => void;
  onAudit: () => void;
}) {
  const open = deadlines.filter((entry) => entry.deadline.status !== "handed-in");
  const todays = onDay(items, today);
  const left = todays.filter((entry) => entry.item.done === null);
  const minutes = minutesLeft(todays);

  return (
    <div className="today min-h-0 flex-1 overflow-y-auto">
      <div className="today-main min-w-0 px-6 pt-1 pb-8">
        <WeekLine open={open} today={today} />
        {banner && <div className="mt-4">{banner}</div>}

        <DaySection
          title={
            todays.length > 0
              ? t("{done} of {count} done", {
                  done: todays.length - left.length,
                  count: todays.length,
                })
              : t("Nothing planned")
          }
          note=""
          end={minutes ? t("{time} left", { time: duration(minutes) }) : ""}
        >
          {todays.length === 0
            ? null
            : todays.map((entry) => (
                <TodayRow
                  key={itemKey(entry)}
                  entry={entry}
                  deadlines={deadlines}
                  today={today}
                  onToggle={() => onToggle(entry)}
                  onOpen={() => onOpen(entry)}
                  onMenu={onMenu && ((event) => onMenu(event, entry))}
                />
              ))}
        </DaySection>

        {Array.from({ length: AHEAD }, (_, n) => addDays(today, n + 1)).map((day) => {
          const things = onDay(items, day);
          const due = open.filter((entry) => entry.deadline.due === day);
          if (things.length === 0 && due.length === 0) return null;
          const parts = [
            ...(things.length > 0
              ? [tn(things.length, "{count} thing", "{count} things")]
              : []),
            ...due.map((entry) => t("{name} due", { name: entry.deadline.title })),
          ];
          return (
            <DaySection key={day} title={longDay(day)} note={parts.join(", ")}>
              {things.map((entry) => (
                <TodayRow
                  key={itemKey(entry)}
                  entry={entry}
                  deadlines={deadlines}
                  today={today}
                  onToggle={() => onToggle(entry)}
                  onOpen={() => onOpen(entry)}
                  onMenu={onMenu && ((event) => onMenu(event, entry))}
                />
              ))}
            </DaySection>
          );
        })}
      </div>

      <aside className="today-side px-5 pt-5 pb-8" aria-label={t("Coming up")}>
        <section className="rounded-lg border bg-background">
          <div className="flex items-center justify-between px-3.5 pt-3 pb-1">
            <h2 className="text-[13px] font-semibold">{t("Coming up")}</h2>
            <button
              type="button"
              className="text-xs font-medium text-tint-foreground hover:underline"
              onClick={onAllDeadlines}
            >
              {t("All deadlines")}
            </button>
          </div>
          {open.filter((entry) => entry.deadline.due >= today).length === 0 ? (
            <p className="px-3.5 pt-1 pb-3.5 text-xs text-muted-foreground">
              {t("No deadlines coming up.")}
            </p>
          ) : (
            <ul>
              {open
                .filter((entry) => entry.deadline.due >= today)
                .slice(0, 4)
                .map((entry) => (
                  <ComingUp
                    key={`${entry.course.path}#${entry.deadline.id}`}
                    entry={entry}
                    today={today}
                    onOpen={() => onDeadline(entry)}
                  />
                ))}
            </ul>
          )}
        </section>
        {spots.length > 0 && (
          <WeakSpots spots={spots} today={today} onSpot={onSpot} onAudit={onAudit} />
        )}
      </aside>
    </div>
  );
}

/** Under the headline: the deadlines of this week, and the next step of a plan. */
function WeekLine({ open, today }: { open: DatedDeadline[]; today: Day }) {
  const sunday = addDays(mondayOf(today), 6);
  const week = open.filter(
    (entry) => entry.deadline.due >= today && entry.deadline.due <= sunday,
  );
  const counts = KINDS.flatMap((kind) => {
    const count = week.filter((entry) => entry.deadline.kind === kind).length;
    const [one, other] = KIND_COUNTS[kind];
    return count > 0 ? [tn(count, one, other)] : [];
  });
  const next = open
    .flatMap((entry) =>
      entry.deadline.steps
        .filter((step) => !step.done && step.by !== null && step.by >= today)
        .map((step) => ({ entry, step })),
    )
    .sort((a, b) => (a.step.by ?? "").localeCompare(b.step.by ?? ""))[0];
  const parts = [
    ...(counts.length > 0
      ? [t("{list} this week.", { list: formatList(counts) })]
      : []),
    ...(next
      ? [
          next.step.by === today
            ? t("{deadline} needs “{step}” today.", {
                deadline: next.entry.deadline.title,
                step: next.step.text,
              })
            : t("{deadline} needs “{step}” by {day}.", {
                deadline: next.entry.deadline.title,
                step: next.step.text,
                day: longDay(next.step.by!),
              }),
        ]
      : []),
  ];
  if (parts.length === 0) return null;
  return <p className="mt-1 text-[13px] text-muted-foreground">{parts.join(" ")}</p>;
}

/** What is left today, for next to the date: "3 things, about 2 h". Nothing when the day is empty. */
export function todaySummary(items: DatedItem[], today: Day): string {
  const todays = onDay(items, today);
  if (todays.length === 0) return "";
  const left = todays.filter((entry) => entry.item.done === null);
  if (left.length === 0) return t("all done");
  const minutes = minutesLeft(todays);
  return minutes
    ? tn(left.length, "{count} thing, about {time}", "{count} things, about {time}", {
        time: duration(minutes),
      })
    : tn(left.length, "{count} thing", "{count} things");
}

function DaySection({
  title,
  note,
  end,
  children,
}: {
  title: string;
  note: string;
  end?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6">
      <h3 className="flex items-baseline gap-2 border-b pb-1.5 text-[13px]">
        <span className="font-semibold">{title}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {note}
        </span>
        {end && <span className="flex-none text-xs text-muted-foreground">{end}</span>}
      </h3>
      {children}
    </section>
  );
}

function TodayRow({
  entry,
  deadlines,
  today,
  onToggle,
  onOpen,
  onMenu,
}: {
  entry: DatedItem;
  deadlines: DatedDeadline[];
  today: Day;
  onToggle: () => void;
  onOpen: () => void;
  onMenu?: (event: React.MouseEvent) => void;
}) {
  const { course, item } = entry;
  const done = item.done !== null;
  const Icon = ITEM_ICONS[item.kind];
  const towards = item.for
    ? deadlines.find(
        (one) => one.course.path === course.path && one.deadline.title === item.for,
      )?.deadline
    : undefined;
  const link = recordingLink(item);
  const details = [
    item.time ?? "",
    item.kind === "lecture" ? item.where : "",
    progressText(item) === item.where ? "" : progressText(item),
    towards && towards.status !== "handed-in"
      ? t("{name} due {day}", { name: towards.title, day: nearDay(towards.due, today) })
      : "",
    item.takes && !done && item.kind !== "lecture"
      ? t("about {time}", { time: duration(item.takes) })
      : "",
  ].filter(Boolean);
  return (
    <div
      role="button"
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
      className="flex min-h-14 cursor-pointer items-center gap-3 border-b py-2 text-[13px] hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
    >
      <DoneBox item={item} onToggle={onToggle} />
      <span className="grid size-7 flex-none place-items-center rounded-md border bg-background text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate font-medium",
            done && "text-muted-foreground line-through",
          )}
        >
          {item.title}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className="size-1.5 flex-none rounded-full"
            style={{ background: courseColor(course.color) }}
          />
          <span className="truncate">{[course.title, ...details].join(" · ")}</span>
        </span>
      </span>
      <CalendarMark calendar={item.calendar} />
      <TemplateMark template={item.template} />
      <BinderChip item={item} />
      <NotesButton course={course} item={item} />
      {item.progress && item.kind !== "lecture" && !done && (
        <Bar
          done={item.progress.done}
          total={item.progress.total}
          className="today-bar w-16 flex-none"
        />
      )}
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="flex-none rounded-md p-1 text-tint-foreground hover:bg-muted"
          aria-label={t("Open the recording")}
          title={t("Open the recording")}
        >
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
    </div>
  );
}

function ComingUp({
  entry,
  today,
  onOpen,
}: {
  entry: DatedDeadline;
  today: Day;
  onOpen: () => void;
}) {
  const { course, deadline } = entry;
  const date = dateOf(deadline.due);
  const soon = deadline.due <= addDays(today, 3);
  const stepsDone = deadline.steps.filter((step) => step.done).length;
  const document = useDocumentState(deadline);
  const target = wordTarget(deadline.length);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3 border-t px-3.5 py-2.5 text-left hover:bg-muted/60"
      >
        <span
          className={cn(
            "grid w-10 flex-none rounded-md border py-1 text-center leading-none",
            soon && "border-tint-edge bg-tint-soft",
          )}
        >
          <span className="text-[10px] font-semibold text-tint-foreground">
            {formatDate(date, { month: "short" })}
          </span>
          <span className="mt-0.5 text-base font-semibold tabular-nums">
            {formatDate(date, { day: "numeric" })}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
              {deadline.title}
            </span>
            <span
              className={cn(
                "flex-none text-xs",
                soon ? "font-medium text-tint-foreground" : "text-muted-foreground",
              )}
            >
              {fromToday(deadline.due, today)}
            </span>
          </span>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-1.5 flex-none rounded-full"
              style={{ background: courseColor(course.color) }}
            />
            <span className="truncate">
              {[kindLabel(deadline.kind), deadline.weight].filter(Boolean).join(" · ")}
            </span>
          </span>
          {document?.state === "found" && (document.words > 0 || target !== null) ? (
            <span className="mt-1.5 flex items-center gap-2 text-2xs text-muted-foreground">
              {target !== null && (
                <Bar done={document.words} total={target} className="w-16" />
              )}
              {wordsLabel(document.words, target)}
            </span>
          ) : (
            deadline.steps.length > 0 && (
              <span className="mt-1.5 flex items-center gap-2 text-2xs text-muted-foreground">
                <Bar done={stepsDone} total={deadline.steps.length} className="w-16" />
                {tn(
                  deadline.steps.length,
                  "{done} of {count} step",
                  "{done} of {count} steps",
                  {
                    done: stepsDone,
                  },
                )}
              </span>
            )
          )}
        </span>
      </button>
    </li>
  );
}

/** Beside the days: the topics still weak before the exams coming up. */
function WeakSpots({
  spots,
  today,
  onSpot,
  onAudit,
}: {
  spots: WeakSpot[];
  today: Day;
  onSpot: (spot: WeakSpot) => void;
  onAudit: () => void;
}) {
  const first = spots[0];
  const oneExam = spots.every(
    (spot) => spot.course.path === first.course.path && spot.exam.id === first.exam.id,
  );
  return (
    <section className="mt-3 rounded-lg border bg-background">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-1">
        <h2 className="text-[13px] font-semibold">{t("Weak spots")}</h2>
        <button
          type="button"
          className="text-xs font-medium text-tint-foreground hover:underline"
          onClick={onAudit}
        >
          {t("Audit")}
        </button>
      </div>
      <p className="px-3.5 text-xs text-muted-foreground">
        {oneExam
          ? t("Before {exam} {when}", {
              exam: first.exam.title,
              when: fromToday(first.exam.due, today),
            })
          : t("Before the exams of the next four weeks")}
      </p>
      <ul className="pt-1 pb-1.5">
        {spots.slice(0, 4).map((spot) => (
          <li key={`${spot.course.path}#${spot.topic.id}`}>
            <button
              type="button"
              onClick={() => onSpot(spot)}
              className="flex w-full items-center gap-2.5 px-3.5 py-1.5 text-left hover:bg-muted/60"
            >
              <ConfidenceBars rating={spot.confidence.rating} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{spot.topic.title}</span>
                <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                  <span className={TONE_TEXT[ratingTone(spot.confidence.rating)]}>
                    {ratingLabel(spot.confidence.rating)}
                  </span>
                  {!oneExam && (
                    <>
                      <span aria-hidden>·</span>
                      <span
                        className="size-1.5 flex-none rounded-full"
                        style={{ background: courseColor(spot.course.color) }}
                      />
                      <span className="truncate">{spot.course.title}</span>
                    </>
                  )}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {spots.length > 4 && (
        <p className="px-3.5 pb-3 text-xs text-muted-foreground">
          {tn(
            spots.length - 4,
            "{count} more in the audit",
            "{count} more in the audit",
          )}
        </p>
      )}
    </section>
  );
}
