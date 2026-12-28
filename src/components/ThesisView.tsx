import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, CircleCheck, Flag, Plus } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatDate, formatNumber, t, tn } from "@scholarkit/i18n";
import {
  courseColor,
  duration,
  fromToday,
  monthDay,
  shortDay,
  stepOf,
  wordsLabel,
  workTitle,
} from "@/lib/labels";
import {
  handInOf,
  isHandedIn,
  isWritten,
  lateIn,
  meetingTitle,
  monthsIn,
  nextDraft,
  nextMeeting,
  personOf,
  phaseLabel,
  phasesOf,
  spanOf,
  wordsOf,
  type Chapter,
  type Late,
  type Meeting,
  type ThesisCourse,
} from "@/lib/thesis";
import type { Work } from "@/lib/week-plan";
import { dateOf, daysBetween, type Day, type Deadline } from "@/lib/year";
import { Bar } from "./ItemParts";
import { WeekOffer } from "./WeekParts";

/** What is open beside the page: a chapter, the full draft or a meeting. */
export type ThesisOpen =
  { kind: "chapter"; id: string } | { kind: "full" } | { kind: "meeting"; id: string };

/**
 * The thesis: how far it is, its chapters on one timeline with the milestones, the feedback
 * and the meetings, and under it what this week asks and what to discuss next.
 */
export function ThesisView({
  course,
  today,
  open,
  onOpen,
  week,
  onDone,
  onOpenWork,
  onWeek,
  onDeadline,
  onAddMeeting,
  behind,
  floating,
}: {
  course: ThesisCourse;
  today: Day;
  open: ThesisOpen | null;
  onOpen: (open: ThesisOpen) => void;
  /** What this week asks for the thesis. */
  week: Work[];
  /** Ticks something of this week off; gives the way back. */
  onDone: (work: Work) => () => void;
  onOpenWork: (work: Work) => void;
  /** Opens the Week page. */
  onWeek: () => void;
  onDeadline: (deadline: Deadline) => void;
  onAddMeeting: () => void;
  /** Over the page: the offer to plan the rest again. */
  behind?: ReactNode;
  /** Over the foot: the assistant. */
  floating?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-0 min-w-0 flex-col">
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto",
          // What floats over the foot leaves the last rows room to scroll clear of it.
          Boolean(floating) && "pb-24",
        )}
      >
        {behind && <div className="flex-none border-b px-5 py-3">{behind}</div>}
        <Facts course={course} today={today} onAddMeeting={onAddMeeting} />
        <Timeline
          course={course}
          today={today}
          open={open}
          onOpen={onOpen}
          onDeadline={onDeadline}
        />
        <div className="thesis-below border-t text-[13px]">
          <ThisWeek
            work={week}
            onDone={onDone}
            onOpenWork={onOpenWork}
            onWeek={onWeek}
          />
          <NextMeeting
            course={course}
            today={today}
            onOpen={(id) => onOpen({ kind: "meeting", id })}
            onAddMeeting={onAddMeeting}
          />
        </div>
      </div>
      {floating}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}
const Said = ({ children, more }: { children: ReactNode; more?: ReactNode }) => (
  <p className="mt-0.5 font-medium">
    {children}{" "}
    {more && <span className="font-normal text-muted-foreground">{more}</span>}
  </p>
);

