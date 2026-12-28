import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { QUIET_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { scrollNearEdge, startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import { formatDate, t, tn } from "@scholarkit/i18n";
import { openContextMenu, showMenu, type MenuItem } from "@scholarkit/menu";
import {
  courseColor,
  duration,
  longDay,
  stepOf,
  studyTime,
  studyTimes,
  weekdayName,
  wishLabel,
  workTimes,
  workTitle,
} from "@/lib/labels";
import type { DatedItem } from "@/lib/tracker";
import { meetingTitle, type DatedMeeting } from "@/lib/thesis";
import type { Week, WeekControl } from "@/lib/use-week";
import { hasTime, type Planned, type Work } from "@/lib/week-plan";
import {
  addDays,
  dateOf,
  type DatedDeadline,
  type Day,
  type SittingKind,
} from "@/lib/year";
import { CHIP } from "./DeadlinesView";
import { itemKey } from "./ItemParts";
import {
  isAfterDue,
  PlannedBox,
  plannedDetails,
  plannedTitle,
  WORK_ICONS,
} from "./WeekParts";

const ARROW =
  "grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

/** What is dragged: a sitting, or something without a day. */
type Held = { planned: Planned } | { work: Work; minutes: number };

interface Lifted {
  held: Held;
  /** Which card it is, to leave a slot where it was. */
  key: string;
  over: Day | null;
  left: number;
  top: number;
  width: number;
  height: number;
}

const sittingKey = ({ key, sitting }: Planned) =>
  `${key}\n${sitting.day}\n${sitting.minutes}\n${sitting.done}`;

/**
 * The week: seven days with their lectures and deadlines, and what is planned on each. Things
 * move to another day by dragging or from their menu; what has no day waits at the foot.
 */
export function WeekView({
  week,
  control,
  label,
  items,
  deadlines,
  meetings,
  today,
  onHours,
  onOpen,
  onOpenItem,
  onDeadline,
  onMeeting,
  onPractice,
  floating,
}: {
  week: Week;
  control: WeekControl;
  /** "Semester 2, week 7 · March 15 to March 21". */
  label: string;
  /** The year's items; the week shows its lectures. */
  items: DatedItem[];
  deadlines: DatedDeadline[];
  /** The meetings about a thesis. */
  meetings: DatedMeeting[];
  today: Day;
  /** Opens the study hours of a normal week. */
  onHours: () => void;
  /** Opens what a sitting works on. */
  onOpen: (thing: Pick<Work, "course" | "kind" | "of" | "deadline">) => void;
  onOpenItem: (entry: DatedItem) => void;
  onDeadline: (entry: DatedDeadline) => void;
  onMeeting: (entry: DatedMeeting) => void;
  /** Practices a topic to review in Primer, for a study plan in the account. */
  onPractice?: (course: string, topic: string) => void;
  /** Over the foot of the days: what planning did, and the assistant. */
  floating?: ReactNode;
}) {
  const { monday, hours, past } = week;
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, n) => addDays(monday, n));
  const open = days.filter((day) => day >= today);

  /** The day under the pointer that can still take something. */
  const dayAt = (x: number, y: number): Day | null => {
    const box = board.current?.getBoundingClientRect();
    if (!box || y < box.top || y > box.bottom) return null;
    for (const lane of board.current!.querySelectorAll<HTMLElement>("[data-day]")) {
      const { left, right } = lane.getBoundingClientRect();
      if (x >= left && x < right) {
        const day = lane.dataset.day!;
        return day >= today ? day : null;
      }
    }
    return null;
  };
  const press = (held: Held, key: string) => (event: React.PointerEvent) => {
    // A finger scrolls the week; a long press opens the menu, which moves things too.
    if (event.button !== 0 || event.pointerType === "touch") return;
    const card = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - card.left, event.clientY - card.top];
    startPointerDrag(event, {
      onMove: (move) => {
        scrollNearEdge(board.current, move.clientY);
        setLifted({
          held,
          key,
          over: dayAt(move.clientX, move.clientY),
          left: move.clientX - x,
          top: move.clientY - y,
          width: card.width,
          height: card.height,
        });
      },
      onDrop: (drop) => {
        const day = dayAt(drop.clientX, drop.clientY);
        if (day === null) return;
        if (!("planned" in held)) control.place(held.work, held.minutes, day);
        else if (day !== held.planned.sitting.day) control.move(held.planned, day);
      },
      onEnd: () => setLifted(null),
    });
  };

  const dayItems = (now: Day | null, choose: (day: Day) => void): MenuItem[] =>
    open.map((day) => ({
      label: longDay(day),
      checked: day === now,
      onSelect: () => day !== now && choose(day),
    }));
  const timeItems = (now: number, choose: (minutes: number) => void): MenuItem[] =>
    workTimes(now).map((minutes) => ({
      label: duration(minutes),
      checked: minutes === now,
      onSelect: () => minutes !== now && choose(minutes),
    }));
  const plannedMenu = (event: React.MouseEvent, one: Planned) => {
    const { course, sitting, topic, deadline } = one;
    const handedIn = deadline?.status === "handed-in";
    openContextMenu(event, [
      {
        label: one.done ? t("Mark as not done") : t("Mark as done"),
        disabled: handedIn,
        onSelect: () => control.toggle(one),
      },
      { label: t("Open"), onSelect: () => openPlanned(one) },
      ...(topic && onPractice
        ? [
            {
              label: t("Practice in Primer"),
              onSelect: () => onPractice(course.path, topic.id),
            },
          ]
        : []),
      ...(one.done || past
        ? []
        : ([
            "separator",
            {
              label: t("Move to"),
              items: dayItems(sitting.day, (day) => control.move(one, day)),
            },
            {
              label: t("Time it takes"),
              items: timeItems(sitting.minutes, (minutes) =>
                control.setMinutes(one, minutes),
              ),
            },
            { label: t("Take off this day"), onSelect: () => control.remove(one) },
          ] satisfies MenuItem[])),
    ]);
  };
  const leftMenu = (event: React.MouseEvent, work: Work, minutes: number) =>
    openContextMenu(event, [
      { label: t("Open"), onSelect: () => onOpen(work) },
      "separator",
      {
        label: t("Move to"),
        items: dayItems(null, (day) => control.place(work, minutes, day)),
      },
      ...(!hasTime(work.kind)
        ? []
        : [
            {
              label: t("Time it takes"),
              items: timeItems(work.minutes, (time) => control.setTime(work, time)),
            },
          ]),
    ]);
  const openPlanned = (one: Planned) =>
    onOpen({
      course: one.course,
      kind: one.sitting.kind,
      of: one.sitting.of,
      deadline: one.sitting.deadline,
    });
  const hoursMenu = (event: React.MouseEvent, weekday: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    showMenu({
      x: box.left,
      y: box.bottom + 2,
      entries: [
        { note: t("Study time on this {day} only", { day: weekdayName(weekday) }) },
        ...studyTimes(hours[weekday]).map((minutes) => ({
          label: studyTime(minutes),
          checked: minutes === hours[weekday],
          onSelect: () => control.setHours(weekday, minutes),
        })),
      ],
    });
  };

  const card = (one: Planned) => (
    <Card
      key={sittingKey(one)}
      color={courseColor(one.course.color)}
      kind={one.sitting.kind}
      title={plannedTitle(one)}
      details={plannedDetails(one)}
      done={one.done}
      warn={!one.done && isAfterDue(one)}
      box={<PlannedBox planned={one} onToggle={() => control.toggle(one)} />}
      onOpen={() => openPlanned(one)}
      onMenu={(event) => plannedMenu(event, one)}
      onPointerDown={
        one.done || past ? undefined : press({ planned: one }, sittingKey(one))
      }
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2">
        <div className="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            className={ARROW}
            aria-label={t("Week before")}
            title={t("Week before")}
            onClick={() => control.show(addDays(monday, -7))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className={ARROW}
            aria-label={t("Week after")}
            title={t("Week after")}
            onClick={() => control.show(addDays(monday, 7))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <span className="ml-1.5 min-w-0 text-[13px] font-medium">{label}</span>
        </div>
        {monday !== control.thisMonday && (
          <button type="button" className={CHIP} onClick={() => control.show(null)}>
            {t("This week")}
          </button>
        )}
        {week.wishes.map((wish) => (
          <span
            key={wishLabel(wish)}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-tint-edge bg-tint-soft pr-1 pl-3 text-xs font-medium text-tint-foreground"
          >
            {wishLabel(wish)}
            {!past && (
              <button
                type="button"
                className="grid size-5 place-items-center rounded-full hover:bg-tint-soft"
                aria-label={t("Remove “{wish}”", { wish: wishLabel(wish) })}
                title={t("Remove")}
                onClick={() => control.removeWish(wish)}
              >
                <X className="size-3" aria-hidden />
              </button>
            )}
          </span>
        ))}
        <span className="flex-1" />
        <button type="button" className={cn(QUIET_BUTTON, "h-7")} onClick={onHours}>
          {t("Study hours…")}
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={board} className="week-days min-h-0 flex-1 overflow-auto">
          {days.map((day, n) => {
            const mine = week.planned.filter((one) => one.sitting.day === day);
            const used = mine.reduce((sum, one) => sum + one.sitting.minutes, 0);
            const over = used > hours[n];
            const from =
              lifted && "planned" in lifted.held
                ? lifted.held.planned.sitting.day
                : undefined;
            const landing = lifted?.over === day && from !== day;
            const slot = (
              <div
                key="slot"
                className="flex-none rounded-md border border-dashed border-tint-edge bg-tint-soft"
                style={{ height: lifted?.height }}
              />
            );
            return (
              <section
                key={day}
                data-day={day}
                aria-label={longDay(day)}
                className={cn(
                  "flex min-w-0 flex-col px-2",
                  day < today && "bg-muted/30",
                  landing && "bg-tint-soft",
                  // What floats over the foot leaves the last card room to scroll clear of it.
                  Boolean(floating) && "pb-28",
                )}
              >
                <header
                  className={cn(
                    "sticky top-0 z-10 -mx-2 bg-card px-2 pt-2.5 pb-2",
                    day < today && "week-day-past",
                  )}
                >
                  <p
                    className={cn(
                      "flex items-baseline gap-1.5 text-[13px]",
                      day === today && "text-tint-foreground",
                    )}
                    aria-current={day === today ? "date" : undefined}
                  >
                    <span className="font-semibold">{weekdayName(n, "short")}</span>
                    <span
                      className={cn(
                        "tabular-nums",
                        day === today ? "font-semibold" : "text-muted-foreground",
                      )}
                    >
                      {formatDate(dateOf(day), { day: "numeric" })}
                    </span>
                  </p>
                  <DayTime
                    used={used}
                    minutes={hours[n]}
                    onClick={day < today ? undefined : (event) => hoursMenu(event, n)}
                  />
                  <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        over ? "bg-warning" : "bg-[var(--primary-fill)]",
                      )}
                      style={{
                        width: `${used === 0 ? 0 : Math.min(100, (100 * used) / Math.max(hours[n], 1))}%`,
                      }}
                    />
                  </span>
                </header>
                <div className="flex flex-1 flex-col gap-1.5 pb-24">
                  {items
                    .filter(({ item }) => item.kind === "lecture" && item.on === day)
                    .map((entry) => (
                      <Fixed
                        key={itemKey(entry)}
                        color={courseColor(entry.course.color)}
                        title={entry.item.title}
                        meta={[entry.item.time, entry.item.where]
                          .filter(Boolean)
                          .join(" · ")}
                        onOpen={() => onOpenItem(entry)}
                      />
                    ))}
                  {meetings
                    .filter(({ meeting }) => meeting.day === day)
                    .map((entry) => (
                      <Fixed
                        key={`${entry.course.path}#${entry.meeting.id}`}
                        icon={Users}
                        color={courseColor(entry.course.color)}
                        title={meetingTitle(entry.course.thesis, entry.meeting)}
                        meta={
                          [entry.meeting.time, entry.meeting.where]
                            .filter(Boolean)
                            .join(" · ") || t("Meeting")
                        }
                        onOpen={() => onMeeting(entry)}
                      />
                    ))}
                  {deadlines
                    .filter(({ deadline }) => deadline.due === day)
                    .map((entry) => (
                      <Fixed
                        key={`${entry.course.path}#${entry.deadline.id}`}
                        due
                        color={courseColor(entry.course.color)}
                        title={entry.deadline.title}
                        meta={
                          entry.deadline.status === "handed-in"
                            ? t("Handed in")
                            : entry.deadline.time
                              ? entry.deadline.kind === "hand-in"
                                ? t("Due {time}", { time: entry.deadline.time })
                                : entry.deadline.time
                              : t("Due")
                        }
                        onOpen={() => onDeadline(entry)}
                      />
                    ))}
                  {mine.map((one) =>
                    lifted?.key === sittingKey(one)
                      ? lifted.over !== null && lifted.over !== day
                        ? null
                        : slot
                      : card(one),
                  )}
                  {landing && slot}
                </div>
              </section>
            );
          })}
        </div>
        {floating}
      </div>

      {!past && (
        <Unplanned
          week={week}
          held={lifted?.key ?? null}
          onMenu={leftMenu}
          onOpen={onOpen}
          onPress={(work, minutes) => press({ work, minutes }, work.key)}
        />
      )}

      {lifted &&
        createPortal(
          <div
            className="pointer-events-none fixed z-50"
            style={{ left: lifted.left, top: lifted.top, width: lifted.width }}
          >
            <HeldCard held={lifted.held} />
          </div>,
          document.body,
        )}
    </div>
  );
}

