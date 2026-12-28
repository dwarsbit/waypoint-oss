import type { ReactNode } from "react";
import { BookText, Check, ChevronRight, Flag, Users } from "lucide-react";
import { Section, Sheet } from "@scholarkit/mobile";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import { courseColor, fromToday, monthDay, shortDay, wordsLabel } from "@/lib/labels";
import {
  handInOf,
  isHandedIn,
  meetingDetails,
  meetingTitle,
  nextDraft,
  personOf,
  stateLabel,
  stateOf,
  wordsOf,
  type Chapter,
  type DatedMeeting,
  type ThesisCourse,
} from "@/lib/thesis";
import type { Day, Deadline } from "@/lib/year";
import { Bar } from "../ItemParts";
import { meetingWhen, type ThesisOpen } from "../ThesisView";
import { Meta } from "./PhoneItem";

/** How many days "Coming up" shows in the thesis's sheet. */
const COMING = 4;

/** What a thesis waits for now: the next draft, the supervisor, or handing it in. */
function nextOf(
  course: ThesisCourse,
  today: Day,
): { title: string; chapter: Chapter | null } {
  const { thesis } = course;
  const chapter = nextDraft(thesis);
  const by = (chapter: string, day: Day) =>
    day < today
      ? t("{chapter} was due {day}", { chapter, day: monthDay(day) })
      : t("{chapter} by {day}", { chapter, day: monthDay(day) });
  if (chapter?.draft)
    return {
      title: by(chapter.title, chapter.draft),
      chapter,
    };
  const { full } = thesis;
  if (full.draft && !full.sent)
    return {
      title: by(t("Full draft"), full.draft),
      chapter: null,
    };
  if (full.sent && !full.back && full.feedback)
    return {
      title: t("Feedback by {day}", { day: monthDay(full.feedback) }),
      chapter: null,
    };
  const handIn = handInOf(course);
  return {
    title: handIn
      ? t("Hand in on {day}", { day: monthDay(handIn.due) })
      : t("All drafts are written"),
    chapter: null,
  };
}

