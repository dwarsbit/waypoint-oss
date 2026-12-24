import { Check, ChevronRight, Flag, PenLine } from "lucide-react";
import { Section } from "@scholarkit/mobile";
import { formatDate, t } from "@scholarkit/i18n";
import { courseColor, kindLabel, nearDay } from "@/lib/labels";
import { onDay, type DatedItem } from "@/lib/tracker";
import { addDays, dateOf, mondayOf, type DatedDeadline, type Day } from "@/lib/year";
import { itemKey, progressText } from "../ItemParts";
import { Meta, PhoneItem } from "./PhoneItem";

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
}) {
  const next = deadlines.find(
    (entry) => entry.deadline.status !== "handed-in" && entry.deadline.due >= today,
  );
  const todays = onDay(items, today);
  const lectures = todays.filter((entry) => entry.item.kind === "lecture");
  const toDo = todays.filter((entry) => entry.item.kind !== "lecture");
  const sunday = addDays(mondayOf(today), 6);
  const later = items.filter(
    (entry) =>
      entry.item.kind !== "lecture" && entry.item.on > today && entry.item.on <= sunday,
  );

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
      {banner && <div className="mx-4 mt-3">{banner}</div>}
      {lectures.length > 0 && (
        <Section title={t("Lectures today")}>
          {lectures.map((entry) => row(entry, false))}
        </Section>
      )}
      {toDo.length > 0 && (
        <Section title={t("To do today")}>
          {toDo.map((entry) => row(entry, true))}
        </Section>
      )}
      {later.length > 0 && (
        <Section
          title={t("Later this week")}
          end={
            <button
              type="button"
              className="phone-link inline-flex items-center"
              onClick={onWeek}
            >
              {t("All {count}", { count: later.length })}
              <ChevronRight className="size-3.5" aria-hidden />
            </button>
          }
        >
          {later.slice(0, SHOWN).map((entry) => row(entry, true))}
        </Section>
      )}
      {!next && todays.length === 0 && later.length === 0 && (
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
