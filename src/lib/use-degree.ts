import type { QuizSubject } from "@scholarkit/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import {
  readStudy,
  writeStudy,
  type StudySettings,
} from "@scholarkit/degree/study-hours";
import { isThesis, type ThesisCourse } from "@scholarkit/degree/thesis-plan";
import type { DegreeStore } from "./store";
import { addRows, type ImportRow } from "./syllabus";
import {
  holdersOf,
  coursePathFor,
  newCourse,
  readCourse,
  writeCourse,
  writeYear,
  YEAR_FILE,
  DEGREE_FILE,
  ITEM_KINDS,
  coursesOf,
  readDegree,
  writeDegree,
  type DegreeSettings,
  yearFolderFor,
  yearsOf,
  type Course,
  type CourseColor,
  type CoursePeriods,
  type Day,
  type Deadline,
  type NotesPageRef,
  type Scale,
  type Sitting,
  type Step,
  type Topic,
  type TrackerItem,
  type Year,
} from "./year";

export type SaveState = "saved" | "saving" | "failed";

/** A deadline as the dialog hands it over: no id yet for a new one. */
export type DeadlineDraft = Omit<Deadline, "id"> & { id?: string };

/** A tracker item as the dialog hands it over: no id yet for a new one. */
export type ItemDraft = Omit<TrackerItem, "id"> & { id?: string };

/** A topic as the dialog hands it over: no id yet for a new one. */
export type TopicDraft = Omit<Topic, "id"> & { id?: string };

/** Unticks the last ticked sitting that `is` says, as when what it worked on isn't done after all. */
function untick(
  sittings: Sitting[] | undefined,
  is: (sitting: Sitting) => boolean,
): Sitting[] | undefined {
  const last = sittings?.findLast((sitting) => sitting.done && is(sitting));
  return sittings?.map((sitting) =>
    sitting === last ? { ...sitting, done: false } : sitting,
  );
}

/** Undoes the last sitting of each step that was done and no longer is. */
const untickSteps = (
  sittings: Sitting[] | undefined,
  holder: string,
  before: Step[],
  after: Step[],
) =>
  before
    .filter(
      (step) => step.done && after.some((one) => one.text === step.text && !one.done),
    )
    .reduce(
      (left, step) =>
        untick(
          left,
          (one) =>
            one.kind === "step" &&
            one.deadline === holder &&
            one.of === step.text.trim(),
        ),
      sittings,
    );

/**
 * An open degree: its files as the store has them, its years, and the
 * changes the app makes to them. A change shows at once and is written to
 * the store after.
 */
