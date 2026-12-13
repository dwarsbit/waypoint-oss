/**
 * Practice in Primer: Waypoint's topics are practiced in Primer, our app for practice and cards,
 * which writes each score back into the course file as a check. This is where Primer opens a
 * topic of a degree in the account (see apps/primer's addresses); `pageAddress` puts it on
 * Primer's host.
 */
export function primerPractice(degree: string, course: string, topic: string): string {
  return `/primer/practice?${new URLSearchParams({
    degree,
    course,
    topic,
    style: "practice",
  }).toString()}`;
}

/** Opens a topic in Primer: where Waypoint runs, with the degree's id in the account. */
export type OpenInPrimer = (course: string, topic: string) => void;