/** The four numbers on top: the hand-in, the words, and what comes next. */
function Facts({
  course,
  today,
  onAddMeeting,
}: {
  course: ThesisCourse;
  today: Day;
  onAddMeeting: () => void;
}) {
  const { thesis } = course;
  const handIn = handInOf(course);
  const { written, words } = wordsOf(thesis);
  const next = isHandedIn(course) ? null : nextDraft(thesis);
  const [title, day] = next
    ? [next.title, next.draft]
    : [t("Full draft"), thesis.full.draft];
  const over = isHandedIn(course) || (!next && thesis.full.sent !== null);
  const meeting = nextMeeting(course, today);
  return (
    <div className="thesis-facts flex-none border-b text-[13px]">
      <Fact label={t("Hand in")}>
        {handIn ? (
          <Said
            more={isHandedIn(course) ? t("Handed in") : fromToday(handIn.due, today)}
          >
            {shortDay(handIn.due)}
          </Said>
        ) : (
          <Said>{t("No day yet")}</Said>
        )}
      </Fact>
      <Fact label={t("Written")}>
        <Said more={t("of {count} words", { count: formatNumber(words) })}>
          <span className="tabular-nums">{formatNumber(written)}</span>
        </Said>
        <Bar done={written} total={words} className="mt-1.5" />
      </Fact>
      <Fact label={t("Next draft")}>
        {over || !day ? (
          <Said>{t("All drafts are written")}</Said>
        ) : (
          <Said
            more={
              day < today ? (
                <span className="text-destructive">
                  {t("was due {day}", { day: monthDay(day) })}
                </span>
              ) : (
                t("by {day}", { day: shortDay(day) })
              )
            }
          >
            {title}
          </Said>
        )}
      </Fact>
      <Fact label={t("Next meeting")}>
        {meeting ? (
          <Said more={shortDay(meeting.day)}>
            {personOf(thesis, meeting) || t("Your supervisor")}
          </Said>
        ) : (
          <button
            type="button"
            className="mt-0.5 flex items-center gap-1 font-medium text-tint-foreground hover:underline"
            onClick={onAddMeeting}
          >
            <Plus className="size-3" aria-hidden />
            {t("Add meetings")}
          </button>
        )}
      </Fact>
    </div>
  );
}

const tinted = (color: string, percent: number) =>
  `color-mix(in oklab, ${color} ${percent}%, var(--card))`;
const hatched = (color: string, wide = 3) =>
  `repeating-linear-gradient(135deg, ${tinted(color, 28)} 0 ${wide}px, transparent ${wide}px ${wide * 2}px)`;

/** The width of an element, as it is now. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(element);
    setWidth(element.getBoundingClientRect().width);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

interface FlagAt {
  key: string;
  title: string;
  day: Day;
  done: boolean;
  deadline: Deadline | null;
}

/**
 * Where each milestone's name goes: under its flag, one line lower when the one before is in
 * the way, and nowhere when that one is too.
 */
export function flagLines(
  flags: Array<{ title: string; at: number }>,
  width: number,
): Array<0 | 1 | null> {
  const ends = [-Infinity, -Infinity];
  return flags.map(({ title, at }) => {
    const half = (title.length * 5.8) / 2 + 3;
    const x = Math.min(width - half, Math.max(half, at));
    const line = ends.findIndex((end) => x - half >= end);
    if (line < 0) return null;
    ends[line] = x + half;
    return line as 0 | 1;
  });
}

const ROW = "relative flex items-center border-b px-5";
const NAME = "thesis-name flex-none pr-3 text-left";

