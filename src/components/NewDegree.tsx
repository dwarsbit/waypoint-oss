import { useRef, useState, type ReactNode } from "react";
import { PRIMARY_BUTTON, messageOf } from "@scholarkit/editor/components/Dialog";
import {
  START_INPUT,
  StartFooter,
  StartPage,
} from "@scholarkit/editor/components/StartPage";
import { t } from "@scholarkit/i18n";
import {
  DEGREE_FILE,
  newDegreeFile,
  splitYear,
  writeYear,
  YEAR_FILE,
  type Split,
  yearFolderFor,
  type Year,
} from "@/lib/year";
import { periodNames, spanProblem, YearFields, type PeriodRow } from "./Forms";
import { Mark } from "./Mark";

/** What to start a degree with: the files of its first year, by path. */
export function firstFiles(year: Omit<Year, "folder">): Record<string, string> {
  const folder = yearFolderFor(year.name, []);
  return {
    [DEGREE_FILE]: newDegreeFile(),
    [`${folder}/${YEAR_FILE}`]: writeYear(undefined, { ...year, folder }),
  };
}

/** A first year as the form starts with it: this one, in two semesters. */
export function firstYear(): FirstYear {
  const thisYear = new Date().getFullYear();
  const starts = `${thisYear}-09-01`;
  const ends = `${thisYear + 1}-07-04`;
  return { name: t("Year 1"), starts, ends, periods: splitPeriods(starts, ends) };
}

/** The first year as the form has it. */
export interface FirstYear {
  name: string;
  starts: string;
  ends: string;
  periods: PeriodRow[];
}

/** What is wrong with a first year as filled in, or null. */
export const firstYearProblem = (year: FirstYear) =>
  (year.name.trim() ? null : t("Give the year a name.")) ??
  spanProblem(year.starts, year.ends);

/** The first files of a degree with the year as filled in. */
export const filesOf = (year: FirstYear) =>
  firstFiles({
    name: year.name.trim(),
    starts: year.starts,
    ends: year.ends,
    periods: year.periods
      .filter(
        (period) => period.name.trim() && !spanProblem(period.starts, period.ends),
      )
      .map(({ name, starts, ends }) => ({ name: name.trim(), starts, ends })),
  });

/** The form for a new degree: its name and its first year. */
export function DegreeForm({
  onCreate,
  links,
}: {
  /** Makes the degree with these files, and opens it. */
  onCreate: (name: string, files: Record<string, string>) => Promise<void>;
  /** At the foot, left of Create: Open folder… */
  links?: ReactNode;
}) {
  const [name, setName] = useState("");
  const [year, setYear] = useState(firstYear);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // An empty name has nothing to create: point at the field.
        if (name.trim() === "") return nameInput.current?.focus();
        const wrong = firstYearProblem(year);
        if (wrong) return setProblem(wrong);
        setBusy(true);
        setProblem(null);
        onCreate(name.trim(), filesOf(year)).catch((error: unknown) => {
          setProblem(messageOf(error));
          setBusy(false);
        });
      }}
    >
      <input
        ref={nameInput}
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("Name, such as Physics bachelor")}
        aria-label={t("Study plan name")}
        maxLength={120}
        className={START_INPUT}
      />
      <p className="mt-4 mb-2 text-xs font-medium text-muted-foreground">
        {t("Its first year in Waypoint")}
      </p>
      <YearFields {...year} split="semesters" autoFocus={false} onChange={setYear} />
      {problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      <StartFooter
        create={
          <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
            {t("Create")}
          </button>
        }
      >
        {links}
      </StartFooter>
    </form>
  );
}

/**
 * The page with no degree open: "New study plan", with the degree's name and its
 * first year, the same in the browser and the desktop app. The desktop app
 * adds Open folder… and its recent degrees.
 */
export function NewDegree({
  corner,
  account,
  onDrag,
  onCreate,
  links,
  below,
  notice,
  guide,
  children,
}: {
  corner?: ReactNode;
  account?: ReactNode;
  onDrag?: (event: React.PointerEvent) => void;
  /** Makes the degree with these files, and opens it. */
  onCreate: (name: string, files: Record<string, string>) => Promise<void>;
  /** At the foot of the card, left of Create: Open folder… */
  links?: ReactNode;
  below?: ReactNode;
  /** Over the form, in the card: such as which study plan a template goes to. */
  notice?: ReactNode;
  /** The getting started tutorial, linked under the card. */
  guide?: string;
  /** Under the form, in the card: the recent degrees. */
  children?: ReactNode;
}) {
  return (
    <StartPage
      mark={<Mark className="size-11" />}
      title={t("New study plan")}
      corner={corner}
      account={account}
      onDrag={onDrag}
      below={below}
      guide={guide}
    >
      {notice}
      <DegreeForm onCreate={onCreate} links={links} />
      {children}
    </StartPage>
  );
}

/** The year in equal periods: two semesters, as most years have, unless chosen otherwise. */
export const splitPeriods = (
  starts: string,
  ends: string,
  split: Split = "semesters",
): PeriodRow[] =>
  splitYear({ starts, ends }, split, periodNames()).map((period) => ({
    ...period,
    was: null,
  }));