/** "1 h 50 min of 2 h" under a day's name; a click changes the day's study time. */
function DayTime({
  used,
  minutes,
  onClick,
}: {
  used: number;
  minutes: number;
  onClick?: (event: React.MouseEvent) => void;
}) {
  const text =
    used > 0
      ? t("{time} of {total}", { time: duration(used), total: duration(minutes) })
      : minutes === 0
        ? t("Free")
        : t("{time} free", { time: duration(minutes) });
  const look = cn(
    "mt-0.5 block max-w-full truncate text-2xs tabular-nums",
    used > minutes
      ? "font-medium text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]"
      : "text-muted-foreground",
  );
  return onClick ? (
    <button
      type="button"
      className={cn(look, "-mx-1 rounded px-1 hover:bg-muted hover:text-foreground")}
      title={t("Change this day's study time")}
      onClick={onClick}
    >
      {text}
    </button>
  ) : (
    <p className={look}>{text}</p>
  );
}

const CARD =
  "relative overflow-hidden rounded-md border bg-background py-1.5 pr-2 pl-3 shadow-[0_1px_2px_oklch(14.5%_0.008_326/5%)]";

function Edge({ color }: { color: string }) {
  return (
    <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color }} />
  );
}

/** A planned thing, or one without a day. */
function Card({
  color,
  kind,
  title,
  details,
  done = false,
  warn = false,
  box,
  held = false,
  className,
  onOpen,
  onMenu,
  onPointerDown,
}: {
  color: string;
  kind: SittingKind;
  title: string;
  details: string[];
  done?: boolean;
  /** Planned after its deadline. */
  warn?: boolean;
  box?: ReactNode;
  /** Following the pointer. */
  held?: boolean;
  className?: string;
  onOpen?: () => void;
  onMenu?: (event: React.MouseEvent) => void;
  onPointerDown?: (event: React.PointerEvent) => void;
}) {
  const Icon = WORK_ICONS[kind];
  return (
    <div
      role="button"
      tabIndex={0}
      title={title}
      onClick={onOpen}
      onContextMenu={onMenu}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== "Enter") return;
        event.preventDefault();
        onOpen?.();
      }}
      className={cn(
        CARD,
        "flex-none select-none hover:border-tint-edge focus-visible:border-ring focus-visible:outline-none",
        onPointerDown ? "cursor-grab" : "cursor-pointer",
        done && "bg-muted/40 shadow-none",
        held &&
          "rotate-2 border-tint-edge shadow-[0_8px_20px_oklch(14.5%_0.008_326/18%)]",
        className,
      )}
    >
      <Edge color={color} />
      <span className="flex items-start gap-1.5">
        {box}
        <span className="min-w-0">
          <span
            className={cn(
              "line-clamp-3 text-xs leading-4 font-medium [overflow-wrap:anywhere]",
              done && "text-muted-foreground line-through",
            )}
          >
            {title}
          </span>
          <span
            className={cn(
              "mt-0.5 flex items-start gap-1 text-2xs leading-[15px]",
              warn ? "font-medium text-destructive" : "text-muted-foreground",
            )}
          >
            <Icon className="mt-[2px] size-3 flex-none" aria-hidden />
            <span className="line-clamp-2">{details.join(" · ")}</span>
          </span>
        </span>
      </span>
    </div>
  );
}

