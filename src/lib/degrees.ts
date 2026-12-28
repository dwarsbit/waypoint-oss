import { currentLanguage, t } from "@scholarkit/i18n";

/**
 * The degrees and years to choose from when a study plan is set up. Degrees are names of their
 * own, so each language has its list instead of a translation: a French student looks for a
 * Licence, a Spanish one for a Grado.
 */

export interface DegreeChoice {
  name: string;
  /** Its abbreviation, as people write it after a subject; empty when it has none. */
  short: string;
  /** How many years it normally takes. */
  years: number;
}

type DegreeGroup = { heading: () => string; degrees: DegreeChoice[] };

const degree = (name: string, short: string, years: number): DegreeChoice => ({
  name,
  short,
  years,
});

const bachelors = () => t("Bachelor's");
const masters = () => t("Master's");
const more = () => t("More degrees");

const ENGLISH: DegreeGroup[] = [
  {
    heading: bachelors,
    degrees: [
      degree("Bachelor of Arts", "BA", 4),
      degree("Bachelor of Science", "BSc", 4),
      degree("Bachelor of Engineering", "BEng", 4),
      degree("Bachelor of Laws", "LLB", 4),
      degree("Bachelor of Business Administration", "BBA", 4),
      degree("Bachelor of Education", "BEd", 4),
    ],
  },
  {
    heading: masters,
    degrees: [
      degree("Master of Arts", "MA", 2),
      degree("Master of Science", "MSc", 2),
      degree("Master of Engineering", "MEng", 2),
      degree("Master of Laws", "LLM", 2),
      degree("Master of Business Administration", "MBA", 2),
      degree("Master of Education", "MEd", 2),
    ],
  },
  {
    heading: more,
    degrees: [
      degree("Associate degree", "", 2),
      degree("Doctor of Medicine", "MD", 6),
      degree("Doctor of Philosophy", "PhD", 4),
    ],
  },
];

const LISTS: Record<string, DegreeGroup[]> = {
  en: ENGLISH,
  // The Netherlands and Flanders use the English names.
  nl: [
    ...ENGLISH.slice(0, 2),
    {
      heading: more,
      degrees: [
        degree("Associate degree", "", 2),
        degree("Doctor of Philosophy", "PhD", 4),
      ],
    },
  ],
  de: [
    {
      heading: bachelors,
      degrees: [
        degree("Bachelor of Arts", "B.A.", 3),
        degree("Bachelor of Science", "B.Sc.", 3),
        degree("Bachelor of Engineering", "B.Eng.", 4),
        degree("Bachelor of Laws", "LL.B.", 3),
        degree("Bachelor of Education", "B.Ed.", 3),
      ],
    },
    {
      heading: masters,
      degrees: [
        degree("Master of Arts", "M.A.", 2),
        degree("Master of Science", "M.Sc.", 2),
        degree("Master of Engineering", "M.Eng.", 2),
        degree("Master of Laws", "LL.M.", 2),
        degree("Master of Education", "M.Ed.", 2),
      ],
    },
    {
      heading: more,
      degrees: [
        degree("Staatsexamen", "", 6),
        degree("Diplom", "", 5),
        degree("Promotion", "", 4),
      ],
    },
  ],
  fr: [
    {
      heading: bachelors,
      degrees: [
        degree("Licence", "", 3),
        degree("Bachelor universitaire de technologie", "BUT", 3),
        degree("Licence professionnelle", "", 3),
      ],
    },
    {
      heading: masters,
      degrees: [degree("Master", "", 2), degree("Diplôme d'ingénieur", "", 3)],
    },
    {
      heading: more,
      degrees: [
        degree("Brevet de technicien supérieur", "BTS", 2),
        degree("Doctorat", "", 3),
      ],
    },
  ],
  es: [
    {
      heading: bachelors,
      degrees: [degree("Grado", "", 4), degree("Doble grado", "", 5)],
    },
    {
      heading: masters,
      degrees: [degree("Máster universitario", "", 2), degree("Máster propio", "", 2)],
    },
    {
      heading: more,
      degrees: [
        degree("Ciclo formativo de grado superior", "", 2),
        degree("Doctorado", "", 4),
      ],
    },
  ],
};

const groups = () => LISTS[currentLanguage()] ?? ENGLISH;

const degreeCalled = (name: string) =>
  groups()
    .flatMap(({ degrees }) => degrees)
    .find((one) => one.name === name);

/** The value of the last row of each list, which opens a field for a name of one's own. */
export const OTHER = "other";

export interface Choice {
  value: string;
  label: string;
  note?: string;
  heading?: string;
  /** Stays in view at the foot of the list. */
  pinned?: boolean;
}

/** The degrees, in groups, and Other… */
export const degreeChoices = (): Choice[] => [
  ...groups().flatMap(({ heading, degrees }) =>
    degrees.map(({ name, short }, n) => ({
      value: name,
      label: name,
      ...(short && { note: short }),
      ...(n === 0 && { heading: heading() }),
    })),
  ),
  { value: OTHER, label: t("Other…"), heading: "", pinned: true },
];

/** How many years a degree on none of the lists is taken to have. */
const USUAL_YEARS = 4;
/** The years after the usual ones, for a study that takes longer. */
const EXTRA_YEARS = 2;

/** The years of a degree, two extra ones, and Another name… */
export function yearChoices(degreeName: string, chosen = ""): Choice[] {
  const usual = degreeCalled(degreeName)?.years ?? USUAL_YEARS;
  // A year chosen before a shorter degree was stays on the list.
  const last = Math.max(usual + EXTRA_YEARS, Number(chosen) || 0);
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
  const known = degreeCalled(degreeName);
  if (!subject) return degreeName;
  if (!degreeName) return subject;
  return known?.short
    ? `${subject} ${known.short}`
    : t("{degree} in {subject}", { degree: degreeName, subject });
}
