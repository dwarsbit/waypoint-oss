import { useMemo, useState } from "react";
import type { DatedItem } from "./tracker";
import type { OpenDegree } from "./use-degree";
import {
  changeSitting,
  finishes,
  hasTime,
  hoursOf,
  keyOf,
  placeSitting,
  plannedIn,
  plannedOf,
  planWeek,
  sittingFor,
  takesFor,
  takesOf,
  unplanned,
  withPlan,
  withStep,
  withTakes,
  withWeek,
  workOf,
  type Hours,
  type Planned,
  type StudySettings,
  type StudyWeek,
  type Wish,
  type Work,
} from "./week-plan";
import {
  addDays,
  mondayOf,
  type Course,
  type Day,
  type Sitting,
  type Year,
} from "./year";

/** A week as its page shows it: its study hours, what is planned and what isn't. */
export interface Week {
  monday: Day;
  /** Minutes for each day, Monday first. */
  hours: Hours;
  wishes: Wish[];
  /** The week is over: it can be read, not planned. */
  past: boolean;
  planned: Planned[];
  work: Work[];
  /** What has no day yet, or not all of it. */
  left: Array<{ work: Work; minutes: number }>;
  /** Planning again would give everything a day. */
  fits: boolean;
}

/** What planning a week did, for the bar that says so and for the assistant's answer. */
export interface PlanChange {
  monday: Day;
  before: Planned[];
  after: Planned[];
  hoursBefore: Hours;
  hours: Hours;
  /** What the week has no room for. */
  left: Array<{ work: Work; minutes: number }>;
  undo: () => void;
}

/** A thing's time, in minutes that are left of it. */
export interface TimeFor {
  work: Pick<Work, "course" | "kind" | "of" | "deadline">;
  minutes: number;
}

export interface PlanInput {
  study?: StudySettings;
  times?: TimeFor[];
  /** Things to put on a day, where it has room for them. */
  pins?: Array<{ key: string; day: Day }>;
  /** Start over, rather than keep what is planned on its day where it fits. */
  fresh?: boolean;
}

const thingOf = ({ work }: TimeFor) => ({
  kind: work.kind,
  of: work.of,
  deadline: work.deadline,
});

function look(
  courses: Course[],
  study: StudySettings,
  monday: Day,
  today: Day,
  since: Day,
): Week {
  const hours = hoursOf(study, monday);
  const wishes = study.weeks[monday]?.wishes ?? [];
  const planned = plannedIn(courses, monday);
  const work = workOf(courses, monday, today, { reviews: study.reviews, since });
  const left = unplanned(work, planned, today);
  return {
    monday,
    hours,
    wishes,
    past: addDays(monday, 6) < today,
    planned,
    work,
    left,
    fits:
      left.length > 0 &&
      planWeek(work, { hours, monday, today, wishes, now: planned }).left.length === 0,
  };
}

/** How many things a list of sittings is, and how long they take together. */
export const countPlanned = (planned: Planned[]) => ({
  things: new Set(planned.map((one) => one.key)).size,
  minutes: planned.reduce((sum, one) => sum + one.sitting.minutes, 0),
});

/**
 * Plan my week: the week shown and this week, and what can be done with them. The rules plan;
 * everything is kept in the study plan's own files.
 */
