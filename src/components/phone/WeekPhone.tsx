import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Flag,
  Users,
  X,
} from "lucide-react";
import { CheckBox, Chips, Section, Sheet } from "@scholarkit/mobile";
import { formatDate, t } from "@scholarkit/i18n";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  courseColor,
  duration,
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
import {
  FIRST_HOURS,
  hasTime,
  type Hours,
  type Planned,
  type StudySettings,
  type Work,
} from "@/lib/week-plan";
import { addDays, dateOf, type DatedDeadline, type Day } from "@/lib/year";
import { itemKey } from "../ItemParts";
import { changeText, plannedDetails, plannedTitle, WORK_ICONS } from "../WeekParts";
import { Meta } from "./PhoneItem";
import { TimeSelect } from "./TimeSelect";

/** Something planned, on the phone: a box to tick it off, its name, its course and time. */
export function PlannedItem({
  planned,
  details,
  onToggle,
  onOpen,
}: {
  planned: Planned;
  /** After the course; how long it takes and which part it is by default. */
  details?: string[];
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { course, done } = planned;
  const name = plannedTitle(planned);
  return (
    <div
      role="button"
      tabIndex={0}
      className="phone-item"
      data-done={done ? "" : undefined}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== "Enter") return;
        event.preventDefault();
        onOpen();
      }}
    >
      <CheckBox
        checked={done}
        label={done ? t("{name}, done", { name }) : t("Mark {name} as done", { name })}
        onChange={onToggle}
      />
      <span className="phone-item-text">
        <span className="phone-item-title">{name}</span>
        <Meta color={courseColor(course.color)}>
          {[course.title, ...(details ?? plannedDetails(planned))]
            .filter(Boolean)
            .join(" · ")}
        </Meta>
      </span>
    </div>
  );
}

type Open = { planned: Planned } | { work: Work; minutes: number };

/**
 * The week on the phone, in a sheet over Today: each day with its lectures, deadlines and what
 * is planned. A tap on something planned moves it to another day.
 */
