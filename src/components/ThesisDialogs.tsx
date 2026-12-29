import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Flag, GripVertical, Plus, X } from "lucide-react";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { DateField } from "@scholarkit/editor/components/DateField";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import { formatNumber, t } from "@scholarkit/i18n";
import { monthDay } from "@/lib/labels";
import {
  busiestWeek,
  daysLabel,
  firstChapters,
  givenUpText,
  handInOf,
  MILESTONES,
  movedDays,
  PHASES,
  planAgain,
  READS,
  REVISE,
  setUpThesis,
  shareWords,
  SPARE,
  WORDS_AN_HOUR,
  type PhaseId,
  type ThesisCourse,
  type ThesisDraft,
  type ThesisKind,
} from "@/lib/thesis";
import {
  addDays,
  daysBetween,
  isDay,
  newCourse,
  type Course,
  type Day,
  type Span,
} from "@/lib/year";
import { DialogButtons, Field, INPUT, MoreOptions, spanProblem } from "./Forms";

/** How long someone takes, to choose from, with what it is now. */
const lengths = (days: number[], now: number) =>
  [...new Set([...days, now])].sort((a, b) => a - b);

interface Row {
  key: number;
  id?: string;
  title: string;
  words: number;
  phase: PhaseId;
}

/** What the student fills in, before Waypoint plans it. */
interface Fields {
  title: string;
  starts: string;
  due: string;
  supervisor: string;
  reads: number;
  kind: ThesisKind;
  revise: number | null;
  spare: number | null;
  wordsAnHour: number | null;
  away: Array<{ starts: string; ends: string }>;
  milestones: string[];
}

let keys = 0;
const rowsOf = (chapters: Array<Omit<Row, "key">>): Row[] =>
  chapters.map(({ id, title, words, phase }) => ({
    key: ++keys,
    id,
    title,
    words,
    phase,
  }));

/**
 * Plans a thesis, or changes its plan: when it starts and is handed in, how long the supervisor
 * reads, and its chapters with their words. The days show as they are filled in.
 */
