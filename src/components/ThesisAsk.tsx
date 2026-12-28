import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck, Clock, Flag, Palmtree, UserRound } from "lucide-react";
import { useAccountPlan, useUpgrade } from "@scholarkit/account-menu";
import type { SendTurn } from "@scholarkit/assistant";
import { BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, formatNumber, t, tn } from "@scholarkit/i18n";
import { courseColor, duration, monthDay, withDays, wordsLabel } from "@/lib/labels";
import { planNeedsPlan } from "@/lib/plan";
import {
  daysLabel,
  givenUpText,
  handInOf,
  personOf,
  type Moved,
  type Thesis,
  type ThesisCourse,
} from "@/lib/thesis";
import {
  askThesis,
  needsSteps,
  type SuggestedSteps,
  type ThesisAnswer,
} from "@/lib/thesis-ask";
import { thesisOffer } from "@/lib/upgrade-offers";
import type { AskedBefore } from "@/lib/week-ask";
import { writeCourse, type Day, type Step } from "@/lib/year";
import {
  AskFailed,
  AskSheet,
  CARD,
  CARD_BUTTON,
  ChangeRow,
  Dot,
  ON_PRIMARY,
  ROW,
  Suggestion,
  Working,
} from "./AskSheet";

type Shown = { question: string } & (
  | ({ kind: "answer"; working: boolean } & ThesisAnswer)
  | { kind: "failed"; error: unknown; retry: () => void }
);

/**
 * The assistant over the foot of the thesis, for Plus and Pro: it takes a change to the plan
 * in words and suggests steps for a chapter. The rules set the days either way; what moved
 * shows in the answer, with Undo.
 */
export function ThesisAsk({
  course,
  today,
  send,
  onChange,
}: {
  course: ThesisCourse;
  today: Day;
  send: SendTurn;
  onChange: (change: (course: ThesisCourse) => ThesisCourse) => void;
}) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const before = useRef<AskedBefore[]>([]);
  const running = useRef<AbortController | null>(null);
  // The answer can take a while: it changes the thesis as it is by then.
  const latest = useRef(course);
  useEffect(() => {
    latest.current = course;
  });
  useEffect(() => () => running.current?.abort(), []);

  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();

  const ask = async (question: string) => {
    // On Free the upgrade dialog opens, and nothing is sent.
    if (accountPlan === "free" && upgrade) return upgrade(thesisOffer());
    running.current?.abort();
    const stop = new AbortController();
    running.current = stop;
    let now: Extract<Shown, { kind: "answer" }> = {
      kind: "answer",
      question,
      working: true,
      text: "",
      change: null,
      steps: null,
    };
    const show = (next: Partial<typeof now>) => {
      now = { ...now, ...next };
      setShown(now);
    };
    setText("");
    show({});
    try {
      const answer = await askThesis(send, {
        course,
        latest: () => latest.current,
        today,
        language: currentLanguage(),
        question,
        before: before.current,
        apply: (after) => onChange(() => after),
        onText: (text) => show({ text }),
        onChange: (change) => show({ change }),
        signal: stop.signal,
      });
      if (stop.signal.aborted) return;
      show({ ...answer, working: false });
      if (answer.text)
        before.current = [...before.current, { question, answer: answer.text }];
    } catch (error) {
      if (stop.signal.aborted) return;
      setShown({ kind: "failed", question, error, retry: () => void ask(question) });
      if (planNeedsPlan(error)) upgrade?.(thesisOffer());
    }
  };

  const stop = () => {
    running.current?.abort();
    // A change that was already made stays, with its Undo.
    setShown((now) =>
      now?.kind === "answer" && now.change ? { ...now, working: false } : null,
    );
  };
  const close = () => {
    running.current?.abort();
    setShown(null);
  };
  const answer = shown?.kind === "answer" ? shown : null;
  const change = answer?.change;
  const next = needsSteps(course, today);

  return (
    <AskSheet
      question={shown?.question ?? null}
      onClose={close}
      value={text}
      onChange={setText}
      onSend={() => void ask(text.trim())}
      onStop={stop}
      working={answer?.working ?? false}
      placeholder={t("Ask for a change to your plan")}
      idle={
        next && (
          <div className="flex justify-center">
            <Suggestion
              text={t("Suggest steps for {chapter}", { chapter: next.title })}
              onClick={(question) => void ask(question)}
            />
          </div>
        )
      }
    >
      {answer &&
        (answer.text ? (
          <p className="whitespace-pre-wrap">{withDays(answer.text)}</p>
        ) : (
          answer.working && (
            <Working>{change ? t("Looking at the plan…") : t("Thinking…")}</Working>
          )
        ))}
      {change && (
        <ChangeCard
          change={change}
          color={courseColor(course.color)}
          onUndo={
            // Gone once something else changed, which it would take back too.
            writeCourse(course) === writeCourse(change.after)
              ? () => {
                  onChange(() => change.before);
                  close();
                }
              : undefined
          }
        />
      )}
      {answer?.steps && (
        <StepsCard
          suggested={answer.steps}
          course={course}
          onCancel={close}
          onAdd={(steps) => {
            const { chapter: id } = answer.steps!;
            onChange((now) => ({
              ...now,
              thesis: {
                ...now.thesis,
                chapters: now.thesis.chapters.map((one) =>
                  one.id === id ? { ...one, steps: [...one.steps, ...steps] } : one,
                ),
              },
            }));
            close();
          }}
        />
      )}
      {shown?.kind === "failed" && (
        <AskFailed error={shown.error} offer={thesisOffer} onRetry={shown.retry} />
      )}
    </AskSheet>
  );
}

