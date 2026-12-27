import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronsUpDown,
  CircleCheck,
  Clock,
  Flag,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  moreAssistantOffer,
  useAccountPlan,
  useBuyCredits,
  useUpgrade,
} from "@scholarkit/account-menu";
import { AskBar, type SendTurn } from "@scholarkit/assistant";
import { BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, formatDate, formatList, t, tn } from "@scholarkit/i18n";
import {
  courseColor,
  duration,
  studyTime,
  weekdayName,
  wishLabel,
  workTimes,
  workTitle,
} from "@/lib/labels";
import { planNeedsPlan, planUsedUp } from "@/lib/plan";
import { weekOffer } from "@/lib/upgrade-offers";
import type { PlanChange, Week, WeekControl } from "@/lib/use-week";
import {
  askWeek,
  estimateTimes,
  guessedIn,
  weekProblem,
  type AskedBefore,
  type Estimate,
  type WeekAnswer,
} from "@/lib/week-ask";
import { movedBetween, withoutSteps } from "@/lib/week-plan";
import {
  dateOf,
  type Course,
  type DatedDeadline,
  type Day,
  type Deadline,
} from "@/lib/year";
import { BOX } from "./Forms";
import { plannedTitle } from "./WeekParts";
import { TimeSelect } from "./phone/TimeSelect";

/** Work without steps gets the offer to write them this many days before it is due. */
const STEPS_DAYS = 21;
/** `.assistant-floating` gives its buttons the text's color. */
const ON_PRIMARY = { color: "var(--primary-foreground)" };

type Shown = { question: string } & (
  | { kind: "answer"; working: boolean; text: string; change: WeekAnswer["change"] }
  | { kind: "estimating" }
  | { kind: "times"; estimates: Estimate[] }
  | { kind: "failed"; error: unknown; retry: () => void }
);

/**
 * The assistant over the foot of the week, for Plus and Pro: it takes a change in words, and
 * estimates how long things take when nothing says so. The rules plan either way; what changed
 * shows in the answer, with Undo.
 */
