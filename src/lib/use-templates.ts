import { useCallback, useEffect, useRef, useState } from "react";
import { fileNotification } from "@scholarkit/account-menu";
import type { CourseWork, WaypointTemplatePublic } from "@scholarkit/contracts";
import { followClassWork } from "@scholarkit/degree/class-work";
import { followTemplate, templateAddress } from "@scholarkit/degree/template";
import type { TemplateSource } from "./server";
import type { OpenDegree } from "./use-degree";
import { isCoursePath, type Course } from "./year";

/** How often Waypoint asks for a template's changes while it is open. */
const RECHECK_MS = 3 * 60 * 60_000;
const CHECKED = "waypoint.templates-checked";

/** What a template's teacher said about versions the student hasn't seen. */
export interface TemplateNews {
  name: string;
  /** The teacher's name. */
  by: string;
  url: string;
  newest: number;
  /** The teacher's notes, newest first, with the day each was published. */
  notes: Array<{ version: number; note: string; publishedAt: string }>;
}

export interface TemplateFollow {
  /** By the address the courses keep, as `scholark.it/@a-jansen/cog-neuro`. */
  news: Map<string, TemplateNews>;
  checkedAt: number | null;
  check: () => Promise<void>;
}

function readChecked(): number | null {
  try {
    const at = Number(localStorage.getItem(CHECKED));
    return at > 0 ? at : null;
  } catch {
    return null;
  }
}

function writeChecked(at: number) {
  try {
    localStorage.setItem(CHECKED, String(at));
  } catch {
    // A private window: it checks again next time.
  }
}

/** Puts the quizzes teachers gave in Primer in the courses added from their template. */
async function putQuizzes(
  source: TemplateSource,
  address: string,
  courses: Course[],
  degree: { readonly current: OpenDegree },
) {
  for (const { path, template } of courses) {
    if (!template?.course) continue;
    let work: CourseWork[];
    try {
      work = await source.work(address, template.course);
    } catch {
      // Signed out or offline: the courses stay as they are.
      return;
    }
    const { years } = degree.current;
    const year = years.find((one) => isCoursePath(path, one.folder));
    // The course as it is now: the student may have changed it while this ran.
    const own = degree.current.allCourses().find((one) => one.path === path);
    const next = own && year && followClassWork(own, year, work);
    if (next) degree.current.putCourses([next]);
  }
}

/**
 * Keeps the courses added from templates in step with their teachers' changes: checks when
 * Waypoint opens (unless it did a moment ago) and every three hours while it is open. What the
 * student changed stays (followTemplate); changes come marked, until Mark as seen.
 */
export function useTemplateFollow(
  degree: OpenDegree,
  source: TemplateSource | undefined,
): TemplateFollow | null {
  const [news, setNews] = useState<Map<string, TemplateNews>>(new Map());
  const [checkedAt, setCheckedAt] = useState<number | null>(readChecked);
  const latest = useRef(degree);
  useEffect(() => {
    latest.current = degree;
  });
  const running = useRef(false);
  const ready = degree.pages !== null;

  const check = useCallback(async () => {
    if (!source || running.current) return;
    running.current = true;
    try {
      const current = latest.current;
      const following = new Map<string, Course[]>();
      for (const course of current.allCourses()) {
        const from = course.template;
        if (!from?.updates || !templateAddress(from.source)) continue;
        following.set(from.source, [...(following.get(from.source) ?? []), course]);
      }
      const found = new Map<string, TemplateNews>();
      for (const [address, courses] of following) {
        const oldest = Math.min(...courses.map((one) => one.template!.version));
        let newest: WaypointTemplatePublic;
        try {
          newest = await source.get(templateAddress(address)!, undefined, oldest);
        } catch {
          // Unpublished, or offline: the courses stay as they are.
          continue;
        }
        found.set(address, {
          name: newest.name,
          by: newest.by.name,
          url: newest.url,
          newest: newest.version,
          notes: newest.versions
            .filter((one) => one.note)
            .map(({ version, note, publishedAt }) => ({ version, note, publishedAt }))
            .reverse(),
        });
        const behind = courses.filter((one) => one.template!.version < newest.version);
        if (behind.length === 0) {
          await putQuizzes(source, templateAddress(address)!, courses, latest);
          continue;
        }
        const versions = new Map<number, Record<string, string>>();
        const changed: Course[] = [];
        for (const course of behind) {
          const at = course.template!.version;
          let before = versions.get(at);
          if (!before) {
            try {
              before = (await source.get(templateAddress(address)!, at)).files;
            } catch {
              continue;
            }
            versions.set(at, before);
          }
          const year = current.years.find((one) =>
            isCoursePath(course.path, one.folder),
          );
          if (!year) continue;
          // The course as it is now: the student may have changed it while this ran.
          const own =
            latest.current.allCourses().find((one) => one.path === course.path) ??
            course;
          const followed = followTemplate(
            own,
            year,
            before,
            newest.files,
            newest.version,
          );
          if (followed) changed.push(followed.course);
        }
        latest.current.putCourses(changed);
        // Also in the account's notifications, for the person's other devices and their email.
        if (changed.length > 0)
          fileNotification({
            kind: "template_updated",
            key: `${address}:${newest.version}`.slice(0, 300),
            course: newest.name.slice(0, 200),
          });
        await putQuizzes(source, templateAddress(address)!, courses, latest);
      }
      setNews(found);
      const at = Date.now();
      writeChecked(at);
      setCheckedAt(at);
    } finally {
      running.current = false;
    }
  }, [source]);

  useEffect(() => {
    if (!ready || !source) return;
    // The teachers' notes come with a check, so one runs whenever Waypoint opens.
    void check();
    const timer = setInterval(() => void check(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [ready, source, check]);

  if (!source) return null;
  return { news, checkedAt, check };
}