function HeldCard({ held }: { held: Held }) {
  return "planned" in held ? (
    <Card
      held
      box={<PlannedBox planned={held.planned} onToggle={() => {}} />}
      color={courseColor(held.planned.course.color)}
      kind={held.planned.sitting.kind}
      title={plannedTitle(held.planned)}
      details={plannedDetails(held.planned)}
    />
  ) : (
    <Card held {...leftCard(held.work, held.minutes)} />
  );
}

const leftCard = (work: Work, minutes: number) => ({
  color: courseColor(work.course.color),
  kind: work.kind,
  title: workTitle(work),
  details: [
    work.guess ? t("about {time}", { time: duration(minutes) }) : duration(minutes),
    work.kind === "step"
      ? stepOf({
          ...work,
          deadline: (work.chapter ?? work.meeting) ? null : work.towards,
        })
      : "",
  ].filter(Boolean),
});

/** A lecture, a meeting or a deadline: it has its own time, so it isn't planned. */
function Fixed({
  color,
  title,
  meta,
  due = false,
  icon: Icon = due ? Flag : Clock,
  onOpen,
}: {
  color: string;
  title: string;
  meta: string;
  due?: boolean;
  icon?: LucideIcon;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={title}
      className={cn(
        "relative flex-none overflow-hidden rounded-md py-1.5 pr-2 pl-3 text-left",
        due ? "bg-tint-soft hover:bg-tint-edge" : "bg-muted/70 hover:bg-muted",
      )}
    >
      <Edge color={color} />
      <span className="line-clamp-3 text-xs leading-4 font-medium [overflow-wrap:anywhere]">
        {title}
      </span>
      {meta && (
        <span
          className={cn(
            "mt-0.5 flex min-w-0 items-center gap-1 text-2xs",
            due ? "font-medium text-tint-foreground" : "text-muted-foreground",
          )}
        >
          <Icon className="size-3 flex-none" aria-hidden />
          <span className="truncate">{meta}</span>
        </span>
      )}
    </button>
  );
}

