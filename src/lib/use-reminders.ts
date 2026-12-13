import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Reminder,
  readReminderSettings,
  readShown,
  remindersOf,
  writeReminderSettings,
  writeShown,
  type ReminderSettings,
} from "./reminders";
import type { Course } from "./year";

/** Shows a notification: the desktop app's. */
export type Notifier = (title: string, body: string) => Promise<void>;

/**
 * Hands the coming reminders to the system, in place of those handed before: the phone app's,
 * so they come while Waypoint is closed.
 */
export type Scheduler = (reminders: Reminder[]) => Promise<void>;

/** How far ahead the phone app sets reminders, and at most how many (iOS keeps 64). */
const AHEAD_DAYS = 14;
const AHEAD_MOST = 48;

/** The reminders of the coming days that are still to come, soonest first. */
export function comingReminders(
  courses: Course[],
  settings: ReminderSettings,
  now: number,
): Reminder[] {
  const found = new Map<string, Reminder>();
  for (let day = 0; day < AHEAD_DAYS; day++) {
    for (const one of remindersOf(courses, settings, now + day * 86_400_000))
      if (one.at > now) found.set(one.key, one);
  }
  return [...found.values()].sort((a, b) => a.at - b.at).slice(0, AHEAD_MOST);
}

/** How often Waypoint looks for a reminder to show. */
const EVERY_MS = 30_000;

export interface Reminders {
  settings: ReminderSettings;
  save: (settings: ReminderSettings) => void;
}

/**
 * Shows the degree's reminders while Waypoint is open, each once, as they come due: it looks
 * every half minute. Null without a notifier: the browser gets none.
 */
export function useReminders(
  /** Every course of the degree, read when a reminder is looked for. */
  courses: () => Course[],
  notify: Notifier | undefined,
  /** The phone app's: the system shows the reminders, also while Waypoint is closed. */
  schedule?: Scheduler,
): Reminders | null {
  const [settings, setSettings] = useState(readReminderSettings);
  // The latest courses and settings, for the timer.
  const latest = useRef({ courses, settings, notify, schedule });
  useEffect(() => {
    latest.current = { courses, settings, notify, schedule };
  });
  // What was last handed to the system, so it is handed again only when it changes.
  const scheduled = useRef("");

  const run = useCallback(() => {
    const { courses, settings, notify, schedule } = latest.current;
    if (schedule) {
      let coming;
      try {
        coming = comingReminders(courses(), settings, Date.now());
      } catch {
        return; // The degree isn't open yet.
      }
      const key = coming.map((one) => `${one.key}@${one.at}`).join("|");
      if (key === scheduled.current) return;
      scheduled.current = key;
      void schedule(coming).catch(() => {
        scheduled.current = "";
      });
      return;
    }
    if (!notify) return;
    const now = Date.now();
    const shown = readShown(now);
    let all;
    try {
      all = remindersOf(courses(), settings, now);
    } catch {
      return; // The degree isn't open yet.
    }
    const due = all.filter((one) => one.at <= now && !shown.has(one.key));
    if (due.length === 0) return;
    for (const one of due) {
      shown.set(one.key, now);
      void notify(one.title, one.body).catch(() => {});
    }
    writeShown(shown);
  }, []);

  const on = !!notify || !!schedule;
  useEffect(() => {
    if (!on) return;
    const first = setTimeout(run, 2_000);
    const timer = setInterval(run, EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [on, run]);

  if (!notify && !schedule) return null;
  return {
    settings,
    save: (next) => {
      writeReminderSettings(next);
      setSettings(next);
    },
  };
}
