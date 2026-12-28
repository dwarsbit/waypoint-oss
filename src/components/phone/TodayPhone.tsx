import type { ReactNode } from "react";
import { Check, ChevronRight, Flag, PenLine } from "lucide-react";
import { Section } from "@scholarkit/mobile";
import { formatDate, t } from "@scholarkit/i18n";
import { courseColor, kindLabel, nearDay } from "@/lib/labels";
import type { DatedItem } from "@/lib/tracker";
import type { DatedMeeting, ThesisCourse } from "@/lib/thesis";
import { thingsOn, type Planned } from "@/lib/week-plan";
import { addDays, dateOf, mondayOf, type DatedDeadline, type Day } from "@/lib/year";
import { itemKey, progressText } from "../ItemParts";
import { plannedDetails } from "../WeekParts";
import { Meta, PhoneItem } from "./PhoneItem";
import { MeetingItem, ThesisCard } from "./ThesisPhone";
import { PlannedItem } from "./WeekPhone";

/** How many of the week's other things Today shows before "All". */
const SHOWN = 4;

/**
 * Today on the phone (mock 2): the next deadline on a card with Start writing and Mark done,
 * the lectures of today with their notes, what to read or do today, and the rest of the week.
 */
export function TodayPhone({
  today,
  items,
  deadlines,
  banner,
  onToggle,
  onOpen,
  onDeadline,
  onHandIn,
  onWeek,
  planned,
  onTogglePlanned,
  onOpenPlanned,
  onMyWeek,
  meetings,
  onMeeting,
  thesis,
}: {
  today: Day;
  items: DatedItem[];
  /** The year's deadlines, soonest first. */
  deadlines: DatedDeadline[];
  /** Under the next deadline: what slipped. */
  banner?: React.ReactNode;
  onToggle: (entry: DatedItem) => void;
  onOpen: (entry: DatedItem) => void;
  /** Opens a deadline, with its work and plan. */
  onDeadline: (entry: DatedDeadline) => void;
  onHandIn: (entry: DatedDeadline) => void;
  /** Opens the week in the Tracker. */
  onWeek: () => void;
  /** What Plan my week planned: it shows on those days, not on its own. */
  planned: Planned[];
  onTogglePlanned: (one: Planned) => void;
  onOpenPlanned: (one: Planned) => void;
  /** Opens the planned week, or plans it; none when there is nothing to plan. */
  onMyWeek?: () => void;
  /** The meetings about a thesis, soonest first. */
  meetings: DatedMeeting[];
  onMeeting: (entry: DatedMeeting) => void;
  /** The thesis's card, under the next deadline. */
  thesis?: {
    course: ThesisCourse;
    thisWeek: (chapter: string) => number | null;
    onOpen: () => void;
  };
}) {
  const next = deadlines.find(
    (entry) => entry.deadline.status !== "handed-in" && entry.deadline.due >= today,
  );
  const todays = thingsOn(items, planned, today);
  const lectures = todays.items.filter((entry) => entry.item.kind === "lecture");
  const toDo = todays.items.filter((entry) => entry.item.kind !== "lecture");
  const sunday = addDays(mondayOf(today), 6);
  const hasPlan = planned.some((one) => one.sitting.day <= sunday);

  const row = (entry: DatedItem, check: boolean) => (
    <PhoneItem
      key={itemKey(entry)}
      entry={entry}
      check={check}
      details={
        entry.item.kind === "lecture"
          ? [entry.item.time ?? "", entry.item.where]
          : [
              entry.item.on === today ? "" : nearDay(entry.item.on, today),
              progressText(entry.item),
            ]
      }
      onToggle={() => onToggle(entry)}
      onOpen={() => onOpen(entry)}
    />
  );

  const plannedRow = (one: Planned, n: number) => (
    <PlannedItem
      key={`${one.key}#${one.sitting.day}#${n}`}
      planned={one}
      details={[
        one.sitting.day === today ? "" : nearDay(one.sitting.day, today),
        ...plannedDetails(one),
      ]}
      onToggle={() => onTogglePlanned(one)}
      onOpen={() => onOpenPlanned(one)}
    />
  );
  const meetingsOn = (day: Day) =>
    meetings
      .filter(({ meeting }) => meeting.day === day)
      .map((entry) => (
        <MeetingItem
          key={`${entry.course.path}#${entry.meeting.id}`}
          entry={entry}
          day={day === today ? undefined : nearDay(day, today)}
          onOpen={() => onMeeting(entry)}
        />
      ));
  const meetingsToday = meetingsOn(today);
  const later: ReactNode[] = [];
  let laterMeetings = 0;
  for (let day = addDays(today, 1); day <= sunday; day = addDays(day, 1)) {
    const things = thingsOn(items, planned, day);
    const met = meetingsOn(day);
    laterMeetings += met.length;
    later.push(
      ...met,
      ...things.planned.map(plannedRow),
      ...things.items
        .filter((entry) => entry.item.kind !== "lecture")
        .map((entry) => row(entry, true)),
    );
  }

  return (
    <div className="phone-scroll">
      {next && (
        <NextDeadline
          entry={next}
          today={today}
          onOpen={() => onDeadline(next)}
          onHandIn={() => onHandIn(next)}
        />
      )}
      {thesis && <ThesisCard {...thesis} today={today} />}
      {banner && <div className="mx-4 mt-3">{banner}</div>}
      {meetingsToday.length > 0 && (
        <Section title={t("Meetings today")}>{meetingsToday}</Section>
      )}
      {lectures.length > 0 && (
        <Section title={t("Lectures today")}>
          {lectures.map((entry) => row(entry, false))}
        </Section>
      )}
      {todays.planned.length + toDo.length > 0 && (
        <Section title={t("To do today")}>
          {todays.planned.map(plannedRow)}
          {toDo.map((entry) => row(entry, true))}
        </Section>
      )}
      {later.length > 0 && (
        <Section
          title={t("Later this week")}
          end={
            // The Tracker has no meetings: with nothing else, there is no more to see there.
            (hasPlan || later.length > laterMeetings) && (
              <button
                type="button"
                className="phone-link inline-flex items-center"
                onClick={hasPlan && onMyWeek ? onMyWeek : onWeek}
              >
                {hasPlan && onMyWeek
                  ? t("My week")
                  : t("All {count}", { count: later.length - laterMeetings })}
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            )
          }
        >
          {later.slice(0, SHOWN)}
        </Section>
      )}
      {onMyWeek && (!hasPlan || later.length === 0) && (
        <p className="pt-4 text-center">
          <button type="button" className="phone-link" onClick={onMyWeek}>
            {hasPlan ? t("My week") : t("Plan my week")}
          </button>
        </p>
      )}
      {!next &&
        !thesis &&
        meetingsToday.length === 0 &&
        todays.items.length + todays.planned.length === 0 &&
        later.length === 0 && (
          <p className="phone-empty">{t("Nothing planned for today.")}</p>
        )}
    </div>
  );
}