export function WeekAsk({
  week,
  control,
  courses,
  deadlines,
  today,
  send,
  onSteps,
  notice,
  phone = false,
}: {
  week: Week;
  control: WeekControl;
  courses: Course[];
  deadlines: DatedDeadline[];
  today: Day;
  send: SendTurn;
  /** Drafts the steps towards a deadline. */
  onSteps: (entry: { course: Course; deadline: Deadline }) => void;
  /** What planning did, in place of the suggestions. */
  notice?: ReactNode;
  phone?: boolean;
}) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const before = useRef<AskedBefore[]>([]);
  const running = useRef<AbortController | null>(null);
  // The answer can take a while: it plans with the week as it is by then.
  const latest = useRef(control);
  useEffect(() => {
    latest.current = control;
  });
  useEffect(() => () => running.current?.abort(), []);

  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();
  const buyCredits = useBuyCredits();
  /** On Free the upgrade dialog opens, and nothing is sent. */
  const needsPlan = () => {
    if (accountPlan !== "free" || !upgrade) return false;
    upgrade(weekOffer());
    return true;
  };
  const failed = (question: string, error: unknown, retry: () => void) => {
    setShown({ kind: "failed", question, error, retry });
    if (planNeedsPlan(error)) upgrade?.(weekOffer());
  };
  const start = () => {
    running.current?.abort();
    const stop = new AbortController();
    running.current = stop;
    return stop;
  };

  const ask = async (question: string) => {
    if (needsPlan()) return;
    const stop = start();
    let now: Extract<Shown, { kind: "answer" }> = {
      kind: "answer",
      question,
      working: true,
      text: "",
      change: null,
    };
    const show = (next: Partial<typeof now>) => {
      now = { ...now, ...next };
      setShown(now);
    };
    setText("");
    show({});
    try {
      const answer = await askWeek(send, {
        week,
        study: control.study,
        deadlines,
        today,
        language: currentLanguage(),
        question,
        before: before.current,
        apply: (input) => latest.current.plan(week.monday, input),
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
      failed(question, error, () => void ask(question));
    }
  };

  const guessed = guessedIn(week);
  const estimate = async (question: string) => {
    if (needsPlan()) return;
    const stop = start();
    setShown({ kind: "estimating", question });
    try {
      const estimates = await estimateTimes(
        send,
        guessed,
        currentLanguage(),
        stop.signal,
      );
      if (!stop.signal.aborted) setShown({ kind: "times", question, estimates });
    } catch (error) {
      if (!stop.signal.aborted) failed(question, error, () => void estimate(question));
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
    if (shown?.kind === "answer" && shown.change) control.dismissChange();
    running.current?.abort();
    setShown(null);
  };
  const working =
    shown?.kind === "estimating" || (shown?.kind === "answer" && shown.working);
  const [needsSteps] = withoutSteps(courses, today, STEPS_DAYS);

  return (
    <div
      className="assistant-floating"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !shown) return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      {shown ? (
        <section
          className="assistant-sheet"
          aria-label={t("Assistant")}
          aria-live="polite"
        >
          <header className="assistant-sheet-head">
            <span className="assistant-sheet-question">{shown.question}</span>
            <span className="assistant-grow" />
            <button
              type="button"
              className="assistant-icon"
              aria-label={t("Close")}
              title={t("Close")}
              onClick={close}
            >
              <X className="size-[15px]" aria-hidden />
            </button>
          </header>
          <div className="assistant-sheet-body">
            {shown.kind === "answer" && (
              <>
                {shown.text ? (
                  <p className="whitespace-pre-wrap">{shown.text}</p>
                ) : (
                  shown.working && (
                    <Working>
                      {shown.change ? t("Looking at the week…") : t("Thinking…")}
                    </Working>
                  )
                )}
                {shown.change && (
                  <ChangeCard
                    change={shown.change}
                    onUndo={
                      control.change === shown.change.done
                        ? () => {
                            shown.change?.done.undo();
                            running.current?.abort();
                            setShown(null);
                          }
                        : undefined
                    }
                  />
                )}
              </>
            )}
            {shown.kind === "estimating" && <Working>{t("Estimating…")}</Working>}
            {shown.kind === "times" && (
              <TimesCard
                estimates={shown.estimates}
                phone={phone}
                onCancel={close}
                onUse={(estimates) => {
                  setShown(null);
                  if (week.planned.length > 0)
                    control.plan(week.monday, { times: estimates });
                  else
                    for (const { work, minutes } of estimates)
                      control.setTime(work, minutes);
                }}
              />
            )}
            {shown.kind === "failed" && (
              <>
                <p role="alert">{weekProblem(shown.error)}</p>
                <p className="mt-2.5 flex justify-end gap-2">
                  {planUsedUp(shown.error) && buyCredits ? (
                    <>
                      {accountPlan === "plus" && upgrade && (
                        <button
                          type="button"
                          className={BUTTON}
                          onClick={() => upgrade(moreAssistantOffer())}
                        >
                          {t("Upgrade to Pro")}
                        </button>
                      )}
                      <button
                        type="button"
                        className={PRIMARY_BUTTON}
                        style={ON_PRIMARY}
                        onClick={buyCredits}
                      >
                        {t("Buy credits")}
                      </button>
                    </>
                  ) : planNeedsPlan(shown.error) ? (
                    upgrade && (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON}
                        style={ON_PRIMARY}
                        onClick={() => upgrade(weekOffer())}
                      >
                        {t("See plans")}
                      </button>
                    )
                  ) : (
                    <button type="button" className={BUTTON} onClick={shown.retry}>
                      {t("Try again")}
                    </button>
                  )}
                </p>
              </>
            )}
          </div>
        </section>
      ) : notice ? (
        <div className="flex justify-center">{notice}</div>
      ) : (
        (guessed.length > 0 || needsSteps) && (
          <div className="flex flex-wrap justify-center gap-2">
            {guessed.length > 0 && (
              <Suggestion
                onClick={(question) => void estimate(question)}
                text={tn(
                  guessed.length,
                  "Estimate {count} time",
                  "Estimate {count} times",
                )}
              />
            )}
            {needsSteps && (
              <Suggestion
                onClick={() => onSteps(needsSteps)}
                text={t("Add steps for {deadline}", {
                  deadline: needsSteps.deadline.title,
                })}
              />
            )}
          </div>
        )
      )}
      <AskBar
        value={text}
        onChange={setText}
        onSend={() => void ask(text.trim())}
        onStop={stop}
        working={working}
        placeholder={t("Ask for a change to your week")}
      />
    </div>
  );
}

function Working({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-muted-foreground">
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      {children}
    </p>
  );
}

function Suggestion({
  text,
  onClick,
}: {
  text: string;
  onClick: (text: string) => void;
}) {
  return (
    <button
      type="button"
      className="max-w-full truncate rounded-full border bg-popover px-3 py-1 text-[13px] shadow-[0_2px_8px_oklch(14.5%_0.008_326/8%)] hover:bg-muted"
      onClick={() => onClick(text)}
    >
      {text}
    </button>
  );
}

const ROW = "flex min-h-9 items-center gap-2.5 px-3 py-1.5 text-[13px]";
const CARD = "mt-2.5 overflow-hidden rounded-lg border bg-background";

/** "Thursday, this week only", from 2 h to 1 h. */
function ChangeRow({
  mark,
  label,
  from,
  to,
}: {
  mark: ReactNode;
  label: string;
  from?: string;
  to?: string;
}) {
  return (
    <li className={ROW}>
      {mark}
      <span className="min-w-0 flex-1 truncate" title={label}>
        {label}
      </span>
      {to !== undefined && (
        <span className="flex flex-none items-center gap-1.5 tabular-nums">
          <span className="text-muted-foreground">{from}</span>
          <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
          <span className="font-medium">{to}</span>
        </span>
      )}
    </li>
  );
}

