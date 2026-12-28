import { useState, type ReactNode } from "react";
import {
  Clock,
  ExternalLink,
  Inbox,
  MapPin,
  NotebookPen,
  Pencil,
  RotateCcw,
  Send,
  Unlink,
  X,
  Check,
} from "lucide-react";
import { Sheet } from "@scholarkit/mobile";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import { DateField } from "@scholarkit/editor/components/DateField";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, formatNumber, t, tn } from "@scholarkit/i18n";
import { useDocumentSource, useProjectState, writtenIn } from "@/lib/documents";
import { courseColor, editedLabel, monthDay, shortDay, wordsLabel } from "@/lib/labels";
import {
  daysLabel,
  handInOf,
  idAfter,
  isHandedIn,
  meetingTitle,
  moveMeeting,
  PHASES,
  personOf,
  phaseLabel,
  planAgain,
  receiveRound,
  REVISE,
  rhythmLabel,
  rhythmOf,
  sendRound,
  stateLabel,
  stateOf,
  withChapter,
  withChapterIds,
  withFull,
  withMeeting,
  withMeetingIds,
  withoutMeeting,
  wordsOf,
  type Chapter,
  type ChapterDocument,
  type Meeting,
  type MeetingDraft,
  type Round,
  type Thesis,
  type ThesisCourse,
  meetingDays,
} from "@/lib/thesis";
import { isDay, type Day, type Deadline, type NotesPageRef } from "@/lib/year";
import { DialogButtons, Field, INPUT } from "./Forms";
import { Bar } from "./ItemParts";
import { useTakeNotes } from "./LectureNotes";
import { IconButton, StepList, Steps } from "./Steps";
import { APP_NAMES, AppMark, courseBinder } from "./YourWork";
import { LinkChapterDialog, StartChapters } from "./ChapterWork";
import { NumberField } from "./ThesisDialogs";
import type { ThesisOpen } from "./ThesisView";

/** Changes the thesis as it is now. */
export type ChangeThesis = (change: (course: ThesisCourse) => ThesisCourse) => void;

interface PanelProps {
  course: ThesisCourse;
  /** On the phone it is a sheet instead of a panel. */
  phone: boolean;
  today: Day;
  onChange: ChangeThesis;
  /** Opens something else of the thesis, or the same under its new name. */
  onOpen: (open: ThesisOpen) => void;
  onClose: () => void;
}

/** Beside the timeline: the chapter, the full draft or the meeting that is open. */
export function ThesisPanel({
  open,
  thisWeek,
  onDeadline,
  onLinkNotes,
  ...props
}: PanelProps & {
  open: ThesisOpen;
  /** The words this week asks of a chapter; null when it asks none. */
  thisWeek: (chapter: string) => number | null;
  onDeadline: (deadline: Deadline) => void;
  onLinkNotes: (meeting: string, project: string, page: NotesPageRef) => void;
}) {
  const { thesis } = props.course;
  if (open.kind === "full")
    return <FullDraftPanel {...props} onDeadline={onDeadline} />;
  if (open.kind === "chapter") {
    const chapter = thesis.chapters.find((one) => one.id === open.id);
    return chapter ? (
      <ChapterPanel
        key={chapter.id}
        {...props}
        chapter={chapter}
        thisWeek={thisWeek(chapter.id)}
      />
    ) : null;
  }
  const meeting = thesis.meetings.find((one) => one.id === open.id);
  return meeting ? (
    <MeetingPanel
      key={meeting.id}
      {...props}
      meeting={meeting}
      onLinkNotes={(project, page) => onLinkNotes(meeting.id, project, page)}
    />
  ) : null;
}

