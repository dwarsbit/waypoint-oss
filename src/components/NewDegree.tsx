import type { ComponentProps, ReactNode } from "react";
import { StartPage } from "@scholarkit/editor/components/StartPage";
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
import { periodNames, spanProblem, type PeriodRow } from "./Forms";
import { Mark } from "./Mark";
import { SetupForm } from "./Setup";

/** What to start a degree with: the files of its first year, by path. */
export function firstFiles(year: Omit<Year, "folder">): Record<string, string> {
  const folder = yearFolderFor(year.name, []);
  return {
    [DEGREE_FILE]: newDegreeFile(),
    [`${folder}/${YEAR_FILE}`]: writeYear(undefined, { ...year, folder }),
  };
}

/** The first year as the form has it. */
export interface FirstYear {
  name: string;
  starts: string;
  ends: string;
  periods: PeriodRow[];
}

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

/**
 * The page with no degree open: the two steps of a new one, the same in the browser and the
 * desktop app. The desktop app adds Open folder… and its recent degrees.
 */
export function NewDegree({
  corner,
  account,
  onDrag,
  first = true,
  below,
  notice,
  guide,
  ...form
}: {
  corner?: ReactNode;
  account?: ReactNode;
  onDrag?: (event: React.PointerEvent) => void;
  /** Whether this is someone's first study plan. */
  first?: boolean;
  below?: ReactNode;
  /** Over the form, in the card: such as which study plan a template goes to. */
  notice?: ReactNode;
  /** The getting started tutorial, linked under the card. */
  guide?: string;
} & ComponentProps<typeof SetupForm>) {
  return (
    <StartPage
      mark={<Mark className="size-11" />}
      title={first ? t("Set up Waypoint") : t("New study plan")}
      corner={corner}
      account={account}
      onDrag={onDrag}
      below={below}
      guide={guide}
      wide
    >
      {notice}
      <SetupForm {...form} />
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