const dayOr = (day: Day | null) => (day ? monthDay(day) : t("No day"));

/** "Draft of Methods", "Feedback on Methods", "Methods revised". */
function movedLabel({ thesis }: ThesisCourse, { chapter, what }: Moved): string {
  if (chapter === null)
    return what === "draft"
      ? t("Full draft")
      : what === "feedback"
        ? t("Feedback on the full draft")
        : t("Full draft revised");
  const name = thesis.chapters.find((one) => one.id === chapter)?.title ?? "";
  return what === "draft"
    ? t("Draft of {chapter}", { chapter: name })
    : what === "feedback"
      ? t("Feedback on {chapter}", { chapter: name })
      : t("{chapter} revised", { chapter: name });
}

const sameSpan = (a: Thesis["away"][number], b: Thesis["away"][number]) =>
  a.starts === b.starts && a.ends === b.ends;

/** What an answer changed in the plan and the days that moved for it, with Undo. */
function ChangeCard({
  change: { before, after, moved, chapters, gaveUp },
  color,
  onUndo,
}: {
  change: NonNullable<ThesisAnswer["change"]>;
  color: string;
  /** None once the thesis was changed after it. */
  onUndo?: () => void;
}) {
  const icon = "size-3.5 flex-none text-muted-foreground";
  const [was, now] = [before.thesis, after.thesis];
  const [dueWas, due] = [handInOf(before)?.due, handInOf(after)?.due];
  const supervisor = personOf(now) || t("Your supervisor");
  const rows: Array<{ mark: ReactNode; label: string; from?: string; to?: string }> =
    [];
  if (dueWas && due && dueWas !== due)
    rows.push({
      mark: <Flag className={icon} aria-hidden />,
      label: t("Hand in"),
      from: monthDay(dueWas),
      to: monthDay(due),
    });
  if (was.supervisor !== now.supervisor)
    rows.push({
      mark: <UserRound className={icon} aria-hidden />,
      label: t("Supervisor"),
      from: was.supervisor || t("No name"),
      to: now.supervisor,
    });
  const away = (span: Thesis["away"][number], label: string) =>
    rows.push({
      mark: <Palmtree className={icon} aria-hidden />,
      label: `${label} · ${t("{from} to {to}", {
        from: monthDay(span.starts),
        to: monthDay(span.ends),
      })}`,
    });
  for (const span of now.away)
    if (!was.away.some((one) => sameSpan(one, span)))
      away(span, t("{name} is away", { name: supervisor }));
  for (const span of was.away)
    if (!now.away.some((one) => sameSpan(one, span)))
      away(span, t("{name} is no longer away", { name: supervisor }));
  const time = (label: string, from: string, to: string) => {
    if (from !== to)
      rows.push({ mark: <Clock className={icon} aria-hidden />, label, from, to });
  };
  const days = (count: number | null) => daysLabel(count ?? 7);
  time(t("Time to read"), daysLabel(was.reads), daysLabel(now.reads));
  time(t("Time to revise"), days(was.revise), days(now.revise));
  time(t("Time to spare"), days(was.spare), days(now.spare));
  time(
    t("Words an hour"),
    was.wordsAnHour === null ? t("Our guess") : formatNumber(was.wordsAnHour),
    now.wordsAnHour === null ? t("Our guess") : formatNumber(now.wordsAnHour),
  );
  const dot = <Dot color={color} />;
  for (const { before: old, after: chapter } of chapters) {
    if (!old && chapter)
      rows.push({
        mark: dot,
        label: `${t("{chapter} added", { chapter: chapter.title })} · ${wordsLabel(chapter.words, null)}`,
      });
    else if (old && !chapter)
      rows.push({ mark: dot, label: t("{chapter} removed", { chapter: old.title }) });
    else if (old && chapter) {
      if (old.title !== chapter.title)
        rows.push({ mark: dot, label: t("Name"), from: old.title, to: chapter.title });
      if (old.words !== chapter.words)
        rows.push({
          mark: dot,
          label: t("Length of {chapter}", { chapter: chapter.title }),
          from: formatNumber(old.words),
          to: wordsLabel(chapter.words, null),
        });
      if (old.written !== chapter.written)
        rows.push({
          mark: dot,
          label: t("Written of {chapter}", { chapter: chapter.title }),
          from: formatNumber(old.written),
          to: wordsLabel(chapter.written, null),
        });
    }
  }
  return (
    <div className={CARD}>
      <p className={cn(ROW, "border-b")}>
        <CircleCheck className="size-3.5 flex-none text-success" aria-hidden />
        <span className="flex-1 font-medium">
          {moved.length > 0
            ? tn(moved.length, "{count} date moved", "{count} dates moved")
            : t("No date had to move")}
        </span>
        {onUndo && (
          <button type="button" className={CARD_BUTTON} onClick={onUndo}>
            {t("Undo")}
          </button>
        )}
      </p>
      <ul className="divide-y">
        {rows.map((row, n) => (
          <ChangeRow key={n} {...row} />
        ))}
        {moved.map((one) => (
          <ChangeRow
            key={`${one.chapter}\n${one.what}`}
            mark={dot}
            label={movedLabel(after, one)}
            from={dayOr(one.from)}
            to={dayOr(one.to)}
          />
        ))}
      </ul>
      {gaveUp.length > 0 && (
        <p className="border-t px-3 py-2 text-[13px] text-muted-foreground">
          {givenUpText(gaveUp)}
        </p>
      )}
    </div>
  );
}