/** On Today: what comes next in the thesis, and how far that is (mock 9). */
export function ThesisCard({
  course,
  today,
  thisWeek,
  onOpen,
}: {
  course: ThesisCourse;
  today: Day;
  /** The words this week asks of a chapter; null when it asks none. */
  thisWeek: (chapter: string) => number | null;
  onOpen: () => void;
}) {
  if (isHandedIn(course)) return null;
  const { title, chapter } = nextOf(course, today);
  const { written, words } = chapter ?? wordsOf(course.thesis);
  const share = chapter && thisWeek(chapter.id);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="phone-card phone-hero block w-[calc(100%-32px)] text-left active:bg-muted"
    >
      <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
        <BookText className="size-3.5" aria-hidden />
        <span className="flex-1">{t("Your thesis")}</span>
        <ChevronRight className="size-4" aria-hidden />
      </span>
      <span className="mt-1.5 block truncate text-lg font-semibold tracking-tight">
        {title}
      </span>
      <span className="mt-0.5 mb-2.5 block text-sm text-muted-foreground tabular-nums">
        {[
          wordsLabel(written, words),
          share ? t("about {count} this week", { count: formatNumber(share) }) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <Bar done={written} total={words} className="h-1.5" />
    </button>
  );
}

/** Under a chapter's name: its words, and the day that comes next. */
function chapterDetails({ words, written, draft, ...round }: Chapter): string {
  const state = stateOf({ words, written, draft, ...round });
  if (state === "done") return stateLabel(state);
  if (state === "with-supervisor")
    return [
      stateLabel(state),
      round.feedback ? t("back by {day}", { day: monthDay(round.feedback) }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  if (state === "revising")
    return [
      stateLabel(state),
      round.revised ? t("done by {day}", { day: monthDay(round.revised) }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  return [
    written > 0
      ? wordsLabel(written, words)
      : tn(words, "{count} word", "{count} words", { count: formatNumber(words) }),
    draft ? t("draft by {day}", { day: monthDay(draft) }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function ThesisRow({
  icon,
  title,
  details,
  done = false,
  onOpen,
}: {
  icon?: ReactNode;
  title: string;
  details: string;
  done?: boolean;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="phone-item" onClick={onOpen}>
      {icon && <span className="phone-kind">{icon}</span>}
      <span className="phone-item-text">
        <span className="phone-item-title">{title}</span>
        <span className="phone-item-meta">
          <span>{details}</span>
        </span>
      </span>
      {done ? (
        <Check className="size-5 flex-none text-success" aria-hidden />
      ) : (
        <ChevronRight className="size-5 flex-none text-muted-foreground" aria-hidden />
      )}
    </button>
  );
}

/** The thesis on the phone, in a sheet over Today: its chapters, and the days coming up. */
export function ThesisSheet({
  course,
  today,
  banner,
  ask,
  onOpen,
  onDeadline,
  onAddMeeting,
  onChange,
  onClose,
}: {
  course: ThesisCourse;
  today: Day;
  /** The offer to plan the rest again. */
  banner?: ReactNode;
  /** The assistant, at the foot. */
  ask?: ReactNode;
  onOpen: (open: ThesisOpen) => void;
  onDeadline: (deadline: Deadline) => void;
  onAddMeeting: () => void;
  /** Opens the plan itself, to change it. */
  onChange: () => void;
  onClose: () => void;
}) {
  const { thesis } = course;
  const { full } = thesis;
  const { written, words } = wordsOf(thesis);
  const handIn = handInOf(course);
  const coming = [
    ...thesis.meetings
      .filter((one) => one.day >= today)
      .map((meeting) => ({
        key: meeting.id,
        day: `${meeting.day} ${meeting.time ?? ""}`,
        icon: <Users aria-hidden />,
        title: meetingTitle(thesis, meeting),
        details: [
          meetingWhen({ ...meeting, where: "" }),
          ...meetingDetails({ ...meeting, time: null, where: "" }),
        ].join(" · "),
        open: () => onOpen({ kind: "meeting", id: meeting.id }),
      })),
    ...course.deadlines
      .filter((one) => one.due >= today && one.status !== "handed-in")
      .map((deadline) => ({
        key: `#${deadline.id}`,
        day: deadline.due,
        icon: <Flag aria-hidden />,
        title: deadline.title,
        details: shortDay(deadline.due),
        open: () => onDeadline(deadline),
      })),
  ]
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(0, COMING);
  return (
    <Sheet
      title={t("Your thesis")}
      closeLabel={t("Done")}
      onClose={onClose}
      action={
        <button type="button" className="phone-link" onClick={onChange}>
          {t("Change")}
        </button>
      }
    >
      <div className="-mx-4">
        <p className="px-5 text-center text-sm text-muted-foreground">
          {!handIn
            ? course.title
            : isHandedIn(course)
              ? t("Handed in")
              : t("Hand in on {day}, {when}", {
                  day: monthDay(handIn.due),
                  when: fromToday(handIn.due, today),
                })}
        </p>
        {banner && <div className="mx-4 mt-3">{banner}</div>}
        <Section
          title={t("Chapters")}
          end={
            <span className="font-normal tabular-nums">
              {wordsLabel(written, words)}
            </span>
          }
        >
          {thesis.chapters.map((chapter) => (
            <ThesisRow
              key={chapter.id}
              title={chapter.title}
              details={chapterDetails(chapter)}
              done={chapter.done !== null}
              onOpen={() => onOpen({ kind: "chapter", id: chapter.id })}
            />
          ))}
          {full.draft && (
            <ThesisRow
              title={t("Full draft")}
              details={
                full.back
                  ? stateLabel("revising")
                  : full.sent
                    ? t("with {name} since {day}", {
                        name: personOf(thesis) || t("your supervisor"),
                        day: monthDay(full.sent),
                      })
                    : t("by {day}", { day: monthDay(full.draft) })
              }
              onOpen={() => onOpen({ kind: "full" })}
            />
          )}
        </Section>
        <Section
          title={t("Coming up")}
          end={
            <button type="button" className="phone-link" onClick={onAddMeeting}>
              {t("Add meeting")}
            </button>
          }
        >
          {coming.map(({ key, icon, title, details, open }) => (
            <ThesisRow
              key={key}
              icon={icon}
              title={title}
              details={details}
              onOpen={open}
            />
          ))}
          {coming.length === 0 && (
            <p className="px-4 py-3 text-sm text-muted-foreground">
              {t("No meetings or deadlines coming up.")}
            </p>
          )}
        </Section>
      </div>
      {ask && (
        // Over the foot of the list, which keeps room for it at its end.
        <>
          <div className="h-28" aria-hidden />
          <div className="sticky bottom-0 z-10 -mx-3 h-0">{ask}</div>
        </>
      )}
    </Sheet>
  );
}

/** A meeting among the phone's rows: it has its own time, and nothing to tick off. */
export function MeetingItem({
  entry: { course, meeting },
  day,
  onOpen,
}: {
  entry: DatedMeeting;
  /** Its day, where the list has more than one. */
  day?: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="phone-item" onClick={onOpen}>
      <span className="phone-kind">
        <Users aria-hidden />
      </span>
      <span className="phone-item-text">
        <span className="phone-item-title">{meetingTitle(course.thesis, meeting)}</span>
        <Meta color={courseColor(course.color)}>
          {[course.title, day, ...meetingDetails(meeting)].filter(Boolean).join(" · ")}
        </Meta>
      </span>
    </button>
  );
}