/** At the foot: what has no day yet. */
function Unplanned({
  week,
  held,
  onMenu,
  onOpen,
  onPress,
}: {
  week: Week;
  /** The card that is dragged. */
  held: string | null;
  onMenu: (event: React.MouseEvent, work: Work, minutes: number) => void;
  onOpen: (work: Work) => void;
  onPress: (work: Work, minutes: number) => (event: React.PointerEvent) => void;
}) {
  const { left } = week;
  if (left.length === 0)
    return week.planned.length === 0 ? (
      <p className="flex-none border-t bg-muted/40 px-4 py-3 text-[13px] text-muted-foreground">
        {t("There is nothing to plan this week.")}
      </p>
    ) : null;
  const time = duration(left.reduce((sum, one) => sum + one.minutes, 0));
  const [title, help] =
    week.planned.length === 0
      ? [
          tn(
            left.length,
            "{count} thing to do, about {time}",
            "{count} things to do, about {time}",
            { time },
          ),
          t("Plan my week spreads them over your days, or drag them to a day."),
        ]
      : week.fits
        ? [
            t("{time} has no day yet", { time }),
            t("Plan again makes room for it, or drag it to a day."),
          ]
        : [
            t("{time} doesn't fit", { time }),
            t(
              "Give a day more time, drag something to a day, or leave it for next week.",
            ),
          ];
  return (
    <section className="flex-none border-t bg-muted/40 px-3 py-3" aria-label={title}>
      <p className="px-1 text-[13px]">
        <span className="font-semibold">{title}</span>{" "}
        <span className="text-muted-foreground">{help}</span>
      </p>
      <div className="mt-2 grid max-h-36 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] items-start gap-1.5 overflow-y-auto p-px">
        {left.map(({ work, minutes }) => (
          <Card
            key={work.key}
            {...leftCard(work, minutes)}
            className={cn(held === work.key && "opacity-40")}
            onOpen={() => onOpen(work)}
            onMenu={(event) => onMenu(event, work, minutes)}
            onPointerDown={onPress(work, minutes)}
          />
        ))}
      </div>
    </section>
  );
}