/** The panel around it: what it is, its name and course, and the buttons on top. */
function Panel({
  course,
  phone,
  pill,
  title,
  onEdit,
  onClose,
  head,
  children,
}: {
  course: ThesisCourse;
  phone: boolean;
  pill: string;
  title: string;
  onEdit?: () => void;
  onClose: () => void;
  head: ReactNode;
  children: ReactNode;
}) {
  const name = (
    <>
      <h2 className="mt-2.5 text-base font-semibold">{title}</h2>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          className="size-2 flex-none rounded-full"
          style={{ background: courseColor(course.color) }}
        />
        {course.title}
      </p>
      {head}
    </>
  );
  if (phone)
    return (
      <Sheet
        title={pill}
        closeLabel={t("Done")}
        onClose={onClose}
        action={
          onEdit && (
            <button type="button" className="phone-link" onClick={onEdit}>
              {t("Edit")}
            </button>
          )
        }
      >
        <div className="thesis-sheet -mx-4">
          <div className="border-b px-5 pb-4">{name}</div>
          {children}
        </div>
      </Sheet>
    );
  return (
    <aside
      aria-label={title}
      className="deadline-panel flex min-h-0 flex-col overflow-y-auto border-l bg-card text-[13px]"
    >
      <div className="border-b px-5 pt-4 pb-4">
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-tint-soft px-2 py-0.5 text-2xs font-medium text-tint-foreground">
            {pill}
          </span>
          <span className="flex-1" />
          {onEdit && (
            <IconButton label={t("Edit")} onClick={onEdit}>
              <Pencil className="size-3.5" aria-hidden />
            </IconButton>
          )}
          <IconButton label={t("Close")} onClick={onClose}>
            <X className="size-4" aria-hidden />
          </IconButton>
        </div>
        {name}
      </div>
      {children}
    </aside>
  );
}

const WIDE_BUTTON = "inline-flex w-full items-center justify-center gap-1.5";

interface DateRow {
  name: string;
  why: string;
  day: Day | null;
  over: boolean;
}