export function useWeek({
  degree,
  courses,
  year,
  today,
  onToggleItem,
}: {
  degree: OpenDegree;
  courses: Course[];
  year: Year | null;
  today: Day;
  /** Marks an item as done or not, as Today and the tracker do. */
  onToggleItem: (entry: DatedItem) => void;
}) {
  const thisMonday = mondayOf(today);
  const [chosen, setChosen] = useState<Day | null>(null);
  const [change, setChange] = useState<PlanChange | null>(null);
  const monday = chosen ?? thisMonday;
  const { study } = degree;
  const since = year?.starts ?? "";

  const current = useMemo(
    () => look(courses, study, thisMonday, today, since),
    [courses, study, thisMonday, today, since],
  );
  const shown = useMemo(
    () =>
      monday === thisMonday ? current : look(courses, study, monday, today, since),
    [courses, study, monday, thisMonday, current, today, since],
  );
  const planned = useMemo(() => plannedOf(courses), [courses]);

  /** The year's courses as the files are now, also after an answer that took a while. */
  const fresh = () => {
    const paths = new Set(courses.map((course) => course.path));
    return degree.allCourses().filter((course) => paths.has(course.path));
  };

  /** Plans a week by the rules. `undo` puts back its sittings, hours and times. */
  const plan = (monday: Day, input: PlanInput = {}): PlanChange => {
    const before = fresh();
    const studyBefore = degree.study;
    const next = input.study ?? studyBefore;
    const times = input.times ?? [];
    const timed = before.map((course) =>
      times.reduce(
        (now, time) =>
          time.work.course.path === course.path
            ? withTakes(now, thingOf(time), takesFor(now, thingOf(time), time.minutes))
            : now,
        course,
      ),
    );
    const hours = hoursOf(next, monday);
    const was = plannedIn(before, monday);
    const made = planWeek(
      workOf(timed, monday, today, { reviews: next.reviews, since }),
      {
        hours,
        monday,
        today,
        wishes: next.weeks[monday]?.wishes,
        now: input.fresh ? was.filter((one) => one.done) : was,
        pins: input.pins,
      },
    );
    const moved = new Map(
      withPlan(timed, monday, today, made).map((course) => [course.path, course]),
    );
    const after = timed.map((course) => moved.get(course.path) ?? course);
    const touched = after.filter((course, n) => course !== before[n]);
    for (const course of touched)
      degree.changeCourse(course.path, (now) => ({
        ...times.reduce(
          (one, time) =>
            time.work.course.path === course.path
              ? withTakes(one, thingOf(time), takesOf(course, thingOf(time)))
              : one,
          now,
        ),
        sittings: course.sittings,
      }));
    if (input.study) degree.saveStudy(input.study, today);

    const result: PlanChange = {
      monday,
      before: was,
      after: plannedIn(after, monday),
      hoursBefore: hoursOf(studyBefore, monday),
      hours,
      left: made.left,
      undo: () => {
        for (const { path } of touched) {
          const old = before.find((course) => course.path === path)!;
          degree.changeCourse(path, (now) => ({
            ...times.reduce(
              (one, time) =>
                time.work.course.path === path
                  ? withTakes(one, thingOf(time), takesOf(old, thingOf(time)))
                  : one,
              now,
            ),
            sittings: old.sittings,
          }));
        }
        if (input.study) degree.saveStudy(studyBefore, today);
        setChange(null);
      },
    };
    setChange(result);
    return result;
  };

  /** Changes by hand end the offer to undo the plan: they would be undone with it. */
  const byHand = (path: string, next: (course: Course) => Course) => {
    setChange(null);
    degree.changeCourse(path, next);
  };

  /** Ticks a sitting off, or not. The last one of a thing ticks off the thing itself. */
  const toggle = (one: Planned) => {
    const { course, sitting, item, step } = one;
    setChange(null);
    const set = (done: boolean): Sitting => ({ ...sitting, done });
    const setStep = (done: boolean) =>
      degree.changeCourse(course.path, (now) =>
        withStep(now, sitting, (step) => ({ ...step, done })),
      );
    if (!one.done) {
      const last = finishes(fresh(), one, today);
      degree.changeCourse(course.path, (now) => changeSitting(now, sitting, set(true)));
      if (last && item && item.done === null) onToggleItem({ course, item });
      if (last && step && !step.done) setStep(true);
      return;
    }
    // Not done after all: the thing is open again, and only this sitting of it.
    if (item && item.done !== null) onToggleItem({ course, item });
    if (step?.done) setStep(false);
    degree.changeCourse(course.path, (now) => ({
      ...now,
      sittings: changeSitting(course, sitting, set(false)).sittings,
    }));
  };

  /**
   * Ticks off all of something this week asks, also what has no day yet, which then counts as
   * done today. Gives the way back.
   */
  const finish = (work: Work): (() => void) => {
    const { course, kind, of, deadline } = work;
    const before = fresh().find((one) => one.path === course.path);
    if (!before) return () => {};
    setChange(null);
    const item = hasTime(kind) && before.items.find((one) => one.id === of);
    if (item) {
      onToggleItem({ course: before, item });
      return () => onToggleItem({ course: before, item: { ...item, done: today } });
    }
    if (hasTime(kind)) {
      const setDone = (done: boolean) =>
        degree.changeCourse(course.path, (now) =>
          withStep(now, { deadline, of }, (step) => ({ ...step, done })),
        );
      setDone(true);
      return () => setDone(false);
    }
    const sunday = addDays(thisMonday, 6);
    const mine = (one: Sitting) =>
      keyOf(course, one) === work.key &&
      !one.done &&
      one.day >= thisMonday &&
      one.day <= sunday;
    const planned = (before.sittings ?? []).filter(mine);
    const left = work.minutes - planned.reduce((sum, one) => sum + one.minutes, 0);
    degree.changeCourse(course.path, (now) => ({
      ...now,
      sittings: [
        ...(now.sittings ?? []).map((one) =>
          mine(one)
            ? { ...one, done: true, day: one.day > today ? today : one.day }
            : one,
        ),
        ...(left >= 5 ? [{ ...sittingFor(work, today, left), done: true }] : []),
      ],
    }));
    return () =>
      degree.changeCourse(course.path, (now) => ({
        ...now,
        sittings: before.sittings,
      }));
  };

  const move = (one: Planned, day: Day) =>
    byHand(one.course.path, (now) =>
      changeSitting(now, one.sitting, { ...one.sitting, day }),
    );

  /** Gives something without a day one. */
  const place = (work: Work, minutes: number, day: Day) =>
    byHand(work.course.path, (now) =>
      placeSitting(now, sittingFor(work, day, minutes)),
    );

  /** Takes a sitting off its day; it is back among what isn't planned. */
  const remove = (one: Planned) =>
    byHand(one.course.path, (now) => changeSitting(now, one.sitting, null));

  /**
   * Sets how long a sitting takes. When the thing has only this one, that is how long the thing
   * takes, and it is no guess anymore.
   */
  const setMinutes = (one: Planned, minutes: number) =>
    byHand(one.course.path, (now) => {
      const next = changeSitting(now, one.sitting, { ...one.sitting, minutes });
      const only =
        planned.filter((other) => other.key === one.key && !other.sitting.done)
          .length === 1 && !shown.left.some(({ work }) => work.key === one.key);
      return only
        ? withTakes(next, one.sitting, takesFor(now, one.sitting, minutes))
        : next;
    });

  /** Sets how long something without a day takes. */
  const setTime = (work: TimeFor["work"], minutes: number) => {
    const thing = thingOf({ work, minutes });
    byHand(work.course.path, (now) =>
      withTakes(now, thing, takesFor(now, thing, minutes)),
    );
  };

  const changeWeek = (next: (week: StudyWeek) => StudyWeek) => {
    setChange(null);
    degree.saveStudy(withWeek(degree.study, monday, next), today);
  };

  return {
    thisMonday,
    monday,
    /** Shows another week; null for this one. */
    show: (day: Day | null) => setChosen(day === thisMonday ? null : day),
    current,
    shown,
    /** Every sitting of the year. */
    planned,
    study,
    change,
    dismissChange: () => setChange(null),
    plan,
    toggle,
    finish,
    move,
    place,
    remove,
    setMinutes,
    setTime,
    /** Changes a day of the week shown, in that week only. */
    setHours: (weekday: number, minutes: number) =>
      changeWeek((week) => ({ ...week, hours: { ...week.hours, [weekday]: minutes } })),
    removeWish: (wish: Wish) =>
      changeWeek((week) => ({
        ...week,
        wishes: week.wishes.filter((one) => one !== wish),
      })),
    saveStudy: (hours: Hours, reviews: boolean) =>
      degree.saveStudy({ ...degree.study, hours, reviews }, today),
  };
}

export type WeekControl = ReturnType<typeof useWeek>;