export function ThesisDialog({
  course,
  first,
  today,
  tabs,
  onSave,
  onRemove,
  onClose,
}: {
  /** The course that is, or becomes, the thesis; null for a new one. */
  course: Course | null;
  /** The days a new thesis starts with. */
  first: Span;
  today: Day;
  /** Over the form: what Add to curriculum adds, a course, a thesis or an internship. */
  tabs?: ReactNode;
  onSave: (title: string, draft: ThesisDraft) => void;
  /** Takes the plan off the course. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  const thesis = course?.thesis ?? null;
  const [fields, setFields] = useState<Fields>(() => ({
    title: course?.title ?? t("Thesis"),
    starts: thesis?.starts ?? first.starts,
    due: (course && handInOf(course)?.due) ?? first.ends,
    supervisor: thesis?.supervisor ?? "",
    reads: thesis?.reads ?? READS,
    kind: thesis?.kind ?? "own-data",
    revise: thesis?.revise ?? null,
    spare: thesis?.spare ?? null,
    wordsAnHour: thesis?.wordsAnHour ?? null,
    away: thesis?.away ?? [],
    milestones: MILESTONES.map(() => ""),
  }));
  const [rows, setRows] = useState(() =>
    rowsOf(thesis?.chapters ?? firstChapters("own-data")),
  );
  // Until the chapters are changed, another kind of thesis brings its own.
  const [touched, setTouched] = useState(thesis !== null);
  const [more, setMore] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (next: Partial<Fields>) => setFields((now) => ({ ...now, ...next }));
  const change = (next: (rows: Row[]) => Row[]) => {
    setTouched(true);
    setRows(next);
  };

  const wrong =
    spanProblem(fields.starts, fields.due) ??
    (fields.due <= fields.starts
      ? t("The thesis is handed in after it starts.")
      : rows.length === 0
        ? t("Add a chapter.")
        : rows.some((row) => !row.title.trim())
          ? t("Give every chapter a name.")
          : fields.away.some((one) => spanProblem(one.starts, one.ends))
            ? t("Fill in the days your supervisor is away.")
            : null);
  const draft = useMemo<ThesisDraft | null>(
    () =>
      wrong
        ? null
        : {
            starts: fields.starts,
            due: fields.due,
            handIn: t("Thesis"),
            supervisor: fields.supervisor.trim(),
            reads: fields.reads,
            kind: fields.kind,
            wordsAnHour: fields.wordsAnHour,
            revise: fields.revise,
            spare: fields.spare,
            away: [...fields.away].sort((a, b) => a.starts.localeCompare(b.starts)),
            chapters: rows.map(({ id, title, words, phase }) => ({
              id,
              title: title.trim(),
              words,
              phase,
            })),
            milestones: MILESTONES.flatMap(({ title, kind }, n) =>
              isDay(fields.milestones[n])
                ? [{ title: t(title), kind, due: fields.milestones[n] }]
                : [],
            ),
          },
    [fields, rows, wrong],
  );
  const planned = useMemo(
    () =>
      draft &&
      setUpThesis(course ?? newCourse("a/b.md", fields.title, "blue"), draft, today),
    [course, draft, fields.title, today],
  );
  const plan = planned?.course.thesis;
  const total = rows.reduce((sum, row) => sum + row.words, 0);

  /** Rows keep to their phases: one that moves joins the phase it lands in. */
  const move = (from: number, to: number) =>
    change((now) => {
      const next = now.filter((_, n) => n !== from);
      next.splice(to, 0, now[from]);
      const rank = (n: number, other: number) =>
        next[n] ? PHASES.indexOf(next[n].phase) : other;
      const phase =
        PHASES[
          Math.min(
            Math.max(PHASES.indexOf(now[from].phase), rank(to - 1, 0)),
            rank(to + 1, PHASES.length - 1),
          )
        ];
      return next.map((row, n) => (n === to ? { ...row, phase } : row));
    });

  return (
    <Dialog
      title={
        thesis
          ? t("Change your thesis plan")
          : tabs
            ? t("Add to curriculum")
            : t("Plan your thesis")
      }
      onClose={onClose}
      className="thesis-dialog"
    >
      {tabs}
      <form
        className="mt-3 text-[13px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (!fields.title.trim()) return setProblem(t("Give the thesis a name."));
          if (!draft) return setProblem(wrong);
          onSave(fields.title.trim(), draft);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Name")}>
            <input
              data-first-focus
              value={fields.title}
              maxLength={120}
              onChange={(event) => set({ title: event.target.value })}
              className={INPUT}
            />
          </Field>
          <Field label={t("Supervisor")}>
            <input
              value={fields.supervisor}
              maxLength={80}
              onChange={(event) => set({ supervisor: event.target.value })}
              placeholder={t("Dr. Bakker")}
              className={INPUT}
            />
          </Field>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 max-[560px]:grid-cols-2">
          <Field label={t("Starts")}>
            <DateField
              value={fields.starts}
              onChange={(starts) => set({ starts })}
              className={INPUT}
            />
          </Field>
          <Field label={t("Hand in")}>
            <DateField
              value={fields.due}
              min={fields.starts || undefined}
              onChange={(due) => set({ due })}
              className={INPUT}
            />
          </Field>
          <Field
            label={t("Your supervisor reads in")}
            className="max-[560px]:col-span-2"
          >
            <Select
              value={String(fields.reads)}
              onChange={(value) => set({ reads: Number(value) })}
              aria-label={t("Your supervisor reads in")}
              className={cn(INPUT, "justify-between")}
              options={lengths([0, 3, 5, 7, 10, 14, 21, 28], fields.reads).map(
                (days) => ({
                  value: String(days),
                  label: days === 0 ? t("No feedback") : daysLabel(days),
                }),
              )}
            />
          </Field>
        </div>

        <fieldset className="mt-4">
          <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
            {t("What kind of thesis is it?")}
          </legend>
          <div className="grid grid-cols-2 gap-2 max-[480px]:grid-cols-1">
            {(
              [
                [
                  "own-data",
                  t("With your own data"),
                  t("Theory first, results and discussion after your research"),
                ],
                [
                  "chapters",
                  t("Chapter by chapter"),
                  t("Each chapter has its own reading and writing"),
                ],
              ] as const
            ).map(([kind, name, help]) => (
              <label
                key={kind}
                className="cursor-pointer rounded-md border px-3 py-2 hover:bg-muted/50 has-checked:border-tint-edge has-checked:bg-tint-soft has-focus-visible:border-ring"
              >
                <input
                  type="radio"
                  name="thesis-kind"
                  className="sr-only"
                  checked={fields.kind === kind}
                  onChange={() => {
                    set({ kind });
                    if (!touched) setRows(rowsOf(firstChapters(kind, total)));
                  }}
                />
                <span className="block font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground">{help}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Chapters
          rows={rows}
          daysOf={(n) => plan?.chapters[order(rows).indexOf(n)] ?? null}
          onChange={(at, next) =>
            change((now) => now.map((row, n) => (n === at ? { ...row, ...next } : row)))
          }
          onRemove={(at) => change((now) => now.filter((_, n) => n !== at))}
          onMove={move}
        >
          <div className="thesis-chapter h-9 border-t bg-muted/30">
            <Flag className="size-3.5 text-tint-foreground" aria-hidden />
            <span className="font-medium">{t("Full draft")}</span>
            <NumberField
              value={total}
              label={t("Words in all")}
              onChange={(words) => setRows((now) => shareWords(now, words))}
            />
            <Days of={plan?.full ?? null} />
            <span />
          </div>
        </Chapters>
        <button
          type="button"
          className="mt-2 flex items-center gap-1 text-xs font-medium text-tint-foreground hover:underline"
          onClick={() =>
            change((now) => [
              ...now,
              ...rowsOf([
                {
                  title: "",
                  words: 1000,
                  phase: now[now.length - 1]?.phase ?? "write",
                },
              ]),
            ])
          }
        >
          <Plus className="size-3" aria-hidden />
          {t("Add a chapter")}
        </button>

        <div className="mt-3">
          <MoreOptions open={more} onToggle={() => setMore(!more)} />
        </div>
        {more && <More fields={fields} isNew={!thesis} onChange={set} />}

        <div className="mt-3 border-t pt-3">
          <p className="text-xs text-muted-foreground" role="status">
            {planned && plan ? (
              <>
                {t("About {words} words a week at the busiest.", {
                  words: formatNumber(busiestWeek(plan, plan.starts).words),
                })}{" "}
                {planned.gaveUp.length > 0 ? (
                  <span className="font-medium text-[color-mix(in_oklch,var(--warning)_75%,var(--foreground))]">
                    {givenUpText(planned.gaveUp)}
                  </span>
                ) : (
                  plan.full.revised &&
                  plan.full.revised < fields.due &&
                  t("{time} to spare before you hand in.", {
                    time: daysLabel(daysBetween(plan.full.revised, fields.due)),
                  })
                )}
              </>
            ) : (
              wrong
            )}
          </p>
          <DialogButtons
            label={thesis ? t("Save") : t("Plan thesis")}
            onCancel={onClose}
            problem={problem}
          >
            {thesis && onRemove && (
              <button
                type="button"
                className="-ml-2 h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                onClick={onRemove}
              >
                {t("Remove the plan")}
              </button>
            )}
          </DialogButtons>
        </div>
      </form>
    </Dialog>
  );
}

/** Where each row comes in the plan, which groups them by phase. */
const order = (rows: Row[]) =>
  PHASES.flatMap((phase) => rows.flatMap((row, n) => (row.phase === phase ? [n] : [])));

/** The draft, feedback and revising days of a chapter or the full draft. */
function Days({
  of,
}: {
  of: { draft: Day | null; feedback: Day | null; revised: Day | null } | null;
}) {
  return (
    <>
      <span className="tabular-nums">{of?.draft ? monthDay(of.draft) : ""}</span>
      <span className="thesis-wide text-muted-foreground tabular-nums">
        {of?.feedback ? monthDay(of.feedback) : ""}
      </span>
      <span className="thesis-wide text-muted-foreground tabular-nums">
        {of?.revised ? monthDay(of.revised) : ""}
      </span>
    </>
  );
}

/** A field in the table: it looks like text until it is used. */
const CELL =
  "h-7 min-w-0 rounded-[5px] border border-transparent bg-transparent px-1.5 -ml-1.5 text-[13px] outline-none hover:border-border focus:border-ring focus:bg-background";

/** The chapters in the order they are written, to name, size, move and take out. */
function Chapters({
  rows,
  daysOf,
  onChange,
  onRemove,
  onMove,
  children,
}: {
  rows: Row[];
  daysOf: (
    n: number,
  ) => { draft: Day | null; feedback: Day | null; revised: Day | null } | null;
  onChange: (n: number, next: Partial<Row>) => void;
  onRemove: (n: number) => void;
  onMove: (from: number, to: number) => void;
  /** The last row: the full draft. */
  children: React.ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; by: number } | null>(
    null,
  );
  const height = 36;
  const lift = (from: number) => (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const y = event.clientY;
    const landing = (by: number) =>
      Math.min(rows.length - 1, Math.max(0, from + Math.round(by / height)));
    startPointerDrag(event, {
      onMove: (move) => {
        const by = move.clientY - y;
        setDrag({ from, to: landing(by), by });
      },
      onDrop: (drop) => {
        const to = landing(drop.clientY - y);
        if (to !== from) onMove(from, to);
      },
      onEnd: () => setDrag(null),
    });
  };
  /** How far a row makes way for the one that is dragged. */
  const shift = (n: number) => {
    if (!drag) return 0;
    if (n === drag.from) return drag.by;
    if (n > drag.from && n <= drag.to) return -height;
    if (n < drag.from && n >= drag.to) return height;
    return 0;
  };
  return (
    <div className="mt-4 overflow-hidden rounded-lg border">
      <div className="thesis-chapter border-b bg-muted/50 py-1.5 text-xs text-muted-foreground">
        <span />
        <span>{t("In the order you write them")}</span>
        <span>{t("Words")}</span>
        <span>{t("Draft")}</span>
        <span className="thesis-wide">{t("Feedback")}</span>
        <span className="thesis-wide">{t("Revised")}</span>
        <span />
      </div>
      <ul ref={list}>
        {rows.map((row, n) => (
          <li
            key={row.key}
            className={cn(
              "thesis-chapter group h-9 border-b bg-background last:border-b-0",
              drag && n !== drag.from && "transition-transform",
              drag?.from === n && "relative z-10 rounded-md border shadow-md",
            )}
            style={{ transform: shift(n) ? `translateY(${shift(n)}px)` : undefined }}
          >
            <button
              type="button"
              className="grid size-6 cursor-grab touch-none place-items-center rounded text-muted-foreground hover:bg-muted focus-visible:bg-muted"
              aria-label={t("Move {name} with the arrow keys", {
                name: row.title || t("this chapter"),
              })}
              title={t("Drag to move")}
              onPointerDown={lift(n)}
              onKeyDown={(event) => {
                const by =
                  event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                if (!by) return;
                event.preventDefault();
                if (rows[n + by]) onMove(n, n + by);
              }}
            >
              <GripVertical className="size-3.5" aria-hidden />
            </button>
            <input
              value={row.title}
              maxLength={120}
              // A chapter that was just added starts with its name.
              autoFocus={row.title === ""}
              onChange={(event) => onChange(n, { title: event.target.value })}
              placeholder={t("Conclusion")}
              aria-label={t("Name of chapter {number}", { number: n + 1 })}
              className={cn(CELL, "font-medium")}
            />
            <NumberField
              value={row.words}
              label={t("Words in {chapter}", { chapter: row.title })}
              onChange={(words) => onChange(n, { words })}
            />
            <Days of={daysOf(n)} />
            <button
              type="button"
              aria-label={t("Remove {name}", { name: row.title })}
              title={t("Remove")}
              onClick={() => onRemove(n)}
              className="grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** A whole number, written as the reader's language does until it is edited. */
export function NumberField({
  value,
  label,
  onChange,
  className = CELL,
}: {
  value: number;
  label: string;
  onChange: (value: number) => void;
  className?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      value={text ?? formatNumber(value)}
      onFocus={(event) => {
        setText(String(value));
        const field = event.currentTarget;
        requestAnimationFrame(() => field.select());
      }}
      onChange={(event) => setText(event.target.value.replace(/\D/g, "").slice(0, 6))}
      onBlur={() => {
        if (text !== null && Number(text) !== value) onChange(Number(text));
        setText(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      className={cn(className, "tabular-nums")}
    />
  );
}

/** What few theses need: milestones, the pace, and when the supervisor is away. */
function More({
  fields,
  isNew,
  onChange,
}: {
  fields: Fields;
  /** Milestones are added once; after that they are deadlines like others. */
  isNew: boolean;
  onChange: (next: Partial<Fields>) => void;
}) {
  const { away, milestones } = fields;
  return (
    <div className="mt-2 flex flex-col gap-3">
      {isNew && (
        <div className="grid grid-cols-3 gap-3 max-[560px]:grid-cols-2">
          {MILESTONES.map(({ title }, n) => (
            <Field key={title} label={t(title)}>
              <DateField
                value={milestones[n]}
                clearable
                placeholder={t("No date yet")}
                onChange={(day) =>
                  onChange({
                    milestones: milestones.map((one, i) => (i === n ? day : one)),
                  })
                }
                className={INPUT}
              />
            </Field>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-3 max-[560px]:grid-cols-2">
        <Field label={t("Time to revise")}>
          <Select
            value={String(fields.revise ?? REVISE)}
            onChange={(value) =>
              onChange({ revise: Number(value) === REVISE ? null : Number(value) })
            }
            aria-label={t("Time to revise")}
            className={cn(INPUT, "justify-between")}
            options={lengths([3, 5, 7, 10, 14], fields.revise ?? REVISE).map(
              (days) => ({
                value: String(days),
                label: daysLabel(days),
              }),
            )}
          />
        </Field>
        <Field label={t("To spare at the end")}>
          <Select
            value={String(fields.spare ?? SPARE)}
            onChange={(value) =>
              onChange({ spare: Number(value) === SPARE ? null : Number(value) })
            }
            aria-label={t("To spare at the end")}
            className={cn(INPUT, "justify-between")}
            options={lengths([0, 3, 7, 14, 21], fields.spare ?? SPARE).map((days) => ({
              value: String(days),
              label: days === 0 ? t("Nothing") : daysLabel(days),
            }))}
          />
        </Field>
        <Field label={t("Words you write in an hour")}>
          <NumberField
            value={fields.wordsAnHour ?? WORDS_AN_HOUR}
            label={t("Words you write in an hour")}
            onChange={(words) =>
              onChange({
                wordsAnHour:
                  words > 0 && words !== WORDS_AN_HOUR ? Math.min(words, 3000) : null,
              })
            }
            className={INPUT}
          />
        </Field>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">
          {t("When your supervisor is away")}
        </p>
        {away.map((one, n) => {
          const put = (next: Partial<Span>) =>
            onChange({
              away: away.map((other, i) => (i === n ? { ...other, ...next } : other)),
            });
          return (
            <div key={n} className="mb-1.5 flex items-center gap-2">
              <DateField
                value={one.starts}
                onChange={(starts) =>
                  put({ starts, ...(one.ends < starts ? { ends: starts } : {}) })
                }
                aria-label={t("First day away")}
                className={INPUT}
              />
              <span className="text-muted-foreground">{t("to")}</span>
              <DateField
                value={one.ends}
                min={one.starts || undefined}
                onChange={(ends) => put({ ends })}
                aria-label={t("Last day away")}
                className={INPUT}
              />
              <button
                type="button"
                aria-label={t("Remove these days")}
                title={t("Remove")}
                onClick={() => onChange({ away: away.filter((_, i) => i !== n) })}
                className="grid size-8 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="flex items-center gap-1 text-xs font-medium text-tint-foreground hover:underline"
          onClick={() => onChange({ away: [...away, { starts: "", ends: "" }] })}
        >
          <Plus className="size-3" aria-hidden />
          {t("Add days")}
        </button>
      </div>
    </div>
  );
}

/** What planning the rest of a thesis again moves, before it is done. */
export function PlanAgainDialog({
  course,
  today,
  onPlan,
  onClose,
}: {
  course: ThesisCourse;
  today: Day;
  onPlan: () => void;
  onClose: () => void;
}) {
  const { course: next, gaveUp } = useMemo(
    () => planAgain(course, today),
    [course, today],
  );
  const [before, after] = [course.thesis, next.thesis];
  const moved = new Map(
    movedDays(before, after)
      .filter((one) => one.what === "draft")
      .map((one) => [one.chapter, one]),
  );
  const rows = [
    ...after.chapters
      .filter((one) => !one.done && !one.sent)
      .map((one) => ({
        id: one.id as string | null,
        title: one.title,
        day: one.draft,
      })),
    ...(after.full.sent
      ? []
      : [{ id: null, title: t("Full draft"), day: after.full.draft }]),
  ];
  const [was, now] = [
    busiestWeek(before, before.starts).words,
    busiestWeek(after, today).words,
  ];
  return (
    <Dialog title={t("Plan the rest again")} onClose={onClose}>
      <div className="mt-2 text-[13px]">
        <p className="text-muted-foreground">
          {t("Finished chapters and your hand-in date stay as they are.")}
        </p>
        <ul className="mt-3 divide-y overflow-hidden rounded-lg border">
          {rows.map(({ id, title, day }) => {
            const from = moved.get(id)?.from;
            return (
              <li key={id ?? ""} className="flex min-h-9 items-center gap-2 px-3">
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {!day ? null : !moved.has(id) ? (
                  <span className="text-muted-foreground tabular-nums">
                    {t("stays {day}", { day: monthDay(day) })}
                  </span>
                ) : (
                  <>
                    {from && (
                      <>
                        <span className="text-muted-foreground tabular-nums">
                          {monthDay(from)}
                        </span>
                        <ArrowRight
                          className="size-3 text-muted-foreground"
                          aria-label={t("to")}
                        />
                      </>
                    )}
                    <span className="font-medium tabular-nums">{monthDay(day)}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {(gaveUp.length > 0 || now > was * 1.15) && (
          <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2">
            {[
              now > was * 1.15
                ? t(
                    "Your busiest week goes from about {from} to {to} words. If that is too much, talk to your supervisor about fewer words or a later date.",
                    { from: formatNumber(was), to: formatNumber(now) },
                  )
                : "",
              givenUpText(gaveUp),
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className={PRIMARY_BUTTON} onClick={onPlan}>
            {t("Plan again")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** The days a new thesis starts with: the period that runs now, or half a year from today. */
export function firstDays(today: Day, period: Span | null): Span {
  const starts = period && period.starts > today ? period.starts : today;
  const ends =
    period && daysBetween(starts, period.ends) >= 56
      ? period.ends
      : addDays(starts, 140);
  return { starts, ends };
}