const Dot = ({ color }: { color: string }) => (
  <span
    className="mx-[3px] size-2 flex-none rounded-full"
    style={{ background: color }}
  />
);

const shortDays = (days: Day[]) =>
  days.length > 0
    ? formatList(days.map((day) => formatDate(dateOf(day), { weekday: "short" })))
    : t("No day");

/** What an answer changed: hours, wishes, times and the things that moved, with Undo. */
function ChangeCard({
  change: { done, wishes, times },
  onUndo,
}: {
  change: NonNullable<WeekAnswer["change"]>;
  /** None once it is undone or the week was changed after it. */
  onUndo?: () => void;
}) {
  const icon = "size-3.5 flex-none text-muted-foreground";
  const days = hoursChanged(done);
  const moves = movedBetween(done.before, done.after);
  const said = [
    ...(days.length > 0
      ? [tn(days.length, "{count} day changed", "{count} days changed")]
      : []),
    ...(times.length > 0
      ? [tn(times.length, "{count} time set", "{count} times set")]
      : []),
    ...(moves.length > 0
      ? [tn(moves.length, "{count} thing moved", "{count} things moved")]
      : []),
  ];
  return (
    <div className={CARD}>
      <p className={cn(ROW, "border-b")}>
        <CircleCheck className="size-3.5 flex-none text-success" aria-hidden />
        <span className="flex-1 font-medium">
          {said.length > 0 ? formatList(said) : t("Nothing had to move")}
        </span>
        {onUndo && (
          <button
            type="button"
            className="rounded-md px-1.5 py-0.5 font-medium hover:bg-muted"
            onClick={onUndo}
          >
            {t("Undo")}
          </button>
        )}
      </p>
      <ul className="divide-y">
        {days.map((n) => (
          <ChangeRow
            key={n}
            mark={<Clock className={icon} aria-hidden />}
            label={t("{day}, this week only", { day: weekdayName(n) })}
            from={studyTime(done.hoursBefore[n])}
            to={studyTime(done.hours[n])}
          />
        ))}
        {wishes.map((wish) => (
          <ChangeRow
            key={wishLabel(wish)}
            mark={<Flag className={icon} aria-hidden />}
            label={wishLabel(wish)}
          />
        ))}
        {times.map(({ work, minutes }) => (
          <ChangeRow
            key={`${work.course.path}\n${work.of}`}
            mark={<Clock className={icon} aria-hidden />}
            label={workTitle(work)}
            from={duration(work.minutes)}
            to={duration(minutes)}
          />
        ))}
        {moves.map(({ planned, from, to }) => (
          <ChangeRow
            key={planned.key}
            mark={<Dot color={courseColor(planned.course.color)} />}
            label={plannedTitle(planned)}
            from={shortDays(from)}
            to={shortDays(to)}
          />
        ))}
      </ul>
    </div>
  );
}

const hoursChanged = ({ hours, hoursBefore }: PlanChange) =>
  hours.flatMap((minutes, n) => (minutes === hoursBefore[n] ? [] : [n]));

/** The assistant's estimates, to check before they are used. */
function TimesCard({
  estimates,
  phone,
  onUse,
  onCancel,
}: {
  estimates: Estimate[];
  phone: boolean;
  onUse: (estimates: Estimate[]) => void;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(estimates);
  const set = (n: number, minutes: number) =>
    setNow(now.map((one, i) => (i === n ? { ...one, minutes } : one)));
  return (
    <>
      <p>
        {t(
          "Your courses don't say how long these take. This is an estimate, change what looks wrong.",
        )}
      </p>
      <div className={CARD}>
        <ul className="divide-y">
          {now.map(({ work, minutes, why }, n) => (
            <li key={work.key} className={ROW}>
              <Dot color={courseColor(work.course.color)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{workTitle(work)}</span>
                <span className="block text-xs text-muted-foreground">{why}</span>
              </span>
              <span className="flex-none text-muted-foreground tabular-nums">
                {duration(work.minutes)}
              </span>
              <ArrowRight
                className="size-3 flex-none text-muted-foreground"
                aria-hidden
              />
              {phone ? (
                <span className="phone-small relative flex-none">
                  {duration(minutes)}
                  <ChevronsUpDown className="text-muted-foreground" aria-hidden />
                  <TimeSelect
                    value={minutes}
                    times={workTimes(minutes)}
                    label={workTitle(work)}
                    onChange={(next) => set(n, next)}
                  />
                </span>
              ) : (
                <Select
                  value={String(minutes)}
                  options={workTimes(minutes).map((one) => ({
                    value: String(one),
                    label: duration(one),
                  }))}
                  onChange={(value) => set(n, Number(value))}
                  aria-label={workTitle(work)}
                  className={cn(BOX, "h-8 w-28 flex-none px-2.5")}
                />
              )}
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
            onClick={() => onUse(now)}
          >
            {tn(now.length, "Use this time", "Use these times")}
          </button>
        </p>
      </div>
    </>
  );
}
