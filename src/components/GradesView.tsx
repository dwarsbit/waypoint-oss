import { useState } from "react";
import { GraduationCap, Pencil, X } from "lucide-react";
import { BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import {
  formatGrade,
  gradeExample,
  readGrade,
  scaleLabel,
  type Need,
  type Standing,
  type YearCredits,
} from "@/lib/grades";
import { courseColor, monthDay } from "@/lib/labels";
import type { Course } from "@/lib/year";
import { PILL } from "./DeadlinesView";
import { Bar } from "./ItemParts";

/** Where a course stands, in a word and a tone. */
function verdict(standing: Standing): { label: string; tone: string } {
  if (standing.graded.length === 0)
    return { label: t("No graded deadlines"), tone: "bg-muted text-muted-foreground" };
  if (standing.passed === true)
    return { label: t("Passed"), tone: "bg-success/10 text-success" };
  if (standing.passed === false)
    return { label: t("Not passed"), tone: "bg-destructive/10 text-destructive" };
  if (standing.soFar === null)
    return { label: t("No grades yet"), tone: "bg-muted text-muted-foreground" };
  if (standing.toPass.kind === "safe")
    return { label: t("Sure to pass"), tone: "bg-success/10 text-success" };
  if (standing.toPass.kind === "out-of-reach")
    return { label: t("Out of reach"), tone: "bg-destructive/10 text-destructive" };
  if (standing.toPass.kind === "need" && standing.toPass.value > standing.soFar)
    return { label: t("Needs more"), tone: "bg-warning/10 text-warning" };
  return { label: t("On track"), tone: "bg-success/10 text-success" };
}

/** What the rest needs, in a few words: "4.2", "Already reached", "Out of reach". */
function needText(need: Need): string {
  if (need.kind === "safe") return t("Already reached");
  if (need.kind === "out-of-reach") return t("Out of reach");
  if (need.kind === "final") return need.met ? t("Reached") : t("Not reached");
  return need.grade;
}

/** A credit count: "6", "7.5". */
const credits = (value: number) => formatNumber(value, { maximumFractionDigits: 1 });

/**
 * Grades so far, for the courses of a year: the credits passed, and each
 * course's grade over what is marked and what the rest needs to pass.
 */
export function GradesView({
  courses,
  standings,
  year,
  selected,
  onSelect,
}: {
  courses: Course[];
  /** By course path. */
  standings: Map<string, Standing>;
  year: YearCredits;
  selected: string | null;
  onSelect: (course: Course) => void;
}) {
  const passed = courses.filter((course) => standings.get(course.path)?.passed).length;
  return (
    <div className="min-h-0 overflow-y-auto pb-6">
      <div className="tracker-cards grid gap-3 px-5 pt-3">
        <Tile label={t("Credits earned")}>
          {year.total > 0 ? (
            <>
              <Big>
                {t("{done} of {count}", {
                  done: credits(year.earned),
                  count: credits(year.total),
                })}
              </Big>
              <Bar done={year.earned} total={year.total} className="mt-2.5" />
            </>
          ) : (
            <Small>{t("Add the credits of a course in its grading.")}</Small>
          )}
        </Tile>
        <Tile label={t("Average")}>
          {year.average ? (
            <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-lg font-semibold tabular-nums">
                {formatGrade(year.average.scale, year.average.value)}
              </span>
              <span className="text-xs text-muted-foreground">
                {tn(
                  year.average.courses,
                  "over {count} finished course",
                  "over {count} finished courses",
                )}
              </span>
            </p>
          ) : (
            <Small>{t("Shown once a course has all its grades.")}</Small>
          )}
        </Tile>
        <Tile label={t("Courses passed")}>
          <Big>{t("{done} of {count}", { done: passed, count: courses.length })}</Big>
          <Bar done={passed} total={courses.length} className="mt-2.5" />
        </Tile>
      </div>

      <div role="table" aria-label={t("Grades")} className="pt-3 text-[13px]">
        <div
          role="row"
          className="grades-row border-b pt-2 pb-1.5 text-xs font-medium text-muted-foreground"
        >
          <span role="columnheader">{t("Course")}</span>
          <span role="columnheader" className="grades-wide">
            {t("Marked")}
          </span>
          <span role="columnheader">{t("So far")}</span>
          <span role="columnheader" className="grades-wide">
            {t("To pass, on the rest")}
          </span>
          <span role="columnheader" className="grades-wide">
            {t("Where it stands")}
          </span>
        </div>
        {courses.map((course) => {
          const standing = standings.get(course.path)!;
          const state = verdict(standing);
          return (
            <div
              key={course.path}
              role="row"
              tabIndex={0}
              aria-selected={selected === course.path}
              onClick={() => onSelect(course)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(course);
                }
              }}
              className={cn(
                "grades-row min-h-11 cursor-pointer border-b border-border/60 py-2 outline-none hover:bg-muted/60 focus-visible:bg-muted",
                selected === course.path && "bg-tint-soft hover:bg-tint-soft",
              )}
            >
              <span role="cell" className="flex min-w-0 items-center gap-2 font-medium">
                <span
                  className="size-2 flex-none rounded-full"
                  style={{ background: courseColor(course.color) }}
                />
                <span className="truncate">{course.title}</span>
                {course.credits ? (
                  <span className="flex-none text-xs font-normal text-muted-foreground">
                    {t("{count} credits", { count: credits(course.credits) })}
                  </span>
                ) : null}
              </span>
              <span role="cell" className="grades-wide flex items-center gap-2">
                <Bar done={standing.marked} total={standing.total} className="w-16" />
                <span className="text-xs text-muted-foreground tabular-nums">
                  {standing.total > 0
                    ? t("{share}%", {
                        share: Math.round((standing.marked / standing.total) * 100),
                      })
                    : "–"}
                </span>
              </span>
              <span role="cell" className="font-semibold tabular-nums">
                {standing.soFar === null ? (
                  <span className="font-normal text-muted-foreground">–</span>
                ) : (
                  formatGrade(standing.scale, standing.soFar)
                )}
              </span>
              <span role="cell" className="grades-wide tabular-nums">
                {standing.graded.length === 0 ||
                (standing.soFar === null && standing.toPass.kind !== "need")
                  ? "–"
                  : needText(standing.toPass)}
              </span>
              <span role="cell" className="grades-wide">
                <span className={cn(PILL, state.tone)}>{state.label}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="tracker-card rounded-lg border bg-background px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <GraduationCap className="size-3.5" aria-hidden />
        {label}
      </p>
      {children}
    </div>
  );
}

const Big = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-1.5 text-lg font-semibold tabular-nums">{children}</p>
);
const Small = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-1.5 text-xs text-muted-foreground">{children}</p>
);

/**
 * One course beside the grades: its grade so far against the pass mark, what
 * the rest needs to pass or reach the goal, and its graded deadlines with a
 * field for each grade.
 */
export function GradesPanel({
  course,
  standing,
  onGrade,
  onGrading,
  onClose,
}: {
  course: Course;
  standing: Standing;
  /** Sets the grade of a deadline, by its id: empty takes it off. */
  onGrade: (id: string, grade: string) => void;
  /** Opens the course's grading: scale, pass mark, goal and credits. */
  onGrading: () => void;
  onClose: () => void;
}) {
  const { scale, info } = { scale: standing.scale, info: scaleRange(standing) };
  const share = (value: number) => ((value - info.min) / (info.max - info.min)) * 100;
  return (
    <aside
      aria-label={course.title}
      className="deadline-panel flex min-h-0 flex-col overflow-y-auto border-l bg-card"
    >
      <div className="border-b px-5 pt-4 pb-4">
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-tint-soft px-2 py-0.5 text-2xs font-medium text-tint-foreground">
            {t("Grade so far")}
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
            {scaleLabel(scale)}
          </span>
          <span className="flex-1" />
          <button
            type="button"
            aria-label={t("Grading")}
            title={t("Grading")}
            onClick={onGrading}
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("Close")}
            title={t("Close")}
            onClick={onClose}
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <h2 className="mt-2.5 flex items-center gap-2 text-base font-semibold">
          <span
            className="size-2 flex-none rounded-full"
            style={{ background: courseColor(course.color) }}
          />
          {course.title}
        </h2>
        {standing.soFar === null ? (
          <p className="mt-3 text-[13px] text-muted-foreground">
            {standing.graded.length === 0
              ? t(
                  "None of its deadlines has a weight in percent yet. Give them one to work out a grade.",
                )
              : t("Add a grade below once a deadline is marked.")}
          </p>
        ) : (
          <>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
              <span className="text-3xl font-semibold tracking-tight tabular-nums">
                {formatGrade(scale, standing.soFar)}
              </span>
              <span className="text-xs text-muted-foreground">
                {standing.final
                  ? t("final, over the whole grade")
                  : t("over {share}% of the grade, marked so far", {
                      share: Math.round((standing.marked / standing.total) * 100),
                    })}
              </span>
            </p>
            <div className="relative mt-3 h-2 rounded-full bg-muted" aria-hidden>
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-tint"
                style={{ width: `${Math.max(2, share(standing.soFar))}%` }}
              />
              <span
                className="absolute -inset-y-1 w-0.5 rounded bg-foreground"
                style={{ left: `${share(standing.pass)}%` }}
              />
            </div>
            <p className="mt-1.5 text-2xs text-muted-foreground">
              {t("Pass from {grade}", { grade: formatGrade(scale, standing.pass) })}
            </p>
          </>
        )}
      </div>

      {standing.graded.length > 0 && (
        <section className="border-b px-5 pt-4 pb-4">
          <h3 className="text-[13px] font-semibold">
            {t("What you need on the rest")}
          </h3>
          <NeedRow
            label={t("To pass the course")}
            need={standing.toPass}
            rest={100 - Math.round((standing.marked / standing.total) * 100)}
          />
          {standing.toGoal && standing.goal !== null ? (
            <NeedRow
              label={t("To reach your goal of {grade}", {
                grade: formatGrade(scale, standing.goal),
              })}
              need={standing.toGoal}
              rest={100 - Math.round((standing.marked / standing.total) * 100)}
              goal
            />
          ) : (
            <button
              type="button"
              className="mt-2 text-xs font-medium text-tint-foreground hover:underline"
              onClick={onGrading}
            >
              {t("Set a goal")}
            </button>
          )}
          {Math.round(standing.total) !== 100 && (
            <p className="mt-2 text-xs text-warning">
              {t(
                "The weights add up to {total}%, not 100%. The grade is worked out over {total}%.",
                {
                  total: formatNumber(standing.total, { maximumFractionDigits: 1 }),
                },
              )}
            </p>
          )}
        </section>
      )}

      <section className="px-5 pt-4 pb-5">
        <h3 className="text-[13px] font-semibold">{t("Graded deadlines")}</h3>
        {standing.graded.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t("A deadline counts here once its weight is a percentage, such as 25%.")}
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {standing.graded.map((one) => (
              <GradeRow
                key={one.deadline.id}
                title={one.deadline.title}
                due={monthDay(one.deadline.due)}
                weight={one.deadline.weight}
                grade={one.deadline.grade ?? ""}
                readable={(text) => !text.trim() || readGrade(scale, text) !== null}
                example={gradeExample(scale)}
                scaleName={scaleLabel(scale)}
                onSave={(grade) => onGrade(one.deadline.id, grade)}
              />
            ))}
          </ul>
        )}
        <button
          type="button"
          className={cn(BUTTON, "mt-4 inline-flex items-center gap-1.5")}
          onClick={onGrading}
        >
          <Pencil className="size-3.5" aria-hidden />
          {t("Grading and credits")}
        </button>
      </section>
    </aside>
  );
}