function Timeline({
  course,
  today,
  open,
  onOpen,
  onDeadline,
}: {
  course: ThesisCourse;
  today: Day;
  open: ThesisOpen | null;
  onOpen: (open: ThesisOpen) => void;
  onDeadline: (deadline: Deadline) => void;
}) {
  const { thesis } = course;
  const [lane, width] = useWidth();
  const color = courseColor(course.color);
  const handIn = handInOf(course);
  const due = handIn?.due ?? thesis.full.revised ?? thesis.starts;
  const span = spanOf(course, course.deadlines);
  const total = Math.max(1, daysBetween(span.starts, span.ends));
  const share = (day: Day) => daysBetween(span.starts, day) / total;
  const at = (day: Day) => `${share(day) * 100}%`;
  const wide = (from: Day, to: Day) =>
    `calc(${Math.max(0, share(to) - share(from)) * 100}% - 2px)`;
  const inside = today >= span.starts && today <= span.ends;
  const months = monthsIn(span);
  const flags: FlagAt[] = [
    ...course.deadlines.map((deadline) => ({
      key: deadline.id,
      title: deadline === handIn ? t("Hand in") : deadline.title,
      day: deadline.due,
      done: deadline.status === "handed-in",
      deadline,
    })),
    ...(thesis.full.draft
      ? [
          {
            key: "\nfull",
            title: t("Full draft"),
            day: thesis.full.sent ?? thesis.full.draft,
            done: thesis.full.sent !== null,
            deadline: null,
          },
        ]
      : []),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const lines = flagLines(
    flags.map(({ title, day }) => ({ title, at: share(day) * width })),
    width,
  );
  const next = nextMeeting(course, today);

  return (
    <section
      aria-label={t("Timeline")}
      className="thesis-timeline relative flex-none text-[13px]"
    >
      <div className="thesis-lane absolute inset-y-0" aria-hidden>
        {months.map((day) => (
          <span
            key={day}
            className="absolute inset-y-0 w-px bg-border/60"
            style={{ left: at(day) }}
          />
        ))}
      </div>
      <div className="relative">
        <div className="flex h-8 items-center border-b px-5 text-xs text-muted-foreground">
          <span className={NAME} />
          <span className="relative h-4 flex-1" ref={lane}>
            {months.map((day) => (
              <span
                key={day}
                className={cn(
                  "absolute pl-1.5",
                  // Room for a name before the end.
                  share(day) > 0.97 && "hidden",
                )}
                style={{ left: at(day) }}
              >
                {formatDate(dateOf(day), {
                  month: "short",
                  ...(day.slice(5, 7) === "01" ? { year: "numeric" } : {}),
                })}
              </span>
            ))}
          </span>
        </div>

        <div className={cn(ROW, "h-10")}>
          <span className={cn(NAME, "text-muted-foreground")}>{t("Phases")}</span>
          <span className="relative h-6 flex-1">
            {phasesOf(thesis.starts, due, thesis.kind).map(({ id, starts, ends }) => {
              const now = today >= starts && today <= ends;
              return (
                <span
                  key={id}
                  className={cn(
                    "absolute inset-y-0 flex items-center overflow-hidden rounded-md px-2.5 text-xs font-medium whitespace-nowrap",
                    now
                      ? "bg-tint-soft text-tint-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                  aria-current={now ? "step" : undefined}
                  style={{ left: at(starts), width: wide(starts, ends) }}
                >
                  {phaseLabel(thesis.kind, id)}
                </span>
              );
            })}
          </span>
        </div>

        <div className={cn(ROW, lines.includes(1) ? "h-[62px]" : "h-12")}>
          <span className={cn(NAME, "text-muted-foreground")}>{t("Milestones")}</span>
          <span className="relative h-9 flex-1">
            {flags.map(({ key, title, day, done, deadline }, n) => {
              const line = lines[n];
              const half = (title.length * 5.8) / 2 + 3;
              const x = share(day) * width;
              // A name keeps inside the timeline: its flag stays on the day.
              const shift = Math.max(half - x, 0) + Math.min(width - half - x, 0);
              return (
                <button
                  key={key}
                  type="button"
                  title={`${title}, ${shortDay(day)}`}
                  aria-label={`${title}, ${shortDay(day)}${done ? `, ${t("Done")}` : ""}`}
                  onClick={() =>
                    deadline ? onDeadline(deadline) : onOpen({ kind: "full" })
                  }
                  // Over the line for today, which would run through a name.
                  className="absolute top-0 z-10 flex -translate-x-1/2 flex-col items-center rounded hover:underline"
                  style={{ left: at(day) }}
                >
                  {done ? (
                    <CircleCheck className="size-3.5 text-success" aria-hidden />
                  ) : (
                    <Flag className="size-3.5 text-tint-foreground" aria-hidden />
                  )}
                  {line !== null && (
                    <span
                      className={cn(
                        "bg-card px-0.5 text-2xs whitespace-nowrap",
                        line === 1 ? "mt-4" : "mt-0.5",
                        done ? "text-muted-foreground" : "font-medium",
                      )}
                      style={{ transform: `translateX(${shift}px)` }}
                    >
                      {title}
                    </span>
                  )}
                </button>
              );
            })}
          </span>
        </div>

        {thesis.chapters.map((chapter) => (
          <TimelineRow
            key={chapter.id}
            title={chapter.title}
            meta={
              chapter.written > 0
                ? wordsLabel(chapter.written, chapter.words)
                : tn(chapter.words, "{count} word", "{count} words", {
                    count: formatNumber(chapter.words),
                  })
            }
            done={chapter.done !== null}
            active={open?.kind === "chapter" && open.id === chapter.id}
            onClick={() => onOpen({ kind: "chapter", id: chapter.id })}
          >
            <ChapterBars chapter={chapter} color={color} at={at} wide={wide} />
          </TimelineRow>
        ))}
        {thesis.full.draft && (
          <TimelineRow
            title={t("Full draft")}
            meta={
              thesis.full.feedback
                ? t("Feedback, then revise")
                : t("Every chapter together")
            }
            active={open?.kind === "full"}
            onClick={() => onOpen({ kind: "full" })}
          >
            {(() => {
              const sent = thesis.full.sent ?? thesis.full.draft;
              const back = thesis.full.back ?? thesis.full.feedback;
              const { revised } = thesis.full;
              return (
                <>
                  {back && (
                    <span
                      className="absolute inset-y-0 rounded-[5px] border"
                      style={{
                        left: at(sent),
                        width: wide(sent, back),
                        borderColor: tinted(color, 45),
                        background: hatched(color),
                      }}
                    />
                  )}
                  {revised && (
                    <span
                      className="absolute inset-y-0 rounded-[5px]"
                      style={{
                        left: at(back ?? sent),
                        width: wide(back ?? sent, revised),
                        background: tinted(color, 26),
                      }}
                    />
                  )}
                  {revised && revised < due && (
                    <span
                      className="absolute inset-y-0 rounded-[5px] border border-dashed"
                      style={{ left: at(revised), width: wide(revised, due) }}
                    />
                  )}
                </>
              );
            })()}
          </TimelineRow>
        )}

        {thesis.meetings.length > 0 && (
          <div className={cn(ROW, "h-9")}>
            <span className={cn(NAME, "text-muted-foreground")}>{t("Meetings")}</span>
            <span className="relative h-5 flex-1">
              {thesis.meetings.map((meeting) => {
                const name = `${meetingTitle(thesis, meeting)}, ${shortDay(meeting.day)}`;
                const past = meeting.day < today;
                const chosen = open?.kind === "meeting" && open.id === meeting.id;
                return (
                  <button
                    key={meeting.id}
                    type="button"
                    aria-label={name}
                    title={name}
                    onClick={() => onOpen({ kind: "meeting", id: meeting.id })}
                    className="absolute grid size-5 -translate-x-1/2 place-items-center rounded-full hover:bg-muted"
                    style={{ left: at(meeting.day) }}
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        past
                          ? "bg-muted-foreground/50"
                          : meeting !== next &&
                              "border-[1.5px] border-muted-foreground",
                        chosen && "outline-2 outline-offset-2 outline-ring",
                      )}
                      style={meeting === next ? { background: color } : undefined}
                    />
                  </button>
                );
              })}
            </span>
          </div>
        )}
        <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-1.5 text-2xs text-muted-foreground">
          <Key style={{ background: color }}>{t("Written")}</Key>
          <Key style={{ background: tinted(color, 26) }}>{t("Write or revise")}</Key>
          <Key
            className="border"
            style={{ borderColor: tinted(color, 45), background: hatched(color, 2) }}
          >
            {t("With your supervisor")}
          </Key>
          <Key className="border border-dashed border-muted-foreground/50">
            {t("To spare")}
          </Key>
        </div>
      </div>
      {inside && (
        <div
          className="thesis-lane pointer-events-none absolute top-2 bottom-9"
          aria-hidden
        >
          <span
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded bg-[var(--primary-fill)]"
            style={{ left: at(today) }}
          />
          <span
            className="absolute -top-0.5 -translate-x-1/2 rounded-full bg-[var(--primary-fill)] px-1.5 text-2xs font-medium text-primary-foreground"
            style={{ left: at(today) }}
          >
            {t("Today")}
          </span>
        </div>
      )}
    </section>
  );
}

function Key({
  className,
  style,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  children: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-[3px]", className)} style={style} />
      {children}
    </span>
  );
}

function TimelineRow({
  title,
  meta,
  done = false,
  active,
  onClick,
  children,
}: {
  title: string;
  meta: string;
  done?: boolean;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        ROW,
        "h-11 w-full hover:bg-muted/50",
        active && "bg-tint-soft hover:bg-tint-soft",
      )}
    >
      <span className={NAME}>
        <span className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{title}</span>
          {done && (
            <Check className="size-3.5 flex-none text-success" aria-label={t("Done")} />
          )}
        </span>
        <span className="block truncate text-2xs text-muted-foreground tabular-nums">
          {meta}
        </span>
      </span>
      <span className="relative h-5 flex-1">{children}</span>
    </button>
  );
}