/** The days of a round, one under the other: over, next, and later. */
function Dates({ rows, today }: { rows: DateRow[]; today: Day }) {
  const next = rows.findIndex((row) => !row.over);
  return (
    <ol className="relative mt-2.5 flex flex-col gap-3.5 before:absolute before:top-2 before:bottom-6 before:left-[5px] before:w-px before:bg-border">
      {rows.map(({ name, why, day, over }, n) => (
        <li key={name} className="relative flex items-start gap-3">
          <span
            className={cn(
              "relative mt-1 grid size-[11px] flex-none place-items-center rounded-full border-2 bg-card",
              over
                ? "border-success bg-success"
                : n === next
                  ? "border-[var(--primary-fill)]"
                  : "border-border",
            )}
          />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">
              {name}
              {over && <span className="sr-only">, {t("Done")}</span>}
            </span>
            {why && <span className="block text-xs text-muted-foreground">{why}</span>}
          </span>
          {day && (
            <span
              className={cn(
                "flex-none tabular-nums",
                !over && day < today && "font-medium text-destructive",
              )}
            >
              {shortDay(day)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The rows of a round: the draft, its feedback and revising it. */
function roundRows(round: Round, thesis: Thesis, done: Day | null): DateRow[] {
  const person = personOf(thesis) || t("your supervisor");
  const feedback = round.back ?? round.feedback;
  const own = feedback !== null || round.sent !== null;
  return [
    {
      name: round.sent ? t("Sent") : t("Draft"),
      why: round.sent
        ? t("to {name}", { name: person })
        : own
          ? t("goes to {name}", { name: person })
          : t("goes in with the full draft"),
      day: round.sent ?? round.draft,
      over: round.sent !== null || done !== null,
    },
    ...(own
      ? [
          {
            name: t("Feedback back"),
            why: round.back
              ? ""
              : t("{time} to read", { time: daysLabel(thesis.reads) }),
            day: feedback,
            over: round.back !== null || done !== null,
          },
          {
            name: t("Revised"),
            why: done
              ? ""
              : t("{time} to revise", { time: daysLabel(thesis.revise ?? REVISE) }),
            day: done ?? round.revised,
            over: done !== null,
          },
        ]
      : done
        ? [{ name: t("Done"), why: "", day: done, over: true }]
        : []),
  ];
}

/** A chapter: its words, its days, sending it to the supervisor, and its steps. */
function ChapterPanel({
  course,
  phone,
  chapter,
  thisWeek,
  today,
  onChange,
  onOpen,
  onClose,
}: PanelProps & { chapter: Chapter; thisWeek: number | null }) {
  const { thesis } = course;
  const [asking, setAsking] = useState<"edit" | "send" | "link" | null>(null);
  const state = stateOf(chapter);
  const change = (next: (chapter: Chapter) => Chapter) =>
    onChange((now) => withChapter(now, chapter.id, next));
  const markDone = {
    label: t("Mark as done"),
    icon: Check,
    run: () => change((now) => ({ ...now, done: today })),
  };
  const send = {
    label: t("Send for feedback…"),
    icon: Send,
    run: () => setAsking("send"),
  };
  const back = {
    label: t("Feedback is back"),
    icon: Inbox,
    run: () => change((now) => receiveRound(now, thesis, today)),
  };
  // The next thing to do with it first, then what else is possible.
  const actions =
    state === "done"
      ? [
          {
            label: t("Mark as not done"),
            icon: RotateCcw,
            run: () => change((now) => ({ ...now, done: null })),
          },
        ]
      : state === "with-supervisor"
        ? [
            back,
            {
              label: t("Not sent yet"),
              icon: RotateCcw,
              run: () => change((now) => ({ ...now, sent: null })),
            },
          ]
        : state === "revising"
          ? [
              markDone,
              {
                label: t("Feedback isn't back yet"),
                icon: RotateCcw,
                run: () => change((now) => ({ ...now, back: null })),
              },
            ]
          : chapter.feedback
            ? [send, markDone]
            : [markDone, ...(thesis.reads > 0 ? [send] : [])];

  return (
    <Panel
      course={course}
      phone={phone}
      pill={stateLabel(state)}
      title={chapter.title}
      onEdit={() => setAsking("edit")}
      onClose={onClose}
      head={
        <ChapterWords
          course={course}
          chapter={chapter}
          thisWeek={thisWeek}
          today={today}
          onChange={onChange}
          onLink={() => setAsking("link")}
        />
      }
    >
      <section className="px-5 py-4">
        <h3 className="font-semibold">{t("Dates")}</h3>
        <Dates rows={roundRows(chapter, thesis, chapter.done)} today={today} />
        <div className="mt-4 flex flex-col gap-1.5">
          {actions.map(({ label, icon: Icon, run }, n) => (
            <button
              key={label}
              type="button"
              className={cn(
                n === 0 && state !== "done" ? PRIMARY_BUTTON : BUTTON,
                WIDE_BUTTON,
              )}
              onClick={run}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="border-t px-5 pt-4 pb-5">
        <h3 className="font-semibold">{t("Steps")}</h3>
        {chapter.steps.length === 0 && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t(
              "What it takes besides writing. Each step goes into your week, on its day.",
            )}
          </p>
        )}
        <Steps
          steps={chapter.steps}
          today={today}
          onChange={(steps) => change((now) => ({ ...now, steps: steps(now.steps) }))}
          placeholder={t("Participants")}
        />
        {chapter.notes && (
          <p className="mt-3 whitespace-pre-line text-muted-foreground">
            {chapter.notes}
          </p>
        )}
      </section>
      {asking === "edit" && (
        <ChapterDialog
          thesis={thesis}
          chapter={chapter}
          onClose={() => setAsking(null)}
          onSave={(next, replan) => {
            const renamed = withChapter(course, chapter.id, (now) => ({
              ...now,
              ...next,
            })).thesis.chapters;
            // Another part of the thesis is another place in the order.
            const ordered = PHASES.flatMap((phase) =>
              renamed.filter((one) => one.phase === phase),
            );
            onChange((now) => {
              const changed = withChapter(now, chapter.id, (one) => ({
                ...one,
                ...next,
              }));
              const course = {
                ...changed,
                thesis: {
                  ...changed.thesis,
                  chapters: PHASES.flatMap((phase) =>
                    changed.thesis.chapters.filter((one) => one.phase === phase),
                  ),
                },
              };
              return replan ? planAgain(course, today).course : course;
            });
            const id = idAfter(ordered, withChapterIds(ordered), chapter.id);
            if (id) onOpen({ kind: "chapter", id });
            setAsking(null);
          }}
        />
      )}
      {asking === "send" && (
        <SendDialog
          title={chapter.title}
          thesis={thesis}
          round={chapter}
          document={chapter.document}
          today={today}
          onClose={() => setAsking(null)}
          onSend={(day) => {
            change((now) => sendRound(now, thesis, day));
            setAsking(null);
          }}
        />
      )}
      {asking === "link" && (
        <LinkChapterDialog
          course={course}
          onClose={() => setAsking(null)}
          onPick={(document) => {
            change((now) => ({ ...now, document }));
            setAsking(null);
          }}
        />
      )}
    </Panel>
  );
}

/** How far a chapter is, and the page it is written in. */
function ChapterWords({
  course,
  chapter,
  thisWeek,
  today,
  onChange,
  onLink,
}: {
  course: ThesisCourse;
  chapter: Chapter;
  thisWeek: number | null;
  today: Day;
  onChange: ChangeThesis;
  onLink: () => void;
}) {
  const source = useDocumentSource();
  const { document } = chapter;
  const state = useProjectState(document?.project);
  const now = document && writtenIn(document, state);
  const gone =
    state?.state === "missing" ||
    (state?.state === "found" && state.files !== undefined && !now);
  return (
    <>
      <p className="mt-3.5 flex items-center gap-1.5">
        {document ? (
          <span className="font-medium tabular-nums">
            {formatNumber(now?.words ?? chapter.written)}
          </span>
        ) : (
          <NumberField
            value={chapter.written}
            label={t("Words written")}
            onChange={(written) =>
              onChange((now) =>
                withChapter(now, chapter.id, (one) => ({ ...one, written })),
              )
            }
            className={cn(INPUT, "!w-[4.5rem] flex-none")}
          />
        )}
        <span className="flex-1 text-muted-foreground">
          {tn(chapter.words, "of {count} word", "of {count} words", {
            count: formatNumber(chapter.words),
          })}
        </span>
        {thisWeek !== null && (
          <span className="text-xs text-muted-foreground">
            {t("about {count} this week", { count: formatNumber(thisWeek) })}
          </span>
        )}
      </p>
      <Bar
        done={now?.words ?? chapter.written}
        total={chapter.words}
        className="mt-1.5 w-full"
      />
      {document ? (
        <div className="mt-3.5 flex items-center gap-3 rounded-lg border px-3 py-2.5">
          <AppMark app={document.app} className="size-7 flex-none" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {now?.path || document.path || chapter.title}
            </p>
            <p className="text-xs text-muted-foreground">
              {gone
                ? t("Gone from your account, or no longer shared with you")
                : [
                    state?.state === "found" ? state.name : APP_NAMES[document.app],
                    ...(state?.state === "found"
                      ? [editedLabel(state.edited, today)]
                      : []),
                  ].join(" · ")}
            </p>
          </div>
          {source && !gone && (
            <IconButton
              label={t("Open in {app}", { app: APP_NAMES[document.app] })}
              onClick={() =>
                document.app === "cursive" && document.file
                  ? source.openPage(document.project, now?.path ?? document.path)
                  : source.open(document)
              }
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </IconButton>
          )}
          <IconButton
            label={t("Unlink document")}
            onClick={() =>
              onChange((now) =>
                withChapter(now, chapter.id, (one) => ({ ...one, document: null })),
              )
            }
          >
            <Unlink className="size-3.5" aria-hidden />
          </IconButton>
        </div>
      ) : (
        source &&
        !chapter.sent &&
        !chapter.done && (
          <StartChapters
            course={course}
            chapter={chapter}
            source={source}
            binder={courseBinder(course)}
            onChange={onChange}
            onLink={onLink}
          />
        )
      )}
    </>
  );
}

/** Every chapter together: when it goes to the supervisor, and what comes after. */
function FullDraftPanel({
  course,
  phone,
  today,
  onChange,
  onClose,
  onDeadline,
}: PanelProps & { onDeadline: (deadline: Deadline) => void }) {
  const { thesis } = course;
  const { full } = thesis;
  const [sending, setSending] = useState(false);
  const source = useDocumentSource();
  const { written, words } = wordsOf(thesis);
  const handIn = handInOf(course);
  const documents = new Set(thesis.chapters.map((one) => one.document?.project ?? ""));
  const document = documents.size === 1 ? (thesis.chapters[0]?.document ?? null) : null;
  const over = isHandedIn(course);
  const change = (next: (full: Thesis["full"]) => Thesis["full"]) =>
    onChange((now) => withFull(now, next));
  return (
    <Panel
      course={course}
      phone={phone}
      pill={
        over
          ? t("Handed in")
          : full.back
            ? stateLabel("revising")
            : full.sent
              ? stateLabel("with-supervisor")
              : t("Every chapter together")
      }
      title={t("Full draft")}
      onClose={onClose}
      head={
        <>
          <p className="mt-3.5 font-medium tabular-nums">
            {wordsLabel(written, words)}
          </p>
          <Bar done={written} total={words} className="mt-1.5 w-full" />
          {document && source && (
            <button
              type="button"
              className={cn(BUTTON, WIDE_BUTTON, "mt-3.5")}
              onClick={() => source.open(document)}
            >
              <AppMark app={document.app} className="size-4" />
              {t("Open in {app}", { app: APP_NAMES[document.app] })}
            </button>
          )}
        </>
      }
    >
      <section className="px-5 py-4">
        <h3 className="font-semibold">{t("Dates")}</h3>
        <Dates
          today={today}
          rows={[
            ...roundRows(full, thesis, null).map((row) =>
              row.why === t("goes in with the full draft") ? { ...row, why: "" } : row,
            ),
            ...(handIn ? [{ name: t("Hand in"), why: "", day: handIn.due, over }] : []),
          ]}
        />
        <div className="mt-4 flex flex-col gap-1.5">
          {!over && !full.sent && thesis.reads > 0 && (
            <button
              type="button"
              className={cn(PRIMARY_BUTTON, WIDE_BUTTON)}
              onClick={() => setSending(true)}
            >
              <Send className="size-3.5" aria-hidden />
              {t("Send for feedback…")}
            </button>
          )}
          {!over && full.sent && !full.back && (
            <>
              <button
                type="button"
                className={cn(PRIMARY_BUTTON, WIDE_BUTTON)}
                onClick={() => change((now) => receiveRound(now, thesis, today))}
              >
                <Inbox className="size-3.5" aria-hidden />
                {t("Feedback is back")}
              </button>
              <button
                type="button"
                className={cn(BUTTON, WIDE_BUTTON)}
                onClick={() => change((now) => ({ ...now, sent: null }))}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                {t("Not sent yet")}
              </button>
            </>
          )}
          {!over && full.back && (
            <button
              type="button"
              className={cn(BUTTON, WIDE_BUTTON)}
              onClick={() => change((now) => ({ ...now, back: null }))}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              {t("Feedback isn't back yet")}
            </button>
          )}
          {handIn && (
            <button
              type="button"
              className={cn(BUTTON, WIDE_BUTTON)}
              onClick={() => onDeadline(handIn)}
            >
              {t("Open the hand-in deadline")}
            </button>
          )}
        </div>
      </section>
      {sending && (
        <SendDialog
          title={t("Full draft")}
          thesis={thesis}
          round={full}
          document={document}
          today={today}
          onClose={() => setSending(false)}
          onSend={(day) => {
            change((now) => sendRound(now, thesis, day));
            setSending(false);
          }}
        />
      )}
    </Panel>
  );
}

/** Says when something went to the supervisor, and shows when it should be back. */
function SendDialog({
  title,
  thesis,
  round,
  document,
  today,
  onSend,
  onClose,
}: {
  title: string;
  thesis: Thesis;
  round: Round;
  document: ChapterDocument | null;
  today: Day;
  onSend: (day: Day) => void;
  onClose: () => void;
}) {
  const [day, setDay] = useState(today);
  const source = useDocumentSource();
  const sent = isDay(day) ? sendRound(round, thesis, day) : null;
  const person = personOf(thesis) || t("Your supervisor");
  const away =
    sent?.feedback &&
    thesis.away.find((one) => one.starts <= sent.feedback! && one.ends >= day);
  return (
    <Dialog title={t("Send {title} for feedback", { title })} onClose={onClose}>
      <form
        className="mt-3 w-[400px] max-w-full text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (sent) onSend(day);
        }}
      >
        {document && source && (
          <div className="mb-3 flex items-center gap-3 rounded-lg border px-3 py-2.5">
            <AppMark app={document.app} className="size-7 flex-none" />
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              {document.app === "polemic"
                ? t("Make a review link in Polemic and send it to your supervisor.")
                : t(
                    "Share it in Cursive, or export it and send it to your supervisor.",
                  )}
            </p>
            <button
              type="button"
              className={cn(BUTTON, "flex-none")}
              onClick={() =>
                document.app === "cursive" && document.file
                  ? source.openPage(document.project, document.path)
                  : source.open(document)
              }
            >
              {t("Open")}
            </button>
          </div>
        )}
        <Field label={t("Sent on")}>
          <DateField value={day} max={today} onChange={setDay} className={INPUT} />
        </Field>
        {sent?.feedback && sent.revised && (
          <p className="mt-3 text-muted-foreground">
            {t(
              "{name} reads in {time}. Feedback should be back by {back}, and you revise by {revised}.",
              {
                name: person,
                time: daysLabel(thesis.reads),
                back: shortDay(sent.feedback),
                revised: shortDay(sent.revised),
              },
            )}
            {away &&
              ` ${t("That counts {starts} to {ends}, when your supervisor is away.", {
                starts: monthDay(away.starts),
                ends: monthDay(away.ends),
              })}`}
          </p>
        )}
        <DialogButtons label={t("Mark as sent")} onCancel={onClose} />
      </form>
    </Dialog>
  );
}

/** A chapter's name, length, part and the day it should be drafted. */
function ChapterDialog({
  thesis,
  chapter,
  onSave,
  onClose,
}: {
  thesis: Thesis;
  chapter: Chapter;
  /** `replan` when what changed moves the days. */
  onSave: (
    next: Pick<Chapter, "title" | "words" | "phase" | "draft" | "fixed">,
    replan: boolean,
  ) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(chapter.title);
  const [words, setWords] = useState(chapter.words);
  const [phase, setPhase] = useState(chapter.phase);
  const [draft, setDraft] = useState(chapter.fixed ? (chapter.draft ?? "") : "");
  const [problem, setProblem] = useState<string | null>(null);
  const open = !chapter.sent && !chapter.done;
  return (
    <Dialog title={t("Edit chapter")} onClose={onClose}>
      <form
        className="mt-3 grid w-[420px] max-w-full grid-cols-2 gap-3 text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setProblem(t("Give the chapter a name."));
          const fixed = isDay(draft);
          onSave(
            {
              title: title.trim().replace(/\s+/g, " "),
              words,
              phase,
              draft: fixed ? draft : chapter.draft,
              fixed,
            },
            open &&
              (words !== chapter.words ||
                phase !== chapter.phase ||
                fixed !== chapter.fixed ||
                (fixed && draft !== chapter.draft)),
          );
        }}
      >
        <Field label={t("Name")} className="col-span-2">
          <input
            autoFocus
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            className={INPUT}
          />
        </Field>
        <Field label={t("Words")}>
          <NumberField
            value={words}
            label={t("Words")}
            onChange={setWords}
            className={INPUT}
          />
        </Field>
        <Field label={t("Written in")}>
          <Select
            value={phase}
            onChange={setPhase}
            aria-label={t("Written in")}
            className={cn(INPUT, "justify-between")}
            options={PHASES.map((value) => ({
              value,
              label: phaseLabel(thesis.kind, value),
            }))}
          />
        </Field>
        {open && (
          <Field label={t("Draft by")} className="col-span-2">
            <DateField
              value={draft}
              clearable
              min={thesis.starts}
              onChange={setDraft}
              placeholder={
                chapter.draft
                  ? t("Waypoint chooses, now {day}", { day: monthDay(chapter.draft) })
                  : t("Waypoint chooses")
              }
              className={INPUT}
            />
          </Field>
        )}
        <div className="col-span-2 -mt-1">
          <DialogButtons label={t("Save")} onCancel={onClose} problem={problem} />
        </div>
      </form>
    </Dialog>
  );
}

/** A meeting: when it is, what to talk about, and what was agreed. */
function MeetingPanel({
  course,
  phone,
  meeting,
  today,
  onChange,
  onOpen,
  onClose,
  onLinkNotes,
}: PanelProps & {
  meeting: Meeting;
  onLinkNotes: (project: string, page: NotesPageRef) => void;
}) {
  const { thesis } = course;
  const at = thesis.meetings.indexOf(meeting);
  const last = thesis.meetings[at - 1];
  const weeks = rhythmOf(thesis, meeting.id);
  const title = meetingTitle(thesis, meeting);
  const [editing, setEditing] = useState(false);
  const [point, setPoint] = useState("");
  const notes = useTakeNotes(course, {
    title: `${title}, ${monthDay(meeting.day)}`,
    day: meeting.day,
    page: meeting.page,
    headings: meeting.discuss.map((one) => one.text.slice(0, 200)).slice(0, 30),
    link: onLinkNotes,
  });
  const change = (id: string, next: (meeting: Meeting) => Meeting) =>
    onChange((now) => withMeeting(now, id, next));
  return (
    <Panel
      course={course}
      phone={phone}
      pill={t("Meeting {number}", { number: at + 1 })}
      title={title}
      onEdit={() => setEditing(true)}
      onClose={onClose}
      head={
        <>
          <p className="mt-3 flex items-center gap-1.5">
            <Clock className="size-3.5 flex-none text-muted-foreground" aria-hidden />
            {meeting.time
              ? t("{day} at {time}", { day: shortDay(meeting.day), time: meeting.time })
              : shortDay(meeting.day)}
          </p>
          {meeting.where && (
            <p className="mt-1 flex items-center gap-1.5">
              <MapPin
                className="size-3.5 flex-none text-muted-foreground"
                aria-hidden
              />
              {meeting.where}
            </p>
          )}
          {weeks !== null && (
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <RotateCcw className="size-3.5 flex-none" aria-hidden />
              {rhythmLabel(weeks)}
            </p>
          )}
          {meeting.notes && (
            <p className="mt-3 whitespace-pre-line text-muted-foreground">
              {meeting.notes}
            </p>
          )}
          {notes.source && (
            <button
              type="button"
              className={cn(BUTTON, "mt-3.5 inline-flex items-center gap-1.5")}
              disabled={notes.busy}
              onClick={notes.take}
            >
              <NotebookPen className="size-3.5" aria-hidden />
              {notes.busy
                ? t("Opening Cursive…")
                : notes.linked
                  ? t("Open notes")
                  : t("Take notes")}
            </button>
          )}
          {notes.problem && (
            <p className="mt-2 text-xs text-destructive" role="alert">
              {notes.problem}
            </p>
          )}
        </>
      }
    >
      <section className="border-b px-5 py-4">
        <h3 className="font-semibold">{t("To discuss")}</h3>
        <StepList
          steps={meeting.discuss}
          today={today}
          onChange={(steps) =>
            change(meeting.id, (now) => ({ ...now, discuss: steps(now.discuss) }))
          }
        />
        <form
          className="mt-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = point.trim();
            if (!text) return;
            change(meeting.id, (now) => ({
              ...now,
              discuss: [...now.discuss, { text, by: null, done: false }],
            }));
            setPoint("");
          }}
        >
          <input
            value={point}
            maxLength={300}
            onChange={(event) => setPoint(event.target.value)}
            placeholder={t("Is my question narrow enough?")}
            aria-label={t("Something to discuss")}
            className={INPUT}
          />
        </form>
      </section>
      <section className="px-5 py-4">
        <h3 className="font-semibold">{t("Agreed")}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t("What you agree here goes into your week, on its day.")}
        </p>
        <Steps
          steps={meeting.agreed}
          today={today}
          onChange={(steps) =>
            change(meeting.id, (now) => ({ ...now, agreed: steps(now.agreed) }))
          }
          placeholder={t("Book the lab")}
        />
      </section>
      {last && last.agreed.length > 0 && (
        <section className="border-t px-5 py-4">
          <h3 className="font-semibold">
            {t("Agreed on {day}", { day: monthDay(last.day) })}
          </h3>
          <StepList
            steps={last.agreed}
            today={today}
            onChange={(steps) =>
              change(last.id, (now) => ({ ...now, agreed: steps(now.agreed) }))
            }
          />
        </section>
      )}
      {editing && (
        <MeetingDialog
          course={course}
          meeting={meeting}
          today={today}
          onClose={() => setEditing(false)}
          onSave={(draft, { later }) => {
            const moved = moveMeeting(course, meeting.id, draft, later).thesis.meetings;
            onChange((now) => moveMeeting(now, meeting.id, draft, later));
            const id = idAfter(moved, withMeetingIds(moved), meeting.id);
            if (id) onOpen({ kind: "meeting", id });
            setEditing(false);
          }}
          onDelete={(later) => {
            onChange((now) => withoutMeeting(now, meeting.id, later));
            onClose();
          }}
        />
      )}
    </Panel>
  );
}

/** Adds a meeting, or a row of them until the hand-in, or changes one. */
export function MeetingDialog({
  course,
  meeting,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  course: ThesisCourse;
  meeting?: Meeting;
  today: Day;
  /** `weeks` between the meetings of a new row; `later` when the ones after it change too. */
  onSave: (draft: MeetingDraft, how: { weeks: number | null; later: boolean }) => void;
  onDelete?: (later: boolean) => void;
  onClose: () => void;
}) {
  const { thesis } = course;
  // A new one starts as the last one was.
  const like = meeting ?? thesis.meetings[thesis.meetings.length - 1];
  const [day, setDay] = useState(meeting?.day ?? "");
  const [time, setTime] = useState(like?.time ?? "");
  const [who, setWho] = useState(like?.with ?? "");
  const [where, setWhere] = useState(like?.where ?? "");
  const [weeks, setWeeks] = useState(thesis.meetings.length === 0 ? "2" : "");
  const [later, setLater] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A row of meetings leaves out the days the supervisor is away.
  const skipped =
    !meeting && weeks && isDay(day) ? meetingDays(course, day, Number(weeks)).away : [];
  const after = meeting
    ? thesis.meetings.filter((one) => one.day > meeting.day).length
    : 0;
  if (deleting)
    return (
      <ConfirmDialog
        title={
          later
            ? tn(after + 1, "Delete {count} meeting?", "Delete {count} meetings?")
            : t("Delete this meeting?")
        }
        body={t("What to discuss and what was agreed are deleted too.")}
        confirmLabel={t("Delete")}
        onCancel={() => setDeleting(false)}
        onConfirm={() => onDelete?.(later)}
      />
    );
  return (
    <Dialog title={meeting ? t("Edit meeting") : t("New meeting")} onClose={onClose}>
      <form
        className="mt-3 grid w-[420px] max-w-full grid-cols-2 gap-3 text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isDay(day)) return setProblem(t("Fill in the day of the meeting."));
          onSave(
            { day, time: time || null, with: who.trim(), where: where.trim() },
            { weeks: Number(weeks) || null, later },
          );
        }}
      >
        <Field label={t("Day")}>
          <DateField
            value={day}
            min={meeting ? undefined : thesis.starts < today ? thesis.starts : today}
            onChange={setDay}
            className={INPUT}
          />
        </Field>
        <Field label={t("Time, if any")}>
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={INPUT}
          />
        </Field>
        <Field label={t("With")}>
          <input
            value={who}
            maxLength={80}
            onChange={(event) => setWho(event.target.value)}
            placeholder={thesis.supervisor || t("Your supervisor")}
            className={INPUT}
          />
        </Field>
        <Field label={t("Where")}>
          <input
            value={where}
            maxLength={120}
            onChange={(event) => setWhere(event.target.value)}
            placeholder={t("Room C3.08")}
            className={INPUT}
          />
        </Field>
        {!meeting && (
          <Field label={t("Repeat until the hand-in")} className="col-span-2">
            <Select
              value={weeks}
              onChange={setWeeks}
              aria-label={t("Repeat until the hand-in")}
              className={cn(INPUT, "justify-between")}
              options={[
                { value: "", label: t("Don't repeat") },
                ...[1, 2, 3, 4].map((value) => ({
                  value: String(value),
                  label: rhythmLabel(value),
                })),
              ]}
            />
            {skipped.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {thesis.supervisor
                  ? t("Not on {days}, when {supervisor} is away.", {
                      days: formatList(skipped.map(monthDay)),
                      supervisor: thesis.supervisor,
                    })
                  : t("Not on {days}, when your supervisor is away.", {
                      days: formatList(skipped.map(monthDay)),
                    })}
              </p>
            )}
          </Field>
        )}
        {after > 0 && (
          <label className="col-span-2 flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={later}
              onChange={(event) => setLater(event.target.checked)}
              className="size-4 flex-none accent-[var(--primary-fill)]"
            />
            {tn(
              after,
              "Also the {count} meeting after it",
              "Also the {count} meetings after it",
            )}
          </label>
        )}
        <div className="col-span-2 -mt-1">
          <DialogButtons
            label={meeting ? t("Save") : weeks ? t("Add meetings") : t("Add meeting")}
            onCancel={onClose}
            problem={problem}
          >
            {onDelete && (
              <button
                type="button"
                className="-ml-2 h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                onClick={() => setDeleting(true)}
              >
                {t("Delete…")}
              </button>
            )}
          </DialogButtons>
        </div>
      </form>
    </Dialog>
  );
}