/** The ends of a standing's scale, for drawing it. */
function scaleRange(standing: Standing) {
  return standing.scale === "ten"
    ? { min: 1, max: 10 }
    : standing.scale === "letters"
      ? { min: 0, max: 4 }
      : { min: 0, max: 100 };
}

function NeedRow({
  label,
  need,
  rest,
  goal,
}: {
  label: string;
  need: Need;
  /** The share of the grade still to come, in percent. */
  rest: number;
  goal?: boolean;
}) {
  const sub =
    need.kind === "need"
      ? t("On average over the {share}% still to come", { share: rest })
      : need.kind === "safe"
        ? t("Even with the lowest grades on the rest")
        : need.kind === "out-of-reach"
          ? t("Not even with the best grades on the rest")
          : t("Every graded deadline has its grade");
  return (
    <div
      className={cn(
        "mt-2 flex items-center gap-3 rounded-lg border px-3 py-2.5",
        goal && "border-tint-edge bg-tint-soft",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px]">{label}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
      <span
        className={cn(
          "flex-none font-semibold tabular-nums",
          need.kind === "need" ? "text-lg" : "text-xs",
          goal && "text-tint-foreground",
          need.kind === "out-of-reach" && "text-destructive",
          (need.kind === "safe" || (need.kind === "final" && need.met)) &&
            "text-success",
        )}
      >
        {needText(need)}
      </span>
    </div>
  );
}

function GradeRow({
  title,
  due,
  weight,
  grade,
  readable,
  example,
  scaleName,
  onSave,
}: {
  title: string;
  due: string;
  weight: string;
  grade: string;
  readable: (text: string) => boolean;
  example: string;
  scaleName: string;
  onSave: (grade: string) => void;
}) {
  const [draft, setDraft] = useState(grade);
  const [shown, setShown] = useState(grade);
  // A grade changed elsewhere, as in the deadline dialog, shows here too.
  if (grade !== shown) {
    setShown(grade);
    setDraft(grade);
  }
  const save = () => {
    const next = draft.trim().replace(/\s+/g, " ");
    if (next !== grade) onSave(next);
  };
  const ok = readable(draft);
  return (
    <li className="flex items-center gap-3 py-1">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px]">{title}</p>
        <p className="text-xs text-muted-foreground">
          {due} · {weight}
        </p>
        {!ok && (
          <p className="text-xs text-warning">
            {t("Not a grade on {scale}", { scale: scaleName })}
          </p>
        )}
      </div>
      <input
        value={draft}
        maxLength={20}
        placeholder="–"
        title={t("For example {grade}", { grade: example })}
        aria-label={t("Grade for {name}", { name: title })}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            save();
            (event.target as HTMLInputElement).blur();
          }
        }}
        className={cn(
          "h-8 w-20 flex-none rounded-md border bg-background px-2 text-right text-[13px] tabular-nums outline-none focus:border-ring",
          !ok && "border-warning",
        )}
      />
    </li>
  );
}