/** Steps to keep or drop, before they are added to the chapter. */
function StepsCard({
  suggested: { chapter, steps },
  course,
  onAdd,
  onCancel,
}: {
  suggested: SuggestedSteps;
  course: ThesisCourse;
  onAdd: (steps: Step[]) => void;
  onCancel: () => void;
}) {
  const [dropped, setDropped] = useState<ReadonlySet<number>>(new Set());
  const kept = steps.filter((_, n) => !dropped.has(n));
  const title = course.thesis.chapters.find((one) => one.id === chapter)?.title;
  if (title === undefined) return null;
  return (
    <div className={CARD}>
      <p className={cn(ROW, "border-b font-medium")}>
        {t("Steps for {chapter}", { chapter: title })}
      </p>
      <ul className="divide-y">
        {steps.map((step, n) => (
          <li key={n}>
            <label className={cn(ROW, "cursor-pointer hover:bg-muted/50")}>
              <input
                type="checkbox"
                className="size-4 flex-none accent-[var(--primary-fill)]"
                checked={!dropped.has(n)}
                onChange={() =>
                  setDropped((now) => {
                    const next = new Set(now);
                    if (!next.delete(n)) next.add(n);
                    return next;
                  })
                }
              />
              <span
                className={cn(
                  "min-w-0 flex-1",
                  dropped.has(n) && "text-muted-foreground line-through",
                )}
              >
                {step.text}
              </span>
              <span className="flex-none text-muted-foreground tabular-nums">
                {[
                  step.takes ? duration(step.takes) : "",
                  step.by ? t("by {day}", { day: monthDay(step.by) }) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="flex items-center justify-end gap-2 border-t px-3 py-2">
        <button type="button" className={BUTTON} onClick={onCancel}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          style={ON_PRIMARY}
          disabled={kept.length === 0}
          onClick={() => onAdd(kept)}
        >
          {tn(kept.length, "Add {count} step", "Add {count} steps")}
        </button>
      </p>
    </div>
  );
}
