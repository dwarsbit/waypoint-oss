// A teacher's study plan templates: which courses each holds, the files to publish, and what
// changed since the version students have. The format and the work on the files are in
// @scholarkit/degree/template; the server keeps the versions (TemplateControl).

import type { WaypointTemplate, WaypointTemplateChange } from "@scholarkit/contracts";
import {
  diffTemplates,
  makeTemplate,
  type MadeTemplate,
  type TemplateChange,
} from "@scholarkit/degree/template";
import { readCourse, type Course } from "./year";

/** The template a course of this study plan is in, if the teacher published one with it. */
export function templateOfCourse(
  templates: WaypointTemplate[],
  project: string | undefined,
  path: string,
): WaypointTemplate | null {
  return (
    templates.find(
      (one) => (!project || one.project === project) && one.courses.includes(path),
    ) ?? null
  );
}

/** An address from a name: "Cognitive neuroscience" is "cognitive-neuroscience". */
export function slugFrom(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : "";
}

/** Whether an address can be used: 3 to 40 lowercase letters, digits and hyphens. */
export const slugFits = (slug: string) =>
  /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);

/** The username in an address such as "https://scholark.it/@a-jansen/": "@a-jansen". */
export const handleOf = (baseUrl: string) => /\/(@[^/]+)\/?$/.exec(baseUrl)?.[1] ?? "";

/** The template's files for these courses, and the teacher's courses that got template ids. */
export function templateFiles(
  pages: Record<string, string>,
  courses: string[],
  details: {
    name: string;
    for: string;
    by: string;
    version: number;
    includeNotes: boolean;
  },
): { files: Record<string, string>; own: Course[] } {
  const made: MadeTemplate = makeTemplate(
    pages,
    courses,
    {
      name: details.name,
      for: details.for,
      by: details.by,
      version: details.version,
      primer: "",
    },
    { includeNotes: details.includeNotes },
  );
  return {
    files: made.template,
    own: Object.entries(made.own).map(([path, text]) => readCourse(path, text)),
  };
}

/** What changed since the version students have, as the server keeps it. */
export function changesSince(
  before: Record<string, string>,
  after: Record<string, string>,
): WaypointTemplateChange[] {
  return diffTemplates(before, after).map(
    (change: TemplateChange): WaypointTemplateChange => ({
      ...change,
      ...(change.from && { from: { day: change.from.day, time: change.from.time } }),
      ...(change.to && { to: { day: change.to.day, time: change.to.time } }),
    }),
  );
}

/** What a course holds, for choosing what goes in a template. */
export function courseCounts(course: Course) {
  return {
    deadlines: course.deadlines.length,
    plans: course.deadlines.filter((one) => one.steps.length > 0).length,
    readings: course.items.filter((one) => one.kind === "reading").length,
    lectures: course.items.filter((one) => one.kind === "lecture").length,
    topics: course.topics.length,
    found: course.items.filter((one) => one.kind === "reading" && (one.doi || one.isbn))
      .length,
  };
}
