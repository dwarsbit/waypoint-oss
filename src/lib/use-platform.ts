import { useCallback, useEffect, useRef, useState } from "react";
import { fileNotification } from "@scholarkit/account-menu";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { platformEvents } from "./ics";
import { platformName, syncPlatform, type Unplaced } from "./platform";
import type { OpenDegree } from "./use-degree";
import { dayOf, type Year } from "./year";

/** Reads a calendar link through our server. */
export type CalendarFetcher = (url: string) => Promise<string>;

/** How often the calendar is checked while Waypoint is open. */
const RECHECK_MS = 3 * 60 * 60_000;
/** Opening Waypoint again within this checks nothing: the platform hasn't changed much. */
const FRESH_MS = 15 * 60_000;

const checkedKey = (link: string) => {
  let hash = 5381;
  for (const char of link) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
  return `waypoint.platform.checked.${hash.toString(36)}`;
};

function readChecked(link: string): number | null {
  try {
    const value = Number(localStorage.getItem(checkedKey(link)));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Notes that a link was read, so opening Waypoint a moment later doesn't read it again. */
export function writeChecked(link: string, at: number) {
  try {
    localStorage.setItem(checkedKey(link), String(at));
  } catch {
    // Private windows: it is checked again on the next open.
  }
}

/** The span of every year of the degree. */
const spanOf = (years: Year[]) => ({
  starts: years.reduce(
    (min, year) => (year.starts < min ? year.starts : min),
    "9999-12-31",
  ),
  ends: years.reduce((max, year) => (year.ends > max ? year.ends : max), "0000-01-01"),
});

export interface PlatformSync {
  link: string;
  /** When it was last checked on this device. */
  checkedAt: number | null;
  checking: boolean;
  problem: string | null;
  /** Labels no course fits, to ask about once. */
  unplaced: Unplaced[];
  check: () => Promise<void>;
  /** Places a label's events in a course, or in none, and checks again. */
  place: (answers: Array<{ label: string; course: string | null }>) => void;
  /** Saves another link, or none. */
  setLink: (link: string) => void;
}

/**
 * Keeps the degree in step with its learning platform: checks the calendar when Waypoint opens
 * (unless it did a moment ago) and every three hours while it is open.
 */
export function usePlatformSync(
  degree: OpenDegree,
  fetchCalendar: CalendarFetcher | undefined,
  today?: string,
): PlatformSync | null {
  const link = degree.settings.calendar;
  // What the last check of this link said; a new link starts afresh.
  const [state, setState] = useState<{
    for: string;
    checkedAt: number | null;
    problem: string | null;
    unplaced: Unplaced[];
  }>(() => ({
    for: link,
    checkedAt: link ? readChecked(link) : null,
    problem: null,
    unplaced: [],
  }));
  const shown =
    state.for === link
      ? state
      : {
          for: link,
          checkedAt: link ? readChecked(link) : null,
          problem: null,
          unplaced: [],
        };
  const [checking, setChecking] = useState(false);
  // The latest degree and fetcher, for checks the timer starts: the app hands over a new
  // function on every render.
  const latest = useRef(degree);
  const fetcher = useRef(fetchCalendar);
  useEffect(() => {
    latest.current = degree;
    fetcher.current = fetchCalendar;
  });
  const ready = degree.pages !== null;
  const canFetch = !!fetchCalendar;
  const running = useRef(false);

  const check = useCallback(async () => {
    const fetch = fetcher.current;
    if (!fetch || !link || running.current) return;
    running.current = true;
    setChecking(true);
    try {
      const text = await fetch(link);
      const current = latest.current;
      if (current.years.length === 0) return;
      const result = syncPlatform({
        years: current.years,
        courses: current.allCourses(),
        events: platformEvents(text, spanOf(current.years), platformName(link)),
        today: today ?? dayOf(new Date()),
        skip: current.settings.skip,
      });
      current.putCourses(result.courses.values());
      // Later checks only: the first one adds everything. Also in the account's notifications,
      // for the person's other devices and their email.
      const day = today ?? dayOf(new Date());
      if (readChecked(link) !== null && result.added + result.moved > 0)
        fileNotification({
          kind: "calendar_changed",
          key: `${day}:${result.added}:${result.moved}`,
          added: Math.min(result.added, 1000),
          moved: Math.min(result.moved, 1000),
        });
      const at = Date.now();
      writeChecked(link, at);
      setState({ for: link, checkedAt: at, problem: null, unplaced: result.unplaced });
    } catch (error) {
      setState((now) => ({
        ...(now.for === link ? now : { checkedAt: readChecked(link), unplaced: [] }),
        for: link,
        problem: messageOf(error),
      }));
    } finally {
      running.current = false;
      setChecking(false);
    }
  }, [link, today]);

  useEffect(() => {
    if (!ready || !canFetch || !link) return;
    const last = readChecked(link);
    if (last === null || Date.now() - last > FRESH_MS) void check();
    const timer = setInterval(() => void check(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [ready, canFetch, link, check]);

  if (!canFetch) return null;
  return {
    link,
    checkedAt: shown.checkedAt,
    checking,
    problem: shown.problem,
    unplaced: shown.unplaced,
    check,
    place: (answers) => {
      const current = latest.current;
      const skip = [...current.settings.skip];
      for (const answer of answers) {
        if (answer.course === null) skip.push(answer.label);
        else {
          const course = current.allCourses().find((one) => one.path === answer.course);
          if (course) current.putCourses([{ ...course, platform: answer.label }]);
        }
      }
      if (skip.length !== current.settings.skip.length)
        current.saveSettings({ ...current.settings, skip });
      setState((now) => ({ ...now, unplaced: [] }));
      // The answers are written; the next check places their events.
      setTimeout(() => void check(), 0);
    },
    setLink: (next) => {
      const settings = latest.current.settings;
      latest.current.saveSettings({
        calendar: next.trim(),
        skip: next.trim() === settings.calendar ? settings.skip : [],
      });
    },
  };
}