/** The card on top: the next deadline, when it is due, and what to do about it. */
function NextDeadline({
  entry,
  today,
  onOpen,
  onHandIn,
}: {
  entry: DatedDeadline;
  today: Day;
  onOpen: () => void;
  onHandIn: () => void;
}) {
  const { course, deadline } = entry;
  const when =
    deadline.due === today
      ? t("Due today")
      : deadline.due === addDays(today, 1)
        ? t("Due tomorrow")
        : t("Due {day}", { day: nearDay(deadline.due, today) });
  const day = formatDate(dateOf(deadline.due), { weekday: "short" });
  const writes = deadline.kind !== "exam";
  return (
    <div className="phone-card phone-hero">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
        <Flag className="size-3.5" aria-hidden />
        {when}
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="mt-1.5 block w-full truncate text-left text-xl font-semibold tracking-tight transition-opacity duration-200 active:opacity-45 active:duration-75"
      >
        {deadline.title}
      </button>
      <Meta color={courseColor(course.color)}>
        {[
          course.title,
          kindLabel(deadline.kind),
          deadline.time ? `${day} ${deadline.time}` : day,
        ].join(" · ")}
      </Meta>
      {writes && (
        <div className="mt-3.5 flex gap-2">
          <button type="button" className="phone-small" onClick={onOpen}>
            <PenLine aria-hidden />
            {deadline.document ? t("Your work") : t("Start writing")}
          </button>
          <button type="button" className="phone-small" onClick={onHandIn}>
            <Check aria-hidden />
            {t("Mark as handed in")}
          </button>
        </div>
      )}
    </div>
  );
}