export function useDegree(store: DegreeStore) {
  const [pages, setPages] = useState<Record<string, string> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("saved");
  const latest = useRef<Record<string, string>>({});

  useEffect(() => {
    let current = true;
    store.load().then(
      (loaded) => {
        if (!current) return;
        latest.current = loaded;
        setPages(loaded);
      },
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    const stopChanges = store.subscribe((next) => {
      latest.current = next;
      setPages(next);
    });
    const stopSaved = store.onSaved(() => setSave(store.saved() ? "saved" : "saving"));
    return () => {
      current = false;
      stopChanges();
      stopSaved();
    };
  }, [store]);

  const write = useCallback(
    (path: string, source: string | null) => {
      const next = { ...latest.current };
      if (source === null) delete next[path];
      else next[path] = source;
      latest.current = next;
      setPages(next);
      setSave("saving");
      void (source === null ? store.remove(path) : store.writePage(path, source)).then(
        () => setSave(store.saved() ? "saved" : "saving"),
        () => setSave("failed"),
      );
    },
    [store],
  );

  const years = useMemo(() => (pages ? yearsOf(pages) : []), [pages]);

  const courseAt = (path: string): Course | null => {
    const source = latest.current[path];
    return source === undefined ? null : readCourse(path, source);
  };
  const writeCourseFile = (course: Course) => write(course.path, writeCourse(course));
  const changeCourse = (path: string, change: (course: Course) => Course) => {
    const course = courseAt(path);
    if (course) writeCourseFile(change(course));
  };

  const actions = {
    /** A new year of the degree; its folder. */
    addYear: (year: Omit<Year, "folder">): string => {
      const folder = yearFolderFor(year.name, Object.keys(latest.current));
      write(`${folder}/${YEAR_FILE}`, writeYear(undefined, { ...year, folder }));
      return folder;
    },

    /**
     * Changes a year's name, days and periods. `renames` maps a period's old name to its new
     * one, so the courses that name it follow.
     */
    editYear: (year: Year, renames: Record<string, string> = {}) => {
      const path = `${year.folder}/${YEAR_FILE}`;
      write(path, writeYear(latest.current[path], year));
      const known = new Set(year.periods.map((period) => period.name));
      for (const file of Object.keys(latest.current)) {
        if (!file.startsWith(`${year.folder}/`) || file === path) continue;
        const course = courseAt(file);
        if (!course?.periods) continue;
        const from = renames[course.periods.from] ?? course.periods.from;
        const to = renames[course.periods.to] ?? course.periods.to;
        if (from === course.periods.from && to === course.periods.to) continue;
        writeCourseFile({
          ...course,
          periods: known.has(from) && known.has(to) ? { from, to } : null,
        });
      }
    },

    /** Deletes a year with its courses. */
    removeYear: (folder: string) => {
      for (const path of Object.keys(latest.current))
        if (path.startsWith(`${folder}/`)) write(path, null);
    },

    /** A new course of a year; its path. */
    addCourse: (
      folder: string,
      title: string,
      color: CourseColor,
      periods: CoursePeriods | null,
      subject: QuizSubject | null = null,
    ): string => {
      const path = coursePathFor(folder, title, Object.keys(latest.current));
      writeCourseFile({ ...newCourse(path, title.trim(), color, periods), subject });
      return path;
    },

    editCourse: (
      path: string,
      title: string,
      color: CourseColor,
      periods: CoursePeriods | null,
      subject: QuizSubject | null,
      /** Whether a course from a template follows its changes; left as it is when undefined. */
      updates?: boolean,
    ) =>
      changeCourse(path, (course) => ({
        ...course,
        title: title.trim(),
        color,
        periods,
        subject,
        template:
          course.template && updates !== undefined
            ? { ...course.template, updates }
            : course.template,
      })),

    /** Sets how a course is graded: its scale, pass mark, goal and credits. */
    gradeCourse: (
      path: string,
      grading: { scale: Scale; pass: string; goal: string; credits: number | null },
    ) => changeCourse(path, (course) => ({ ...course, ...grading })),

    removeCourse: (path: string) => write(path, null),

    /** Adds the ticked rows of an import to a course, and its credits where it has none. */
    importInto: (path: string, rows: ImportRow[], credits?: number | null) =>
      changeCourse(path, (course) => ({
        ...addRows(course, rows),
        credits: course.credits ?? credits ?? null,
      })),

    /**
     * Saves a deadline in a course: a new one when the draft has no id, or the one with that id,
     * moved here from `from` when it was in another course. Returns its id.
     */
    saveDeadline: (path: string, draft: DeadlineDraft, from = path): string | null => {
      if (from !== path && draft.id !== undefined)
        changeCourse(from, (old) => ({
          ...old,
          deadlines: old.deadlines.filter((deadline) => deadline.id !== draft.id),
        }));
      const course = courseAt(path);
      if (!course) return null;
      const added = from !== path || draft.id === undefined;
      const saved: Deadline = { ...draft, id: draft.id ?? draft.title };
      const deadlines = added
        ? [...course.deadlines, saved]
        : course.deadlines.map((deadline) =>
            deadline.id === draft.id ? { ...deadline, ...saved } : deadline,
          );
      writeCourseFile({ ...course, deadlines });
      // Read back, for the id the file gives it.
      const written = courseAt(path)?.deadlines ?? [];
      const index = added
        ? written.length - 1
        : course.deadlines.findIndex((deadline) => deadline.id === draft.id);
      return written[index]?.id ?? null;
    },

    removeDeadline: (path: string, id: string) =>
      changeCourse(path, (course) => ({
        ...course,
        deadlines: course.deadlines.filter((deadline) => deadline.id !== id),
      })),

    /** Changes one deadline in place, as ticking a step of its plan does. */
    changeDeadline: (
      path: string,
      id: string,
      change: (deadline: Deadline) => Deadline,
    ) =>
      changeCourse(path, (course) => {
        const before = course.deadlines.find((deadline) => deadline.id === id);
        if (!before) return course;
        const after = change(before);
        return {
          ...course,
          deadlines: course.deadlines.map((deadline) =>
            deadline === before ? after : deadline,
          ),
          sittings: untickSteps(course.sittings, id, before.steps, after.steps),
        };
      }),

    /** Changes a thesis: its chapters, its meetings or its plan. */
    changeThesis: (path: string, change: (course: ThesisCourse) => ThesisCourse) =>
      changeCourse(path, (course) => {
        if (!isThesis(course)) return course;
        const after = change(course);
        const steps = new Map(holdersOf(after).map((one) => [one.id, one.steps]));
        return {
          ...after,
          sittings: holdersOf(course).reduce(
            (sittings, one) =>
              untickSteps(sittings, one.id, one.steps, steps.get(one.id) ?? []),
            after.sittings,
          ),
        };
      }),

    /**
     * Saves tracker items in a course: new ones when a draft has no id, else the one with
     * that id, moved here from `from` when it was in another course.
     */
    saveItems: (path: string, drafts: ItemDraft[], from = path) => {
      const moving = new Set(
        drafts.flatMap((draft) =>
          draft.id !== undefined && from !== path ? [draft.id] : [],
        ),
      );
      if (moving.size > 0)
        changeCourse(from, (old) => ({
          ...old,
          items: old.items.filter((item) => !moving.has(item.id)),
        }));
      changeCourse(path, (course) => {
        let items = [...course.items];
        for (const draft of drafts) {
          const saved: TrackerItem = { ...draft, id: draft.id ?? draft.title };
          const at =
            draft.id === undefined || moving.has(draft.id)
              ? -1
              : items.findIndex((item) => item.id === draft.id);
          if (at < 0) items = [...items, saved];
          // The form knows nothing of the template or the platform an item came from.
          else items[at] = { ...items[at], ...saved };
        }
        return { ...course, items };
      });
    },

    removeItem: (path: string, id: string) =>
      changeCourse(path, (course) => ({
        ...course,
        items: course.items.filter((item) => item.id !== id),
      })),

    /** Changes one item in place, as ticking it off does. */
    changeItem: (
      path: string,
      id: string,
      change: (item: TrackerItem) => TrackerItem,
    ) =>
      changeCourse(path, (course) => {
        const before = course.items.find((item) => item.id === id);
        if (!before) return course;
        const after = change(before);
        return {
          ...course,
          items: course.items.map((item) => (item === before ? after : item)),
          sittings:
            before.done !== null && after.done === null
              ? untick(
                  course.sittings,
                  (one) => (ITEM_KINDS as string[]).includes(one.kind) && one.of === id,
                )
              : course.sittings,
        };
      }),

    /** Changes a course in place, as planning a week does. */
    changeCourse,

    /** Take notes: the course's notes project, and the lecture's page in it. */
    linkNotes: (path: string, id: string, project: string, page: NotesPageRef) =>
      changeCourse(path, (course) => ({
        ...course,
        notes: project,
        items: course.items.map((item) => (item.id === id ? { ...item, page } : item)),
      })),

    /** Moves items, by course and id, to another day. */
    moveItems: (items: Array<{ path: string; id: string }>, day: Day) => {
      const byCourse = new Map<string, Set<string>>();
      for (const { path, id } of items)
        byCourse.set(path, (byCourse.get(path) ?? new Set()).add(id));
      for (const [path, ids] of byCourse)
        changeCourse(path, (course) => ({
          ...course,
          items: course.items.map((item) =>
            ids.has(item.id) ? { ...item, on: day } : item,
          ),
        }));
    },

    /** Saves a topic in a course: a new one when the draft has no id. Returns its id. */
    saveTopic: (path: string, draft: TopicDraft): string | null => {
      const course = courseAt(path);
      if (!course) return null;
      const saved: Topic = { ...draft, id: draft.id ?? draft.title };
      const added = draft.id === undefined;
      writeCourseFile({
        ...course,
        topics: added
          ? [...course.topics, saved]
          : course.topics.map((topic) => (topic.id === draft.id ? saved : topic)),
      });
      // Read back, for the id the file gives it.
      const written = courseAt(path)?.topics ?? [];
      const index = added
        ? written.length - 1
        : course.topics.findIndex((topic) => topic.id === draft.id);
      return written[index]?.id ?? null;
    },

    removeTopic: (path: string, id: string) =>
      changeCourse(path, (course) => ({
        ...course,
        topics: course.topics.filter((topic) => topic.id !== id),
      })),

    /** Changes one topic in place, as a new check does. */
    changeTopic: (path: string, id: string, change: (topic: Topic) => Topic) =>
      changeCourse(path, (course) => ({
        ...course,
        topics: course.topics.map((topic) => (topic.id === id ? change(topic) : topic)),
      })),
  };

  const settings = useMemo(() => readDegree(pages?.[DEGREE_FILE]), [pages]);
  const study = useMemo(() => readStudy(pages?.[DEGREE_FILE]), [pages]);

  const platform = {
    /** The learning platform's calendar link, and the labels that are no course. */
    settings,
    saveSettings: (next: DegreeSettings) =>
      write(DEGREE_FILE, writeDegree(latest.current[DEGREE_FILE], next)),
    /** The hours someone can study, for the week plan. */
    study,
    saveStudy: (next: StudySettings, today: Day) =>
      write(DEGREE_FILE, writeStudy(latest.current[DEGREE_FILE], next, today)),
    /** Every course of every year, as the files are now. */
    allCourses: (): Course[] =>
      yearsOf(latest.current).flatMap((year) => coursesOf(latest.current, year.folder)),
    /** Writes courses a sync changed. */
    putCourses: (list: Iterable<Course>) => {
      for (const course of list) writeCourseFile(course);
    },
    /** Writes whole files, as adding a template makes them: new years and courses. */
    putPages: (files: Record<string, string>) => {
      for (const [path, source] of Object.entries(files)) write(path, source);
    },
  };

  return { pages, problem, save, years, ...actions, ...platform };
}

export type OpenDegree = ReturnType<typeof useDegree>;