/** A chapter on the timeline: writing it, with the words it has, its feedback and revising. */
function ChapterBars({
  chapter,
  color,
  at,
  wide,
}: {
  chapter: Chapter;
  color: string;
  at: (day: Day) => string;
  wide: (from: Day, to: Day) => string;
}) {
  const { starts, draft, done } = chapter;
  const drafted = chapter.sent ?? (done && !draft ? done : draft);
  if (!drafted) return null;
  const from = starts && starts < drafted ? starts : drafted;
  const back = chapter.back ?? chapter.feedback;
  const revised = done && back && done > back ? done : chapter.revised;
  const over = done !== null || chapter.sent !== null;
  return (
    <>
      <span
        className="absolute inset-y-0 min-w-1 overflow-hidden rounded-[5px]"
        style={{
          left: at(from),
          width: wide(from, drafted),
          background: tinted(color, over ? 45 : 26),
        }}
      >
        {!over && chapter.written > 0 && chapter.words > 0 && (
          <span
            className="absolute inset-y-0 left-0"
            style={{
              width: `${Math.min(100, (chapter.written / chapter.words) * 100)}%`,
              background: color,
            }}
          />
        )}
      </span>
      {back && (
        <span
          className={cn(
            "absolute inset-y-0 rounded-[5px] border",
            done && "opacity-70",
          )}
          style={{
            left: at(drafted),
            width: wide(drafted, back),
            borderColor: tinted(color, 45),
            background: hatched(color),
          }}
        />
      )}
      {back && revised && (
        <span
          className="absolute inset-y-0 rounded-[5px]"
          style={{
            left: at(back),
            width: wide(back, revised),
            background: tinted(color, done ? 45 : 26),
          }}
        />
      )}
    </>
  );
}