export function WeekSheet({
  week,
  control,
  label,
  items,
  deadlines,
  meetings,
  today,
  onPlan,
  onHours,
  onOpen,
  onMeeting,
  onClose,
  ask,
}: {
  week: Week;
  control: WeekControl;
  /** "Semester 2, week 7 · March 15 to March 21". */
  label: string;
  items: DatedItem[];
  deadlines: DatedDeadline[];
  /** The meetings about a thesis. */
  meetings: DatedMeeting[];
  today: Day;
  onPlan: () => void;
  onHours: () => void;
  /** Opens what a sitting works on. */
  onOpen: (thing: Pick<Work, "course" | "kind" | "of" | "deadline">) => void;
  onMeeting: (entry: DatedMeeting) => void;
  onClose: () => void;
  /** The assistant, at the foot. */
  ask?: ReactNode;
}) {
  const { monday, hours, past, left } = week;
  const [open, setOpen] = useState<Open | null>(null);
  const change = control.change?.monday === monday ? control.change : null;
  const leftTime = duration(left.reduce((sum, one) => sum + one.minutes, 0));
  return (
    <>
      <Sheet
        title={t("My week")}
        closeLabel={t("Done")}
        onClose={onClose}
        action={
          !past &&
          week.planned.length > 0 && (
            <button type="button" className="phone-link" onClick={onPlan}>
              {t("Plan again")}
            </button>
          )
        }
      >
        <div className="-mx-4">
          <div className="flex items-center gap-1 px-3 text-sm font-medium text-muted-foreground">
            <button
              type="button"
              className="grid size-9 flex-none place-items-center rounded-full active:bg-muted"
              aria-label={t("Previous week")}
              onClick={() => control.show(addDays(monday, -7))}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="min-w-0 flex-1 truncate text-center">{label}</span>
            <button
              type="button"
              className="grid size-9 flex-none place-items-center rounded-full active:bg-muted"
              aria-label={t("Next week")}
              onClick={() => control.show(addDays(monday, 7))}
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          {change && (
            <p
              className="flex items-center justify-center gap-2 px-5 text-center text-sm text-muted-foreground"
              role="status"
            >
              <span className="min-w-0">{changeText(change)}</span>
              <button
                type="button"
                className="phone-link flex-none text-sm!"
                onClick={change.undo}
              >
                {t("Undo")}
              </button>
            </p>
          )}
          {week.wishes.length > 0 && (
            <p className="flex flex-wrap justify-center gap-2 px-5 pt-1">
              {week.wishes.map((wish) => (
                <button
                  key={wishLabel(wish)}
                  type="button"
                  className="phone-chip"
                  aria-pressed
                  aria-label={t("Remove “{wish}”", { wish: wishLabel(wish) })}
                  disabled={past}
                  onClick={() => control.removeWish(wish)}
                >
                  {wishLabel(wish)}
                  {!past && <X className="size-3.5" aria-hidden />}
                </button>
              ))}
            </p>
          )}
          {!past && week.planned.length === 0 && left.length > 0 && (
            <div className="px-4">
              <button
                type="button"
                className="phone-button phone-primary"
                onClick={onPlan}
              >
                {t("Plan my week")}
              </button>
            </div>
          )}

          {left.length > 0 && week.planned.length > 0 && !past && (
            <Section
              title={
                week.fits
                  ? t("{time} has no day yet", { time: leftTime })
                  : t("{time} doesn't fit", { time: leftTime })
              }
            >
              {left.map((one) => (
                <LeftItem key={one.work.key} {...one} onOpen={() => setOpen(one)} />
              ))}
            </Section>
          )}

          {hours.map((minutes, n) => {
            const day = addDays(monday, n);
            const planned = week.planned.filter((one) => one.sitting.day === day);
            const used = planned.reduce((sum, one) => sum + one.sitting.minutes, 0);
            const due = deadlines.filter(
              ({ deadline }) => deadline.due === day && deadline.status !== "handed-in",
            );
            const lectures = items.filter(
              ({ item }) => item.kind === "lecture" && item.on === day,
            );
            const met = meetings.filter(({ meeting }) => meeting.day === day);
            const time =
              used > 0
                ? t("{time} of {total}", {
                    time: duration(used),
                    total: duration(minutes),
                  })
                : minutes === 0
                  ? t("Free")
                  : t("{time} free", { time: duration(minutes) });
            return (
              <Section
                key={day}
                title={
                  <span className={cn(day === today && "text-tint-foreground")}>
                    {formatDate(dateOf(day), {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                }
                end={
                  <span
                    className={cn(
                      "relative inline-flex items-center gap-1 font-normal tabular-nums",
                      used > minutes && "font-semibold text-foreground",
                    )}
                  >
                    {time}
                    {day >= today && (
                      <>
                        <ChevronsUpDown className="size-3" aria-hidden />
                        <TimeSelect
                          value={minutes}
                          times={studyTimes(minutes)}
                          label={t("Study time on this {day} only", {
                            day: weekdayName(n),
                          })}
                          onChange={(next) => control.setHours(n, next)}
                        />
                      </>
                    )}
                  </span>
                }
              >
                {due.map(({ course, deadline }) => (
                  <p
                    key={`${course.path}#${deadline.id}`}
                    className="mx-3 my-2 flex items-center gap-2 rounded-lg bg-tint-soft px-3 py-2 text-[13px] font-medium text-tint-foreground"
                  >
                    <Flag className="size-3.5 flex-none" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{deadline.title}</span>
                    {deadline.time}
                  </p>
                ))}
                {lectures.map((entry) => (
                  <p
                    key={itemKey(entry)}
                    className="mx-3 my-2 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-[13px]"
                  >
                    <Clock
                      className="size-3.5 flex-none text-muted-foreground"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {entry.item.title}
                    </span>
                    <span className="text-muted-foreground">{entry.item.time}</span>
                  </p>
                ))}
                {met.map((entry) => (
                  <button
                    key={`${entry.course.path}#${entry.meeting.id}`}
                    type="button"
                    className="mx-3 my-2 flex w-[calc(100%-24px)] items-center gap-2 rounded-lg bg-muted px-3 py-2 text-left text-[13px]"
                    onClick={() => onMeeting(entry)}
                  >
                    <Users
                      className="size-3.5 flex-none text-muted-foreground"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {meetingTitle(entry.course.thesis, entry.meeting)}
                    </span>
                    <span className="text-muted-foreground">{entry.meeting.time}</span>
                  </button>
                ))}
                {planned.map((one, i) => (
                  <PlannedItem
                    key={`${one.key}#${i}`}
                    planned={one}
                    onToggle={() => control.toggle(one)}
                    onOpen={() => setOpen({ planned: one })}
                  />
                ))}
                {due.length + lectures.length + met.length + planned.length === 0 && (
                  <p className="px-4 py-3 text-sm text-muted-foreground">
                    {t("Nothing planned")}
                  </p>
                )}
              </Section>
            );
          })}
          <p className="pt-4 text-center">
            <button type="button" className="phone-link" onClick={onHours}>
              {t("Study hours…")}
            </button>
          </p>
        </div>
        {ask && (
          // Over the foot of the list, which keeps room for it at its end.
          <>
            <div className="h-28" aria-hidden />
            <div className="sticky bottom-0 z-10 -mx-3 h-0">{ask}</div>
          </>
        )}
      </Sheet>
      {open && (
        <SittingSheet
          open={open}
          control={control}
          days={hours.map((_, n) => addDays(monday, n)).filter((day) => day >= today)}
          onOpen={onOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** Something without a day. */
function LeftItem({
  work,
  minutes,
  onOpen,
}: {
  work: Work;
  minutes: number;
  onOpen: () => void;
}) {
  const Icon = WORK_ICONS[work.kind];
  return (
    <button type="button" className="phone-item" onClick={onOpen}>
      <span className="phone-kind">
        <Icon aria-hidden />
      </span>
      <span className="phone-item-text">
        <span className="phone-item-title">{workTitle(work)}</span>
        <Meta color={courseColor(work.course.color)}>
          {`${work.course.title} · ${
            work.guess
              ? t("about {time}", { time: duration(minutes) })
              : duration(minutes)
          }`}
        </Meta>
      </span>
    </button>
  );
}

/** One thing of the week: the day it is planned on and how long it takes. */
function SittingSheet({
  open,
  control,
  days,
  onOpen,
  onClose,
}: {
  open: Open;
  control: WeekControl;
  /** The days that can take it. */
  days: Day[];
  onOpen: (thing: Pick<Work, "course" | "kind" | "of" | "deadline">) => void;
  onClose: () => void;
}) {
  const planned = "planned" in open ? open.planned : null;
  const thing =
    "planned" in open
      ? {
          course: open.planned.course,
          kind: open.planned.sitting.kind,
          of: open.planned.sitting.of,
          deadline: open.planned.sitting.deadline,
        }
      : open.work;
  const minutes = "planned" in open ? open.planned.sitting.minutes : open.minutes;
  const then = (change: () => void) => {
    change();
    onClose();
  };
  return (
    <Sheet
      title={planned ? t("Change") : t("Pick a day")}
      closeLabel={t("Done")}
      onClose={onClose}
    >
      <div className="mb-4 px-1">
        <p className="font-semibold text-balance">
          {"planned" in open ? plannedTitle(open.planned) : workTitle(open.work)}
        </p>
        <Meta color={courseColor(thing.course.color)}>
          {[thing.course.title, ...(planned ? plannedDetails(planned) : [])].join(
            " · ",
          )}
        </Meta>
      </div>
      {!planned?.done && days.length > 0 && (
        <>
          <div className="phone-field">
            <span className="phone-field-label">{t("Day")}</span>
            <div className="phone-wrap-chips">
              <Chips
                label={t("Day")}
                chosen={planned?.sitting.day ?? ""}
                chips={days.map((day) => ({
                  id: day,
                  label: formatDate(dateOf(day), { weekday: "short", day: "numeric" }),
                }))}
                onChoose={(day) =>
                  then(() => {
                    if ("work" in open) control.place(open.work, open.minutes, day);
                    else if (day !== open.planned.sitting.day)
                      control.move(open.planned, day);
                  })
                }
              />
            </div>
          </div>
          {(planned ? thing.kind !== "review" : hasTime(thing.kind)) && (
            <div className="phone-field">
              <span className="phone-field-label">{t("Time it takes")}</span>
              <div className="phone-wrap-chips">
                <Chips
                  label={t("Time it takes")}
                  chosen={String(minutes)}
                  chips={workTimes(minutes).map((one) => ({
                    id: String(one),
                    label: duration(one),
                  }))}
                  onChoose={(value) =>
                    then(() => {
                      if (Number(value) === minutes) return;
                      if ("work" in open) control.setTime(open.work, Number(value));
                      else control.setMinutes(open.planned, Number(value));
                    })
                  }
                />
              </div>
            </div>
          )}
        </>
      )}
      <div className="mt-4">
        <button
          type="button"
          className="phone-button"
          onClick={() => then(() => onOpen(thing))}
        >
          {t("Open")}
        </button>
        {planned && !planned.done && days.length > 0 && (
          <button
            type="button"
            className="phone-button"
            onClick={() => then(() => control.remove(planned))}
          >
            {t("Take off this day")}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** How much someone can study on each day of a normal week, on the phone. */
export function HoursSheet({
  study,
  planning,
  onSave,
  onClose,
}: {
  study: StudySettings;
  /** Asked on the way to a plan: the button plans the week. */
  planning: boolean;
  onSave: (hours: Hours, reviews: boolean) => void;
  onClose: () => void;
}) {
  const [hours, setHours] = useState<Hours>(study.hours ?? FIRST_HOURS);
  const [reviews, setReviews] = useState(study.reviews);
  return (
    <Sheet title={t("Study hours")} onClose={onClose}>
      <p className="mb-4 text-center text-sm text-muted-foreground">
        {t("How much can you study in a normal week, beside your lectures?")}
      </p>
      <ul className="phone-list">
        {hours.map((minutes, n) => (
          <li key={n} className="phone-row relative">
            <span className="flex-1">{weekdayName(n)}</span>
            <span className="text-muted-foreground">{studyTime(minutes)}</span>
            <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
            <TimeSelect
              value={minutes}
              times={studyTimes(minutes)}
              label={weekdayName(n)}
              onChange={(next) =>
                setHours(hours.map((one, i) => (i === n ? next : one)))
              }
            />
          </li>
        ))}
      </ul>
      <label className="mt-4 flex items-center gap-3 px-3.5 text-[15px]">
        <input
          type="checkbox"
          checked={reviews}
          onChange={(event) => setReviews(event.target.checked)}
          className="size-5 flex-none accent-[var(--primary-fill)]"
        />
        {t("Review weak spots before an exam")}
      </label>
      <button
        type="button"
        className="phone-button phone-primary mt-5!"
        disabled={hours.every((minutes) => minutes === 0)}
        onClick={() => onSave(hours, reviews)}
      >
        {planning ? t("Plan my week") : t("Save")}
      </button>
    </Sheet>
  );
}
