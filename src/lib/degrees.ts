import {
  degreeCalled,
  degreeGroups,
  degreeYears,
  OTHER,
  type DegreeGroup,
} from "@scholarkit/account-menu/degrees";
import { currentLanguage, t } from "@scholarkit/i18n";

/** The degrees and years to choose from when a study plan is set up. */

export { OTHER };

export interface Choice {
  value: string;
  label: string;
  note?: string;
  heading?: string;
  /** Stays in view at the foot of the list. */
  pinned?: boolean;
}

const headingOf = (kind: DegreeGroup["kind"]) =>
  kind === "bachelor"
    ? t("Bachelor's")
    : kind === "master"
      ? t("Master's")
      : t("More degrees");

/** The degrees, in groups, and Other… */
export const degreeChoices = (): Choice[] => [
  ...degreeGroups(currentLanguage()).flatMap(({ kind, degrees }) =>
    degrees.map(({ name, short }, n) => ({
      value: name,
      label: name,
      ...(short && { note: short }),
      ...(n === 0 && { heading: headingOf(kind) }),
    })),
  ),
  { value: OTHER, label: t("Other…"), heading: "", pinned: true },
];

/** The years of a degree, two extra ones, and Another name… */
export function yearChoices(degreeName: string, chosen = ""): Choice[] {
  const { usual, last } = degreeYears(degreeName, currentLanguage(), chosen);
  return [
    ...Array.from({ length: last }, (_, n) => ({
      value: String(n + 1),
      label: t("Year {number}", { number: n + 1 }),
      ...(n === usual && { heading: t("Extra years") }),
    })),
    { value: OTHER, label: t("Another name…"), heading: "", pinned: true },
  ];
}

/** "Psychology BSc", or "Associate degree in Psychology" for a degree without an abbreviation. */
export function planName(subject: string, degreeName: string): string {
  const known = degreeCalled(degreeName, currentLanguage());
  if (!subject) return degreeName;
  if (!degreeName) return subject;
  return known?.short
    ? `${subject} ${known.short}`
    : t("{degree} in {subject}", { degree: degreeName, subject });
}