const LINK =
  "mt-1.5 flex items-center gap-1 text-xs font-medium text-tint-foreground hover:underline";

/** Under the timeline: what this week asks. */
function ThisWeek({
  work,
  onDone,
  onOpenWork,
  onWeek,
}: {
  work: Work[];
  onDone: (work: Work) => () => void;
  onOpenWork: (work: Work) => void;
  onWeek: () => void;
}) {
  // What was ticked here stays in the list, to take it back.
  const [ticked, setTicked] = useState<Array<{ work: Work; undo: () => void }>>([]);
  const rows = [
    ...ticked.filter((one) => !work.some(({ key }) => key === one.work.key)),
    ...work.map((one) => ({ work: one, undo: null })),
  ];
  const minutes = work.reduce((sum, one) => sum + one.minutes, 0);
  return (
    <section className="min-w-0 px-5 py-4" aria-label={t("This week")}>
      <div className="flex items-baseline gap-2">
        <h2 className="flex-1 font-semibold">{t("This week")}</h2>
        {minutes > 0 && (
          <span className="text-xs text-muted-foreground">
            {t("about {time}", { time: duration(minutes) })}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          {t("Nothing to do for your thesis this week.")}
        </p>
      ) : (
        <ul className="mt-2">
          {rows.map(({ work: one, undo }) => {
            const name = workTitle(one);
            return (
              <li key={one.key} className="flex min-h-9 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={undo !== null}
                  onChange={() => {
                    if (undo) {
                      undo();
                      setTicked((all) =>
                        all.filter((other) => other.work.key !== one.key),
                      );
                    } else {
                      const back = onDone(one);
                      setTicked((all) => [
                        ...all.filter((other) => other.work.key !== one.key),
                        { work: one, undo: back },
                      ]);
                    }
                  }}
                  aria-label={
                    undo
                      ? t("{name}, done", { name })
                      : t("Mark {name} as done", { name })
                  }
                  className="size-4 flex-none cursor-pointer accent-[var(--primary-fill)]"
                />
                <button
                  type="button"
                  onClick={() => onOpenWork(one)}
                  className={cn(
                    "min-w-0 flex-1 truncate text-left hover:underline",
                    undo && "text-muted-foreground line-through",
                  )}
                >
                  {name}
                </button>
                <span className="max-w-[45%] flex-none truncate text-xs text-muted-foreground">
                  {[
                    one.guess
                      ? t("about {time}", { time: duration(one.minutes) })
                      : duration(one.minutes),
                    one.kind === "step"
                      ? stepOf({
                          ...one,
                          deadline: one.chapter || one.meeting ? null : one.towards,
                        })
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className={LINK} onClick={onWeek}>
        {t("Open in Week")}
        <ChevronRight className="size-3" aria-hidden />
      </button>
    </section>
  );
}

/** "Thu, Mar 18 at 14:00 · Room C3.08". */
export const meetingWhen = ({ day, time, where }: Meeting) =>
  [time ? t("{day} at {time}", { day: shortDay(day), time }) : shortDay(day), where]
    .filter(Boolean)
    .join(" · ");

/** Beside this week: what to talk about next time. */
function NextMeeting({
  course,
  today,
  onOpen,
  onAddMeeting,
}: {
  course: ThesisCourse;
  today: Day;
  onOpen: (id: string) => void;
  onAddMeeting: () => void;
}) {
  const meeting = nextMeeting(course, today);
  const open = meeting?.discuss.filter((one) => !one.done) ?? [];
  return (
    <section className="min-w-0 px-5 py-4" aria-label={t("Next meeting")}>
      <div className="flex items-baseline gap-2">
        <h2 className="flex-1 font-semibold">{t("Next meeting")}</h2>
        {meeting && (
          <span className="truncate text-xs text-muted-foreground">
            {meetingWhen(meeting)}
          </span>
        )}
      </div>
      {!meeting && (
        <p className="mt-2 text-muted-foreground">
          {t("Plan when you see your supervisor, and collect what to talk about.")}
        </p>
      )}
      {open.length > 0 && (
        <ul className="mt-2">
          {open.map((one, n) => (
            <li key={n} className="flex min-h-9 items-center gap-2.5">
              <span className="mx-1.5 size-1 flex-none rounded-full bg-muted-foreground" />
              <span className="min-w-0 flex-1">{one.text}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={LINK}
        onClick={() => (meeting ? onOpen(meeting.id) : onAddMeeting())}
      >
        <Plus className="size-3" aria-hidden />
        {meeting ? t("Add something to discuss") : t("Add meetings")}
      </button>
    </section>
  );
}

/** What is late in a thesis, and the offer to plan the rest of it again. */
export function BehindOffer({
  course,
  late,
  onAccept,
  onDismiss,
}: {
  course: ThesisCourse;
  late: Late[];
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    <WeekOffer
      again
      text={lateText(course, late)}
      action={t("Plan again")}
      onAccept={onAccept}
      onDismiss={onDismiss}
    />
  );
}

function lateText(course: ThesisCourse, late: Late[]): string {
  const [first] = late;
  const chapter = course.thesis.chapters.find((one) => one.id === first.chapter);
  const day = shortDay(first.day);
  if (late.length > 1)
    return tn(
      late.length,
      "{count} day of your thesis plan has passed. Plan the rest again?",
      "{count} days of your thesis plan have passed. Plan the rest again?",
    );
  if (!chapter)
    return first.what === "draft"
      ? t("Your full draft was due on {day}. Plan the rest again?", { day })
      : t("Your thesis was to be revised by {day}. Plan the rest again?", { day });
  if (first.what === "revised")
    return t("{chapter} was to be revised by {day}. Plan the rest again?", {
      chapter: chapter.title,
      day,
    });
  const left = chapter.words - chapter.written;
  return isWritten(chapter) || left <= 0
    ? t("The draft of {chapter} was due on {day}. Plan the rest again?", {
        chapter: chapter.title,
        day,
      })
    : tn(
        left,
        "The draft of {chapter} was due on {day}, with {count} word to go. Plan the rest again?",
        "The draft of {chapter} was due on {day}, with {count} words to go. Plan the rest again?",
        { chapter: chapter.title, day, count: formatNumber(left) },
      );
}

/** The late days of a thesis, as the key of a Not now. */
export const lateKeyOf = (course: ThesisCourse, today: Day) =>
  lateIn(course, today)
    .map((one) => `${course.path}#${one.chapter ?? ""} ${one.what} ${one.day}`)
    .join("\n");
