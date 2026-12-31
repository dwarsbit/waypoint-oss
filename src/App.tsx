import type { PhonePushControl } from "@/lib/phone-push";
import { TabViews, haptic, toast, useBack } from "@scholarkit/mobile";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  BookPlus,
  BookText,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Crosshair,
  FileUp,
  GraduationCap,
  LayoutTemplate,
  LibraryBig,
  ListChecks,
  MonitorSmartphone,
  PanelLeft,
  Pencil,
  Plus,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import {
  dismissTask,
  DownloadApps,
  samePlace,
  setOpenProject,
  taskResult,
  TaskTray,
  type TaskInfo,
  type TaskPlace,
} from "@scholarkit/account-menu";
import type { SendTurn } from "@scholarkit/assistant";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import {
  BUTTON,
  Dialog,
  HEADER_BUTTON,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { HelpButton } from "@scholarkit/editor/components/HelpButton";
import { cn } from "@scholarkit/editor/lib/cn";
import { useFaded } from "@scholarkit/editor/lib/fade";
import { useGrowthGoal } from "@scholarkit/editor/lib/activation";
import { dragWindow, shortcut } from "@scholarkit/editor/lib/platform";
import { formatNumber, msg, t, tn } from "@scholarkit/i18n";
import { openContextMenu } from "@scholarkit/menu";
import { AuditView } from "@/components/AuditView";
import { DeadlineDialog } from "@/components/DeadlineDialog";
import { DeadlinePanel } from "@/components/DeadlinePanel";
import { DeadlinesView, keyOf, type DeadlineFilter } from "@/components/DeadlinesView";
import { GradesPanel, GradesView } from "@/components/GradesView";
import { GradingDialog } from "@/components/GradingDialog";
import { InternshipDialog } from "@/components/InternshipDialog";
import {
  CourseDialog,
  Segments,
  YearDialog,
  YearFields,
  type PeriodRow,
} from "@/components/Forms";
import { ImportDialog } from "@/components/ImportDialog";
import { planFound, type StartWork } from "@/lib/plan";
import { guideFound, guideTask, type FoundSyllabus } from "@/lib/read-guide";
import { ItemDialog } from "@/components/ItemDialog";
import { LinkNotes } from "@/components/LectureNotes";
import { itemKey, SlippedBanner } from "@/components/ItemParts";
import { Mark } from "@/components/Mark";
import { PlanNotice } from "@/components/PlanNotice";
import { ThesisAsk } from "@/components/ThesisAsk";
import { WeekAsk } from "@/components/WeekAsk";
import { StudyHoursDialog, WeekOffer } from "@/components/WeekParts";
import { WeekView } from "@/components/WeekView";
import {
  BehindOffer,
  lateKeyOf,
  ThesisView,
  type ThesisOpen,
} from "@/components/ThesisView";
import { firstDays, PlanAgainDialog, ThesisDialog } from "@/components/ThesisDialogs";
import { MeetingDialog, ThesisPanel } from "@/components/ThesisPanel";
import {
  addMeetings,
  isHandedIn,
  meetingsOf,
  lateIn,
  planAgain,
  setUpThesis,
  thesesIn,
  withMeeting,
  type DatedMeeting,
} from "@/lib/thesis";
import { PhoneLayout } from "@/components/PhoneLayout";
import { PlanDialog } from "@/components/PlanDialog";
import { PrimerMark } from "@/components/PrimerMark";
import type { OpenInPrimer } from "@/lib/primer";
import { ReadingsDialog, unlinkedReadings } from "@/components/ReadingsDialog";
import { ScoreDialog, TopicDialog } from "@/components/TopicDialog";
import { gapText, TopicPanel } from "@/components/TopicPanel";
import { TodayView, todaySummary } from "@/components/TodayView";
import { DeadlinesPhone } from "@/components/phone/DeadlinesPhone";
import { TodayPhone } from "@/components/phone/TodayPhone";
import { ThesisSheet } from "@/components/phone/ThesisPhone";
import { TrackerPhone } from "@/components/phone/TrackerPhone";
import { HoursSheet, WeekSheet } from "@/components/phone/WeekPhone";
import { AuditPhone } from "@/components/phone/AuditPhone";
import { QuickAdd, type AddWhat } from "@/components/phone/QuickAdd";
import { TrackerView, type Grouping } from "@/components/TrackerView";
import { SettingsDialog, type WaypointMemory } from "@/components/SettingsDialog";
import {
  PublishChangesDialog,
  PublishTemplateDialog,
} from "@/components/TemplateDialogs";
import { AddTemplateDialog, TemplateBanner } from "@/components/AddTemplate";
import { templateOfCourse } from "@/lib/templates";
import { useTemplateFollow } from "@/lib/use-templates";
import {
  markTemplateSeen,
  templateAddress,
  unseenTemplateChanges,
} from "@scholarkit/degree/template";
import { creditsOf, standingOf } from "@/lib/grades";
import { confidenceOf, gapSteps, nextExam, roomyDays, weakSpots } from "@/lib/audit";
import { courseColor, dayRange, duration, longDay } from "@/lib/labels";
import { saveBeforeSwitch } from "@/lib/languages";
import { whenSaved, type DegreeStore } from "@/lib/store";
import {
  inWeek,
  itemsOf,
  roomiestDay,
  slipped,
  toggleDone,
  type DatedItem,
} from "@/lib/tracker";
import { theme } from "@/lib/theme";
import { BinderStates, refKey, useBinderStates } from "@/lib/binder-links";
import { DocumentStates, newWords, useDocumentStates } from "@/lib/documents";
import { useBinderWriter } from "@/lib/binder-writes";
import type {
  FeedControl,
  TemplateControl,
  TemplateSource,
  WeekEmailControl,
} from "@/lib/server";
import type {
  WaypointTemplate,
  WaypointTemplatesResponse,
} from "@scholarkit/contracts";
import { useDegree, type OpenDegree } from "@/lib/use-degree";
import { countPlanned, useWeek, type PlanInput } from "@/lib/use-week";
import {
  keyOf as workKey,
  missedIn,
  plannedIn,
  type Planned,
  type Work,
} from "@/lib/week-plan";
import { usePlatformSync, type CalendarFetcher } from "@/lib/use-platform";
import { useReminders, type Notifier, type Scheduler } from "@/lib/use-reminders";
import { markSeen, platformName } from "@/lib/platform";
import { CoursesStep } from "@/components/Setup";
import { PhoneCourses } from "@/components/phone/PhoneSetup";
import { SetupNextCard } from "@/components/SetupNext";
import {
  courseFiles,
  readSetupNext,
  writeSetupNext,
  type SetUpCourses,
} from "@/lib/setup";
import { PlacementDialog, PlatformBanner, PlatformName } from "@/components/Platform";
import {
  addDays,
  coursesOf,
  currentPeriod,
  currentYear,
  dayOf,
  deadlinesOf,
  holderOf,
  mondayOf,
  periodOn,
  runsIn,
  weekOf,
  weeksIn,
  type Course,
  type CoursePeriods,
  type Day,
  type ItemKind,
  type Span,
  type Year,
  type Topic,
  type DatedDeadline,
  type Step,
} from "@/lib/year";

/** Waypoint's views of a year. The phone, with five tabs, opens the week from Today. */
export type View =
  "today" | "week" | "thesis" | "deadlines" | "tracker" | "audit" | "grades";

const ICON = "size-3.5";

/** Each view's name and icon; the thesis has one while the year has a thesis. */
function views(
  phone: boolean,
  thesis: boolean,
): { id: View; label: string; icon: LucideIcon }[] {
  return [
    { id: "today", label: t("Today"), icon: Sun },
    ...(phone ? [] : [{ id: "week" as const, label: t("Week"), icon: CalendarDays }]),
    ...(thesis && !phone
      ? [{ id: "thesis" as const, label: t("Thesis"), icon: BookText }]
      : []),
    { id: "deadlines", label: t("Deadlines"), icon: CalendarClock },
    { id: "tracker", label: t("Tracker"), icon: ListChecks },
    { id: "audit", label: t("Audit"), icon: Crosshair },
    { id: "grades", label: t("Grades"), icon: GraduationCap },
  ];
}

/** "Saved in your account" and the like, for the foot of the sidebar. */
function saveLine(place: DegreeStore["place"], save: OpenDegree["save"]) {
  if (save === "failed")
    return { text: t("Not saved. Check your connection."), warn: true };
  if (save === "saving") return { text: t("Saving…") };
  return {
    text:
      place === "account"
        ? t("Saved in your account")
        : place === "disk"
          ? t("Saved on this computer")
          : t("Kept in this browser"),
  };
}

/** What Add to curriculum adds: each is a dialog of its own, with the others a click away. */
type CurriculumKind = "course" | "thesis" | "internship";
const CURRICULUM_KINDS: Array<{ id: CurriculumKind; label: string; icon: LucideIcon }> =
  [
    { id: "course", label: msg("Course"), icon: LibraryBig },
    { id: "thesis", label: msg("Thesis"), icon: BookText },
    { id: "internship", label: msg("Internship"), icon: BriefcaseBusiness },
  ];

type OpenDialog =
  | { kind: "deadline"; course: string; id?: string }
  | {
      kind: "item";
      course: string;
      id?: string;
      day: Day;
      itemKind?: ItemKind;
    }
  | { kind: "remove-item"; course: string; id: string }
  | { kind: "topic"; course: string; id?: string }
  | { kind: "remove-topic"; course: string; id: string }
  | { kind: "score"; course: string; id: string }
  // `adding` shows what Add to curriculum adds, over the form: a course, a thesis or an internship.
  | { kind: "course"; path?: string; adding?: boolean }
  // Planning a thesis: a course's, or a new one without a path.
  | { kind: "thesis"; path?: string; adding?: boolean }
  // An internship: a course's, or a new one without a path.
  | { kind: "internship"; path?: string; adding?: boolean }
  // The phone's sheet with the thesis.
  | { kind: "your-thesis" }
  | { kind: "remove-thesis"; path: string }
  | { kind: "thesis-again"; path: string }
  | { kind: "meeting"; path: string }
  | { kind: "grading"; path: string }
  | { kind: "readings"; course: string }
  | { kind: "year"; folder?: string }
  | { kind: "remove-deadline"; course: string; id: string }
  | { kind: "remove-course"; path: string }
  | { kind: "remove-year"; folder: string }
  // `found` is what the assistant read in a guide, to check, by the work that read it.
  | { kind: "import"; found?: FoundSyllabus; task?: string }
  // Where are your courses?, for a study plan that has none yet.
  | { kind: "setup" }
  // `back` returns to the phone's week. `steps` are drafted, to check, by the work that did it.
  | {
      kind: "plan";
      course: string;
      id: string;
      back?: boolean;
      steps?: Step[];
      task?: string;
    }
  | { kind: "settings"; section?: string }
  // The study hours; `plan` is the week to plan once they are set, `back` returns to the week.
  | { kind: "study-hours"; plan?: Day; back?: boolean }
  // The week, on the phone.
  | { kind: "week" }
  | { kind: "publish-template"; course: string }
  | { kind: "template-changes"; id: string }
  | { kind: "add-template"; address?: string }
  | { kind: "quick-add"; what: AddWhat; course: string; day: Day };

/**
 * A degree in Waypoint: the sidebar with the year, its period and week, the
 * views and the courses, and the view on the page next to it: Today,
 * Deadlines, Tracker, Audit and Grades.
 */
/** The study plan of a store without an account or a folder, such as the sample. */
const HERE: TaskPlace = { device: "here" };

/** Waypoint's first real step (activation, for Insights): a course with this many deadlines. */
const ACTIVATION_DEADLINES = 3;

export default function App({
  store,
  name,
  switcher,
  account,
  accountSettings,
  ask,
  work,
  place = HERE,
  openPage,
  practice,
  calendar,
  feed,
  week: weekEmail,
  templates,
  openCourse,
  project,
  plan,
  templateSource,
  openTemplate,
  notify,
  schedule,
  memory,
  onPlans,
  sync,
  phonePush,
  today: fixedToday,
  year: openYear,
  phone,
  onActivated,
}: {
  store: DegreeStore;
  /** Waypoint's first real step, signed in: a course with ACTIVATION_DEADLINES deadlines. */
  onActivated?: () => void;
  /** The degree's name. */
  name: string;
  /** The app's icon with the list of Scholarkit's apps, at the top left; the plain icon without it. */
  switcher?: ReactNode;
  /** The avatar at the end of the header, or Sign in. None in the demo. */
  account?: ReactNode;
  /** The Account section of the settings. None in the demo. */
  accountSettings?: ReactNode;
  /** Our model, for planning a week and a thesis. None in the demo. */
  ask?: SendTurn;
  /**
   * Starts work in the background: reading a syllabus, and a deadline's work-back plan. None in
   * the demo, which imports calendars only.
   */
  work?: StartWork;
  /** Where the list of work in the background has this study plan, in every app. */
  place?: TaskPlace;
  /** Opens another page of Scholarkit, outside this app; without it, a new tab. */
  openPage?: (path: string) => void;
  /**
   * Opens a topic in Primer, where it is practiced: for a degree in the account. None in the
   * demo, or on the desktop while the degree doesn't sync.
   */
  practice?: OpenInPrimer;
  /** Our server, for the learning platform's calendar. None in the demo. */
  calendar?: CalendarFetcher;
  /** The degree's calendar feed: only for a degree in the account. */
  feed?: FeedControl;
  /** The degree's Monday email: only for a degree in the account. */
  week?: WeekEmailControl;
  /** Templates the teacher publishes from this study plan: only for one in the account. */
  templates?: TemplateControl;
  /** Opens a course in Courses, where its students are. */
  openCourse?: (id: string) => void;
  /** The study plan's project in the account, which its templates are made from. */
  project?: string;
  /** What this device knows the study plan by, its id or folder: for what is next after setting up. */
  plan?: string;
  /** Our server, for templates students add and follow. None in the demo without a server. */
  templateSource?: TemplateSource;
  /** A template's address to add at once, as its page's Add to my study plan link gives it. */
  openTemplate?: string;
  /** Shows a reminder: the desktop app's notifications. None in the browser. */
  notify?: Notifier;
  /** Sets the coming reminders with the system: the phone app's, so they come while it is closed. */
  schedule?: Scheduler;
  /** The assistant's memory: with the account. None in the demo. */
  memory?: WaypointMemory;
  /** Opens the plans of the account, where Free meets a Plus feature. None in the demo. */
  onPlans?: () => void;
  /** The switch for syncing this computer's degrees with the account: the desktop app's. */
  sync?: { on: boolean; set: (on: boolean) => void };
  /** The Monday push on this phone, in Settings: the phone app's. */
  phonePush?: PhonePushControl;
  /** The day it is; the computer's today by default. */
  today?: Day;
  /** The folder of the year to open on, as the Scholarkit home links it; today's year otherwise. */
  year?: string;
  /** The phone app's layout: tabs at the foot, the degree and year at the top. */
  phone?: {
    onDegrees: () => void;
    /** Changes wait on the phone until it is back online. */
    offline?: boolean;
    /** Buttons pressed on reminders, such as Mark done: returns the function that stops it. */
    presses?: (handler: (press: { action: string; key: string }) => void) => () => void;
  };
}) {
  const degree = useDegree(store);
  // Activation: the most deadlines one course has, once the degree is open.
  const mostDeadlines = useMemo(
    () =>
      degree.pages === null
        ? null
        : Math.max(0, ...degree.allCourses().map((course) => course.deadlines.length)),
    // allCourses reads the pages these are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [degree.pages],
  );
  useGrowthGoal(mostDeadlines, ACTIVATION_DEADLINES, onActivated);
  const today = fixedToday ?? dayOf(new Date());
  // What happens in the open study plan shows in it: its notifications get no card here.
  const accountProject = place.project ?? null;
  useEffect(() => {
    setOpenProject(accountProject);
    return () => setOpenProject(null);
  }, [accountProject]);
  const platform = usePlatformSync(degree, calendar, fixedToday);
  const reminders = useReminders(degree.allCourses, notify, schedule);
  // Asked once a session: Later leaves the events out until Waypoint opens again.
  const [placeLater, setPlaceLater] = useState(false);
  // What is next in a study plan that was just made. It is asked once; after that, the card
  // with what is left stays until it is closed.
  const [setupNext, setSetupNext] = useState(() => readSetupNext(plan));
  useEffect(() => {
    if (setupNext) writeSetupNext(plan, "left");
  }, [plan, setupNext]);
  const closeSetup = () => {
    setSetupNext(null);
    writeSetupNext(plan, null);
  };
  const [view, setView] = useState<View>(setupNext ? "deadlines" : "today");
  // The Monday of the week the tracker shows; null for this week.
  const [trackerWeek, setTrackerWeek] = useState<Day | null>(null);
  const [grouping, setGrouping] = useState<Grouping>("kind");
  const [dismissed, setDismissed] = useState(() => readNotNow(DISMISSED));
  const [weekNotNow, setWeekNotNow] = useState(() => readNotNow(WEEK_NOT_NOW));
  const [navOpen, setNavOpen] = useState(false);
  const [chosenYear, setChosenYear] = useState<string | null>(openYear ?? null);
  // The period the strip shows, by name; "" for the whole year; null for today's.
  const [chosenScope, setChosenScope] = useState<string | null>(null);
  const [filter, setFilter] = useState<DeadlineFilter>({
    kind: null,
    course: null,
    showDone: false,
  });
  const [selected, setSelected] = useState<string | null>(null);
  // The course the audit shows, by path; null for the one the sidebar filters on, or the first.
  const [auditCourse, setAuditCourse] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<string | null>(null);
  // The course open beside the grades, by path.
  const [gradesCourse, setGradesCourse] = useState<string | null>(null);
  // The thesis shown, by path, when the year has more than one, and what is open beside it.
  const [thesisPath, setThesisPath] = useState<string | null>(null);
  const [thesisOpen, setThesisOpen] = useState<ThesisOpen | null>(null);
  const [thesisNotNow, setThesisNotNow] = useState(() => readNotNow(THESIS_NOT_NOW));
  const [dialog, setDialog] = useState<OpenDialog | null>(
    openTemplate
      ? { kind: "add-template", address: openTemplate }
      : setupNext === "courses"
        ? { kind: "setup" }
        : setupNext === "import"
          ? { kind: "import" }
          : setupNext === "template"
            ? { kind: "add-template" }
            : null,
  );
  const follow = useTemplateFollow(degree, templateSource);
  // The teacher's templates, to offer Publish changes on a course that is in one.
  const [myTemplates, setMyTemplates] = useState<WaypointTemplate[]>([]);
  // The courses students are in, to open one from the course it follows.
  const [taught, setTaught] = useState<WaypointTemplatesResponse["courses"]>([]);
  const [templatesAsked, setTemplatesAsked] = useState(0);
  useEffect(() => {
    if (!templates) return;
    let current = true;
    templates.list().then(
      (loaded) => {
        if (!current) return;
        setMyTemplates(loaded.templates);
        setTaught(loaded.courses);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [templates, templatesAsked]);

  const year =
    degree.years.find((one) => one.folder === chosenYear) ??
    currentYear(degree.years, today);
  const courses = useMemo(
    () => (year && degree.pages ? coursesOf(degree.pages, year.folder) : []),
    [degree.pages, year],
  );
  // The year's thesis, also one that started in the year before.
  const theses = useMemo(
    () => (year && degree.pages ? thesesIn(degree.allCourses(), year) : []),
    // allCourses reads the pages these are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [degree.pages, year],
  );
  const thesis =
    theses.find((course) => course.path === thesisPath) ?? theses[0] ?? null;
  // The week also plans a thesis of the year before.
  const weekCourses = useMemo(
    () => [
      ...courses,
      ...theses.filter((one) => courses.every((course) => course.path !== one.path)),
    ],
    [courses, theses],
  );
  const all = useMemo(() => deadlinesOf(courses), [courses]);
  // Today and the week also have those, and the meetings, of a thesis of the year before.
  const weekDeadlines = useMemo(() => deadlinesOf(weekCourses), [weekCourses]);
  const meetings = useMemo(() => meetingsOf(theses), [theses]);
  const standings = useMemo(
    () => new Map(courses.map((course) => [course.path, standingOf(course)])),
    [courses],
  );
  const yearCredits = useMemo(() => creditsOf(courses), [courses]);
  const graded = courses.find((course) => course.path === gradesCourse) ?? null;
  const { states: binderStates, patch: patchBinder } = useBinderStates(courses);
  const binderWriter = useBinderWriter();
  // Courses with readings that could go to Binder, once someone is signed in.
  const toBinder = binderWriter
    ? courses.filter((course) => unlinkedReadings(course).length > 0)
    : [];
  // A reading that becomes Processed in Binder is done here. Only the change counts, so a
  // reading ticked off here again stays so until Binder changes it.
  const seen = useRef(new Map<string, string | undefined>());
  useEffect(() => {
    for (const course of courses)
      for (const item of course.items) {
        if (item.kind !== "reading" || !item.binder) continue;
        const key = refKey(item.binder);
        const state = binderStates.get(key);
        if (!state) continue;
        const status = state.work?.status;
        const before = seen.current.get(key);
        seen.current.set(key, status);
        if (status === "processed" && before !== "processed" && !item.done)
          degree.changeItem(course.path, item.id, (current) => ({
            ...current,
            done: today,
          }));
      }
  }, [binderStates, courses, degree, today]);
  // A deadline not started is in progress once its document has words.
  const documentStates = useDocumentStates(weekCourses);
  // What is written in a chapter's page counts by itself.
  const changeThesis = degree.changeThesis;
  useEffect(() => {
    for (const { path, words } of newWords(weekCourses, documentStates))
      changeThesis(path, (now) => ({
        ...now,
        thesis: {
          ...now.thesis,
          chapters: now.thesis.chapters.map((one) => ({
            ...one,
            written: words.get(one.id) ?? one.written,
          })),
        },
      }));
  }, [weekCourses, documentStates, changeThesis]);
  useEffect(() => {
    for (const course of courses)
      for (const deadline of course.deadlines) {
        const state =
          deadline.document && documentStates.get(deadline.document.project);
        if (
          deadline.status === "not-started" &&
          state?.state === "found" &&
          state.words > 0
        )
          degree.changeDeadline(course.path, deadline.id, (current) =>
            current.status === "not-started"
              ? { ...current, status: "in-progress" }
              : current,
          );
      }
  }, [documentStates, courses, degree]);
  const items = useMemo(() => itemsOf(courses), [courses]);
  const thisMonday = mondayOf(today);
  const shownMonday = trackerWeek ?? thisMonday;
  const week = useWeek({
    degree,
    courses: weekCourses,
    year,
    today,
    onToggleItem: (entry) => latestToggle.current(entry),
  });
  // What slipped and has a day in the week plan again isn't late anymore.
  const planned = new Set(
    week.planned.flatMap((one) =>
      !one.sitting.done && one.sitting.day >= today ? [one.key] : [],
    ),
  );
  const late = year
    ? slipped(items, today, year.starts).filter(
        ({ course, item }) =>
          !planned.has(workKey(course, { kind: item.kind, of: item.id, deadline: "" })),
      )
    : [];
  const lateKey = late.map(itemKey).join("\n");
  const moveTo = roomiestDay(items, today);
  const period = year
    ? (year.periods.find((one) => one.name === chosenScope) ??
      (chosenScope === "" ? null : currentPeriod(year, today)))
    : null;
  const span: Span | null = period ?? year;
  const selectedEntry = all.find((entry) => keyOf(entry) === selected) ?? null;

  const allViews = views(Boolean(phone), thesis !== null);
  const shown = allViews.find((entry) => entry.id === view) ?? allViews[0];
  const soon = all.filter(
    (entry) =>
      entry.deadline.status !== "handed-in" && entry.deadline.due <= addDays(today, 14),
  ).length;
  const openThisWeek = inWeek(items, thisMonday).filter(
    (entry) => entry.item.done === null,
  ).length;

  // The course a new deadline goes to: the one filtered on, else the first that runs now.
  const courseForNew = () =>
    filter.course ??
    (year &&
      (courses.find((course) => runsIn(course, year, { starts: today, ends: today }))
        ?.path ??
        courses[0]?.path)) ??
    null;
  const addDeadline = () => {
    const course = courseForNew();
    setDialog(course ? { kind: "deadline", course } : { kind: "course" });
  };
  /** A new reading, exercise or lecture: today, or the first day of the week the tracker shows. */
  const addItem = () => {
    const course = courseForNew();
    const monday =
      view === "tracker" ? trackerWeek : view === "week" ? week.monday : null;
    const day = monday !== null && monday !== thisMonday ? monday : today;
    // Without a course there is nothing to add it to yet: the first course comes first.
    setDialog(
      course ? { kind: "item", course, day } : { kind: "course", adding: true },
    );
  };
  /**
   * What Add to curriculum adds, over its form: a course, a thesis or an internship. No
   * thesis once one is planned, which is in the list then.
   */
  const addKinds = (active: CurriculumKind) =>
    dialog && "adding" in dialog && dialog.adding ? (
      <Segments
        label={t("Kind")}
        className="mt-3"
        chosen={active}
        onChoose={(kind) => setDialog({ kind, adding: true })}
        options={CURRICULUM_KINDS.filter(
          (one) => one.id !== "thesis" || theses.length === 0,
        ).map((one) => ({ ...one, label: t(one.label) }))}
      />
    ) : undefined;
  /** Changes a course: an internship in its own form. */
  const editCourse = (path: string) =>
    setDialog({
      kind: courses.find((course) => course.path === path)?.internship
        ? "internship"
        : "course",
      path,
    });
  const spots = weakSpots(
    filter.course === null
      ? courses
      : courses.filter((course) => course.path === filter.course),
    today,
  );
  // The audit opens on the course chosen, else the one filtered on, the one with the weakest
  // spot, the first with topics, or the one a new deadline would go to.
  const audited =
    courses.find((course) => course.path === auditCourse) ??
    courses.find((course) => course.path === filter.course) ??
    spots[0]?.course ??
    courses.find((course) => course.topics.length > 0) ??
    courses.find((course) => course.path === courseForNew()) ??
    null;
  const exam = audited ? nextExam(audited, today) : null;
  const topic = audited?.topics.find((one) => one.id === topicId) ?? null;
  // On the phone, Android's Back button closes what is open over the view: a dialog first, then
  // the audit's topic.
  useBack(
    // Adding courses has steps of its own to go back through.
    Boolean(phone) && dialog !== null && dialog.kind !== "setup",
    () => setDialog(null),
    true,
  );
  useBack(Boolean(phone) && view === "audit" && topic !== null, () => setTopicId(null));
  const addTopic = () =>
    setDialog(audited ? { kind: "topic", course: audited.path } : { kind: "course" });
  /** Practice in Primer: the open topic, or else the weakest the next exam covers. */
  const practiceTopic =
    topic ??
    (audited
      ? ([...audited.topics]
          .filter((one) => !exam || !one.for.trim() || one.for === exam.title)
          .sort((a, b) => {
            const sure = (one: typeof a) => {
              const confidence = confidenceOf(one);
              return confidence.rating === null ? 0.71 : confidence.value;
            };
            return sure(a) - sure(b);
          })[0] ?? null)
      : null);

  const addMeeting = () => {
    if (thesis) setDialog({ kind: "meeting", path: thesis.path });
  };
  /** What Add (Cmd/Ctrl + N) adds in this view. */
  const add =
    view === "deadlines" || view === "grades"
      ? addDeadline
      : view === "audit"
        ? addTopic
        : view === "thesis" && thesis
          ? addMeeting
          : addItem;
  const addLabel =
    view === "deadlines" || view === "grades"
      ? t("Add deadline")
      : view === "audit"
        ? t("Add topic")
        : view === "thesis" && thesis
          ? t("Add meeting")
          : t("Add to tracker");

  /** On the phone, + opens Quick add, on what the view shows: the audit adds a topic. */
  const phoneAdd = () => {
    if (view === "audit") return addTopic();
    const course = courseForNew();
    if (!course) return setDialog({ kind: "course" });
    setDialog({
      kind: "quick-add",
      what: view === "tracker" ? "reading" : "deadline",
      course,
      day:
        view === "tracker" && trackerWeek !== null && trackerWeek !== thisMonday
          ? trackerWeek
          : today,
    });
  };

  // Mark done on a deadline's reminder: handed in, once the degree is open.
  const presses = phone?.presses;
  const opened = degree.pages !== null;
  const latestDegree = useRef(degree);
  useEffect(() => {
    latestDegree.current = degree;
  });
  useEffect(() => {
    if (!presses || !opened) return;
    return presses(({ action, key }) => {
      const [kind, path, id] = key.split("\n");
      if (action !== "done" || kind !== "deadline" || !path || !id) return;
      latestDegree.current.changeDeadline(path, id, (current) => ({
        ...current,
        status: "handed-in",
      }));
    });
  }, [presses, opened]);

  const toggleItem = (entry: DatedItem) => {
    degree.changeItem(entry.course.path, entry.item.id, (item) =>
      toggleDone(item, today),
    );
    // On the phone a done one leaves the list: the message says so, and brings it back.
    if (phone && entry.item.done === null)
      toast(t("Marked as done"), {
        undo: () =>
          latestToggle.current({ ...entry, item: { ...entry.item, done: today } }),
      });
    // A linked reading done here is Processed in Binder; ticked off again, it is To read.
    const ref = entry.item.kind === "reading" ? entry.item.binder : null;
    if (!ref || !binderWriter) return;
    const was = binderStates.get(refKey(ref))?.work?.status;
    const status =
      entry.item.done === null ? "processed" : was === "processed" ? "to-read" : null;
    if (!status) return;
    seen.current.set(refKey(ref), status);
    patchBinder(ref, status);
    binderWriter
      .setStatus([{ binder: ref.binder, item: ref.item, status }])
      .catch(() => {
        // Offline or signed out: Binder keeps its status, and the next check shows it.
      });
  };
  /** Hands a deadline in from Today on the phone; the message takes it back. */
  const handIn = (entry: DatedDeadline) => {
    const { path } = entry.course;
    const { id, status } = entry.deadline;
    degree.changeDeadline(path, id, (current) => ({ ...current, status: "handed-in" }));
    haptic("success");
    toast(t("Marked as handed in"), {
      undo: () =>
        latestDegree.current.changeDeadline(path, id, (current) => ({
          ...current,
          status,
        })),
    });
  };
  // The newest one, for the message's Undo: it knows what Binder was told meanwhile.
  const latestToggle = useRef(toggleItem);
  useEffect(() => {
    latestToggle.current = toggleItem;
  });
  /** A reading, exercise or lecture's right-click menu, on Today and in the tracker. */
  const itemMenu = (event: React.MouseEvent, entry: DatedItem) => {
    const { course, item } = entry;
    const tomorrow = addDays(today, 1);
    openContextMenu(event, [
      {
        label: item.done === null ? t("Mark as done") : t("Mark as not done"),
        onSelect: () => toggleItem(entry),
      },
      { label: t("Edit…"), onSelect: () => openItem(entry) },
      {
        label: t("Move to tomorrow"),
        disabled: item.on === tomorrow,
        onSelect: () =>
          degree.moveItems([{ path: course.path, id: item.id }], tomorrow),
      },
      "separator",
      {
        label: t("Delete…"),
        destructive: true,
        onSelect: () =>
          setDialog({ kind: "remove-item", course: course.path, id: item.id }),
      },
    ]);
  };
  /** A course's right-click menu in the sidebar. */
  const courseMenu = (event: React.MouseEvent, course: Course) => {
    const path = course.path;
    // The newest, when last year's students followed it too.
    const inCourses = taught.find(
      (one) => one.project === project && one.path === path,
    );
    openContextMenu(event, [
      {
        label: t("Add to tracker…"),
        onSelect: () => setDialog({ kind: "item", course: path, day: today }),
      },
      {
        label: t("Add deadline…"),
        onSelect: () => setDialog({ kind: "deadline", course: path }),
      },
      {
        label: t("Add topic…"),
        onSelect: () => setDialog({ kind: "topic", course: path }),
      },
      ...(binderWriter && unlinkedReadings(course).length > 0
        ? [
            {
              label: t("Add readings to a binder…"),
              onSelect: () => setDialog({ kind: "readings", course: path }),
            },
          ]
        : []),
      "separator",
      ...(inCourses && openCourse
        ? [{ label: t("Open in Courses"), onSelect: () => openCourse(inCourses.id) }]
        : []),
      ...(course.internship
        ? []
        : [
            {
              label: course.thesis
                ? t("Change the thesis plan…")
                : t("Plan as a thesis…"),
              onSelect: () => setDialog({ kind: "thesis", path }),
            },
          ]),
      {
        label: course.internship ? t("Edit internship…") : t("Edit course…"),
        onSelect: () => editCourse(path),
      },
      {
        label: t("Delete course…"),
        destructive: true,
        onSelect: () => setDialog({ kind: "remove-course", path }),
      },
    ]);
  };
  const openItem = (entry: DatedItem) =>
    setDialog({
      kind: "item",
      course: entry.course.path,
      id: entry.item.id,
      day: entry.item.on,
    });
  /** A thesis can be another year's: what is opened of it shows in its own year. */
  const showYearOf = ({ path }: Course) => {
    const folder = path.slice(0, path.lastIndexOf("/"));
    if (year && folder !== year.folder) switchYear(folder);
  };
  const openDeadline = (entry: DatedDeadline) => {
    if (phone) setDialog(null);
    showYearOf(entry.course);
    setView("deadlines");
    setSelected(keyOf(entry));
  };
  const openThesis = (course: Course, open: ThesisOpen | null) => {
    setThesisPath(course.path);
    setThesisOpen(open);
    if (!phone) setView("thesis");
  };
  const openMeeting = ({ course, meeting }: DatedMeeting) =>
    openThesis(course, { kind: "meeting", id: meeting.id });
  /** On the phone, the thesis's sheet comes back after its plan was changed. */
  const thesisChanged = () => setDialog(phone ? { kind: "your-thesis" } : null);
  const wordsThisWeek = (course: Course) => (chapter: string) =>
    week.current.work.find(
      (one) =>
        one.kind === "write" && one.of === chapter && one.course.path === course.path,
    )?.words ?? null;
  /** Opens what the week plans: a reading or exercise, a deadline's plan, or a topic. */
  const openWork = ({
    course,
    kind,
    of,
    deadline: holder,
  }: Pick<Work, "course" | "kind" | "of" | "deadline">) => {
    if (kind === "review") {
      if (phone) setDialog(null);
      setView("audit");
      setAuditCourse(course.path);
      setTopicId(of);
    } else if (kind === "step") {
      const found = holderOf(course, holder, of);
      if (found?.kind === "deadline")
        openDeadline({ course, deadline: found.deadline });
      else if (found) openThesis(course, { kind: found.kind, id: found.id });
    } else if (kind === "meeting") openThesis(course, { kind, id: of });
    else if (kind === "write" || kind === "revise")
      openThesis(
        course,
        course.thesis?.chapters.some((one) => one.id === of)
          ? { kind: "chapter", id: of }
          : { kind: "full" },
      );
    else {
      const item = course.items.find((one) => one.id === of);
      if (item) {
        showYearOf(course);
        openItem({ course, item });
      }
    }
  };
  const openPlanned = ({ course, sitting }: Planned) =>
    openWork({ course, ...sitting });
  const weekNotice = week.change?.monday === week.monday && (
    <PlanNotice change={week.change} onDismiss={week.dismissChange} />
  );
  /** The assistant over the week, once the study hours are set; none in the demo. */
  const weekAsk =
    ask && week.study.hours && !week.shown.past ? (
      <WeekAsk
        key={week.monday}
        week={week.shown}
        control={week}
        courses={courses}
        deadlines={all}
        today={today}
        send={ask}
        onSteps={({ course, deadline }) =>
          setDialog({
            kind: "plan",
            course: course.path,
            id: deadline.id,
            back: Boolean(phone),
          })
        }
        // The phone's week says it at the top.
        notice={phone ? undefined : weekNotice}
        phone={Boolean(phone)}
      />
    ) : undefined;
  /** The assistant over the thesis, until it is handed in. */
  const thesisAsk =
    ask && thesis && !isHandedIn(thesis) ? (
      <ThesisAsk
        key={thesis.path}
        course={thesis}
        today={today}
        send={ask}
        onChange={(change) => degree.changeThesis(thesis.path, change)}
      />
    ) : undefined;
  /** Plans a week and shows it; the first time, it asks for the study hours. */
  const planWeekOf = (monday: Day, input: PlanInput = {}) => {
    if (!(input.study ?? week.study).hours)
      return setDialog({ kind: "study-hours", plan: monday });
    week.plan(monday, input);
    week.show(monday);
    if (phone) haptic("success");
    setDialog(phone ? { kind: "week" } : null);
    if (!phone) setView("week");
  };
  // On Today: the offer to plan the week, or to plan it again after something was missed.
  const missed = missedIn(week.current.planned, today);
  const missedKey = missed.map(({ key }) => key).join("\n");
  const canPlan = week.current.hours.some(
    (minutes, n) => minutes > 0 && addDays(thisMonday, n) >= today,
  );
  const notNow = (key: string) => () => {
    setWeekNotNow(key);
    writeNotNow(WEEK_NOT_NOW, key);
  };
  const againBanner =
    missed.length > 0 && canPlan && weekNotNow !== missedKey ? (
      <WeekOffer
        again
        text={tn(
          countPlanned(missed).things,
          "{count} planned thing isn't done yet. Plan the rest of your week again?",
          "{count} planned things aren't done yet. Plan the rest of your week again?",
        )}
        action={t("Plan again")}
        onAccept={() => planWeekOf(thisMonday)}
        onDismiss={notNow(missedKey)}
      />
    ) : null;
  const planBanner =
    week.current.planned.length === 0 &&
    week.current.work.length >= 2 &&
    canPlan &&
    weekNotNow !== thisMonday ? (
      <WeekOffer
        text={tn(
          week.current.work.length,
          "There is {count} thing to do this week, about {time}. Spread it over your days?",
          "There are {count} things to do this week, about {time}. Spread them over your days?",
          {
            time: duration(
              week.current.work.reduce((sum, one) => sum + one.minutes, 0),
            ),
          },
        )}
        action={t("Plan my week")}
        onAccept={() => planWeekOf(thisMonday)}
        onDismiss={notNow(thisMonday)}
      />
    ) : null;
  const thesisLateDays = thesis ? lateIn(thesis, today) : [];
  const thesisLate = thesis ? lateKeyOf(thesis, today) : "";
  const thesisBanner =
    thesis && thesisLateDays.length > 0 && thesisNotNow !== thesisLate ? (
      <BehindOffer
        course={thesis}
        late={thesisLateDays}
        onAccept={() => setDialog({ kind: "thesis-again", path: thesis.path })}
        onDismiss={() => {
          setThesisNotNow(thesisLate);
          writeNotNow(THESIS_NOT_NOW, thesisLate);
        }}
      />
    ) : null;
  const slippedBanner =
    late.length > 0 && dismissed !== lateKey ? (
      <SlippedBanner
        entries={late}
        to={moveTo}
        today={today}
        onMove={() =>
          degree.moveItems(
            late.map((entry) => ({ path: entry.course.path, id: entry.item.id })),
            moveTo,
          )
        }
        onDismiss={() => {
          setDismissed(lateKey);
          writeNotNow(DISMISSED, lateKey);
        }}
      />
    ) : null;
  const banner = againBanner ?? slippedBanner;
  const todayBanner = thesisBanner ?? againBanner ?? planBanner ?? slippedBanner;
  // This week and the start of the next, as far as Today looks ahead.
  const todayPlanned = [
    ...week.current.planned,
    ...plannedIn(weekCourses, addDays(thisMonday, 7)),
  ];

  // What the learning platform changed, over Deadlines and the Tracker.
  const calendarBanner = platform ? (
    <PlatformBanner
      courses={courses}
      sync={platform}
      onSeen={() =>
        degree.putCourses(
          courses.flatMap((course) => {
            const seen = markSeen(course);
            return seen ? [seen] : [];
          }),
        )
      }
    />
  ) : null;
  // What teachers changed in the templates the student follows, under it.
  const templateBanner = follow ? (
    <TemplateBanner
      courses={courses}
      news={follow.news}
      onSeen={() =>
        degree.putCourses(
          courses
            .filter((course) => unseenTemplateChanges(course) > 0)
            .map(markTemplateSeen),
        )
      }
    />
  ) : null;
  const platformBanner =
    calendarBanner && templateBanner ? (
      <div className="flex flex-col gap-2 empty:hidden">
        {calendarBanner}
        {templateBanner}
      </div>
    ) : (
      (calendarBanner ?? templateBanner)
    );

  /** After setting up: what is in the study plan, and what else there is to do. */
  const nextCard = setupNext && (
    <SetupNextCard
      courses={courses.length}
      deadlines={
        all.filter(
          ({ deadline }) => deadline.status !== "handed-in" && deadline.due >= today,
        ).length
      }
      onConnect={
        platform && !platform.link
          ? () => setDialog({ kind: "settings", section: "calendar" })
          : undefined
      }
      onReminders={
        reminders && !phone
          ? () => setDialog({ kind: "settings", section: "reminders" })
          : undefined
      }
      onMondayEmail={
        weekEmail && !phone
          ? () => setDialog({ kind: "settings", section: "reminders" })
          : undefined
      }
      onImport={() => setDialog({ kind: "import" })}
      onClose={closeSetup}
    />
  );
  /** The courses of step 2, in the year that is open. */
  const addSetUp = (made: SetUpCourses) => {
    if (!year || !degree.pages) return;
    degree.putPages(courseFiles(degree.pages, year, made, today));
    setSetupNext("left");
    setSelected(null);
    setFilter((current) => ({ ...current, course: null }));
    setView("deadlines");
    setDialog(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "n") return;
      if (dialog || !year) return;
      event.preventDefault();
      add();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A new language or version reloads the window: first write what is still on its way.
  useEffect(
    () => saveBeforeSwitch(() => whenSaved(store, 5_000).catch(() => {})),
    [store],
  );

  const synced = useSyncExternalStore(
    (listener) => store.onSyncLine?.(listener) ?? (() => {}),
    () => store.syncLine?.() ?? null,
  );
  const status =
    synced && degree.save === "saved" ? synced : saveLine(store.place, degree.save);
  // "Saved" and "Saved and synced" fade after a moment; what needs attention stays.
  const savedFaded = useFaded(
    status.text,
    degree.save === "saved" && !status.warn && (!synced || synced.done === true),
  );
  // The year that is open now, for work that ends later.
  const openFolder = useRef<string>(undefined);
  useEffect(() => {
    openFolder.current = year?.folder;
  });
  const switchYear = (folder: string) => {
    setChosenYear(folder);
    setChosenScope(null);
    setSelected(null);
    setTrackerWeek(null);
    setFilter((current) => ({ ...current, course: null }));
  };

  /** Opens what the background has ready for this study plan, to check. */
  const openTask = async (task: TaskInfo): Promise<boolean> => {
    if (!samePlace(task.place, place)) {
      if (!phone) return false;
      throw new Error(t("Open the study plan where you started it, and try again."));
    }
    const result = await taskResult(task.id);
    if (task.kind === "syllabus") {
      const { year: of, found } = guideFound(result, degree.years);
      // The guide was read for its year, which may not be the open one.
      if (of.folder !== year?.folder) switchYear(of.folder);
      setDialog({ kind: "import", found, task: task.id });
      return true;
    }
    if (task.kind === "plan") {
      const { course, deadline, steps } = planFound(result, degree.allCourses(), today);
      const folder = course.path.slice(0, course.path.lastIndexOf("/"));
      if (folder !== year?.folder) switchYear(folder);
      setDialog({
        kind: "plan",
        course: course.path,
        id: deadline.id,
        steps,
        task: task.id,
      });
      return true;
    }
    return false;
  };

  /** A chapter, the full draft or a meeting: beside the timeline, or in a sheet on the phone. */
  const thesisPanel = thesis && thesisOpen && (
    <ThesisPanel
      course={thesis}
      phone={Boolean(phone)}
      today={today}
      open={thesisOpen}
      thisWeek={wordsThisWeek(thesis)}
      onChange={(change) => degree.changeThesis(thesis.path, change)}
      onOpen={setThesisOpen}
      onClose={() => setThesisOpen(null)}
      onDeadline={(deadline) => {
        if (phone) setThesisOpen(null);
        openDeadline({ course: thesis, deadline });
      }}
      onLinkNotes={(id, project, page) =>
        degree.changeThesis(thesis.path, (now) => ({
          ...withMeeting(now, id, (one) => ({ ...one, page })),
          notes: project,
        }))
      }
    />
  );

  // On the phone, under the view's title: the day and week on Today, the period on Deadlines.
  const phoneSubtitle = (() => {
    if (!phone || !year) return undefined;
    if (view === "today") {
      const now = periodOn(year, today);
      const inside = today >= (now ?? year).starts && today <= (now ?? year).ends;
      const week = weekOf(now ?? year, today);
      const weeks = weeksIn(now ?? year);
      return inside
        ? `${longDay(today)} · ${
            now
              ? t("{period}, week {week} of {weeks}", { period: now.name, week, weeks })
              : t("Week {week} of {weeks}", { week, weeks })
          }`
        : longDay(today);
    }
    if (view === "deadlines")
      return `${(period ?? year).name} · ${tn(courses.length, "{count} course", "{count} courses")}`;
    return undefined;
  })();

  /** A topic of the audit, open beside the list or, on the phone, over it. */
  const topicPanel = (audited: Course, topic: Topic) => {
    const steps = gapSteps(audited, topic);
    const planned =
      steps.length > 0 &&
      steps.every((step) =>
        audited.items.some(
          (item) => item.title === gapText(step) && item.done === null,
        ),
      );
    return (
      <TopicPanel
        key={topic.id}
        course={audited}
        topic={topic}
        exam={exam && (!topic.for.trim() || topic.for === exam.title) ? exam : null}
        today={today}
        steps={steps}
        planned={planned}
        canPlan={exam !== null && exam.due > today}
        onClose={() => setTopicId(null)}
        onEdit={() => setDialog({ kind: "topic", course: audited.path, id: topic.id })}
        onRemove={() =>
          setDialog({ kind: "remove-topic", course: audited.path, id: topic.id })
        }
        onRate={(rating) =>
          degree.changeTopic(audited.path, topic.id, (current) => ({
            ...current,
            // One self-rating a day: a new one replaces today's.
            checks: [
              ...current.checks.filter(
                (check) => !(check.on === today && check.rating !== null),
              ),
              { on: today, source: "Self", score: null, rating, note: "" },
            ],
          }))
        }
        onScore={() => setDialog({ kind: "score", course: audited.path, id: topic.id })}
        onPractice={practice ? () => practice(audited.path, topic.id) : undefined}
        onPlan={() => {
          if (!exam) return;
          const days = roomyDays(items, today, exam.due, steps.length);
          degree.saveItems(
            audited.path,
            steps.map((step, n) => ({
              title: gapText(step),
              kind: step.kind,
              on: days[n],
              time: null,
              progress:
                step.item?.item.progress && step.kind === "reading"
                  ? { done: 0, total: step.item.item.progress.total }
                  : null,
              takes: step.takes,
              where: "",
              recording: step.item?.item.recording ?? "",
              for: exam.title,
              done: null,
              notes: step.check?.note ?? "",
              otherLines: [],
            })),
          );
        }}
      />
    );
  };

  /** What a view shows. The phone keeps each opened view as it was; elsewhere one shows. */
  const bodyOf = (view: View) => {
    if (degree.problem)
      return (
        <EmptyState
          illustration="plug"
          title={t("This study plan couldn't be opened")}
          help={degree.problem}
        />
      );
    if (!degree.pages) return <EmptyState title={t("Opening…")} />;
    if (!year)
      return (
        <FirstYear
          phone={Boolean(phone)}
          onAdd={(added) => switchYear(degree.addYear(added))}
        />
      );
    if (courses.length === 0)
      return (
        <EmptyState
          illustration="pages"
          title={t("No courses yet")}
          help={t("Waypoint can find them in your learning platform's calendar.")}
        >
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => setDialog({ kind: "setup" })}
          >
            {t("Add your courses")}
          </button>
        </EmptyState>
      );
    if (phone && view === "today")
      return (
        <TodayPhone
          today={today}
          items={items}
          deadlines={weekDeadlines}
          meetings={meetings}
          onMeeting={openMeeting}
          banner={todayBanner}
          planned={todayPlanned}
          onTogglePlanned={week.toggle}
          onOpenPlanned={openPlanned}
          onMyWeek={
            week.current.planned.length > 0
              ? () => setDialog({ kind: "week" })
              : week.current.work.length > 0 && canPlan && !planBanner
                ? () => planWeekOf(thisMonday)
                : undefined
          }
          onToggle={toggleItem}
          onOpen={openItem}
          onDeadline={openDeadline}
          onHandIn={handIn}
          thesis={
            thesis
              ? {
                  course: thesis,
                  thisWeek: wordsThisWeek(thesis),
                  onOpen: () => setDialog({ kind: "your-thesis" }),
                }
              : undefined
          }
          onWeek={() => {
            setTrackerWeek(null);
            setView("tracker");
          }}
        />
      );
    if (view === "today")
      return (
        <TodayView
          today={today}
          items={items}
          deadlines={weekDeadlines}
          meetings={meetings}
          onMeeting={openMeeting}
          banner={todayBanner}
          onToggle={toggleItem}
          onOpen={openItem}
          onMenu={itemMenu}
          planned={todayPlanned}
          onTogglePlanned={week.toggle}
          onOpenPlanned={openPlanned}
          onDeadline={openDeadline}
          onAllDeadlines={() => setView("deadlines")}
          spots={spots}
          onSpot={(spot) => {
            setView("audit");
            setAuditCourse(spot.course.path);
            setTopicId(spot.topic.id);
          }}
          onAudit={() => setView("audit")}
        />
      );
    if (view === "thesis" && thesis)
      return (
        <div className={cn("view-with-panel", thesisOpen && "has-panel")}>
          <ThesisView
            key={thesis.path}
            course={thesis}
            today={today}
            open={thesisOpen}
            onOpen={(open) =>
              // Another click on what is open closes it.
              setThesisOpen((now) =>
                JSON.stringify(now) === JSON.stringify(open) ? null : open,
              )
            }
            week={week.current.work.filter(({ course }) => course.path === thesis.path)}
            onDone={week.finish}
            onOpenWork={openWork}
            onWeek={() => {
              week.show(null);
              setView("week");
            }}
            onDeadline={(deadline) => openDeadline({ course: thesis, deadline })}
            onAddMeeting={addMeeting}
            behind={thesisBanner}
            floating={thesisAsk}
          />
          {thesisPanel}
        </div>
      );
    if (view === "week")
      return (
        <WeekView
          week={week.shown}
          control={week}
          label={weekLabel(year, week.monday)}
          items={items}
          deadlines={weekDeadlines}
          meetings={meetings}
          today={today}
          onHours={() => setDialog({ kind: "study-hours" })}
          onOpen={openWork}
          onOpenItem={openItem}
          onDeadline={openDeadline}
          onMeeting={openMeeting}
          onPractice={practice}
          floating={
            weekAsk ??
            (weekNotice && (
              <div className="pointer-events-none absolute inset-x-3 bottom-5 z-20 flex justify-center *:pointer-events-auto">
                {weekNotice}
              </div>
            ))
          }
        />
      );
    if (view === "grades")
      return (
        <div className={cn("view-with-panel", graded && "has-panel")}>
          <GradesView
            courses={courses}
            standings={standings}
            year={yearCredits}
            selected={graded?.path ?? null}
            onSelect={(course) =>
              setGradesCourse((current) =>
                current === course.path ? null : course.path,
              )
            }
          />
          {graded && (
            <GradesPanel
              key={graded.path}
              course={graded}
              standing={standings.get(graded.path)!}
              onGrade={(id, grade) =>
                degree.changeDeadline(graded.path, id, (current) => ({
                  ...current,
                  grade,
                }))
              }
              onGrading={() => setDialog({ kind: "grading", path: graded.path })}
              onClose={() => setGradesCourse(null)}
            />
          )}
        </div>
      );
    if (view === "audit" && audited && phone)
      return (
        <div className={cn("view-with-panel", topic && "has-panel")}>
          <AuditPhone
            courses={courses}
            course={audited}
            onCourse={(path) => {
              setAuditCourse(path);
              setTopicId(null);
            }}
            exam={exam}
            today={today}
            onSelect={(one) => setTopicId(one.id)}
            onPractice={
              practice && practiceTopic
                ? () => practice(audited.path, practiceTopic.id)
                : undefined
            }
            onAdd={addTopic}
          />
          {topic && topicPanel(audited, topic)}
        </div>
      );
    if (view === "audit" && audited) {
      if (audited.topics.length === 0)
        return (
          <EmptyState illustration="cards" title={t("No topics yet")}>
            <button type="button" className={PRIMARY_BUTTON} onClick={addTopic}>
              {t("Add topic")}
            </button>
          </EmptyState>
        );
      return (
        <div className={cn("view-with-panel", topic && "has-panel")}>
          <AuditView
            course={audited}
            exam={exam}
            today={today}
            selected={topic?.id ?? null}
            onSelect={(one) =>
              setTopicId((current) => (current === one.id ? null : one.id))
            }
          />
          {topic && topicPanel(audited, topic)}
        </div>
      );
    }
    if (view === "tracker") {
      const period = periodOn(year, addDays(shownMonday, 3));
      const week = weekOf(period ?? year, shownMonday);
      const range = dayRange(shownMonday, addDays(shownMonday, 6));
      if (phone)
        return (
          <TrackerPhone
            weekLabel={
              period
                ? t("{period}, week {week}", { period: period.name, week })
                : week >= 1 && shownMonday <= year.ends
                  ? t("Week {week} · {range}", { week, range })
                  : range
            }
            isThisWeek={shownMonday === thisMonday}
            onPrevious={() => setTrackerWeek(addDays(shownMonday, -7))}
            onNext={() => setTrackerWeek(addDays(shownMonday, 7))}
            onThisWeek={() => setTrackerWeek(null)}
            items={inWeek(items, shownMonday).filter(
              (entry) => filter.course === null || entry.course.path === filter.course,
            )}
            courses={courses}
            course={filter.course}
            onCourse={(course) => setFilter((current) => ({ ...current, course }))}
            today={today}
            banner={
              shownMonday === thisMonday && (banner || platformBanner) ? (
                <div className="flex flex-col gap-2">
                  {platformBanner}
                  {banner}
                </div>
              ) : (
                platformBanner
              )
            }
            onToggle={toggleItem}
            onOpen={openItem}
          />
        );
      return (
        <TrackerView
          week={shownMonday}
          weekLabel={weekLabel(year, shownMonday)}
          onWeek={(monday) => setTrackerWeek(monday || null)}
          isThisWeek={shownMonday === thisMonday}
          items={inWeek(items, shownMonday).filter(
            (entry) => filter.course === null || entry.course.path === filter.course,
          )}
          courses={
            filter.course === null
              ? courses
              : courses.filter((course) => course.path === filter.course)
          }
          deadlines={all}
          today={today}
          grouping={grouping}
          onGrouping={setGrouping}
          banner={
            shownMonday === thisMonday && (banner || platformBanner) ? (
              <div className="flex flex-col gap-2">
                {platformBanner}
                {banner}
              </div>
            ) : (
              platformBanner
            )
          }
          onToggle={toggleItem}
          onOpen={openItem}
          onMenu={itemMenu}
        />
      );
    }
    if (all.length === 0)
      return (
        <>
          {nextCard && <div className="flex-none px-5 pt-4">{nextCard}</div>}
          <EmptyState illustration="calendar" title={t("No deadlines yet")}>
            <button type="button" className={PRIMARY_BUTTON} onClick={addDeadline}>
              {t("Add deadline")}
            </button>
          </EmptyState>
        </>
      );
    return (
      <div className={cn("view-with-panel", selectedEntry && "has-panel")}>
        {phone ? (
          <DeadlinesPhone
            span={span ?? year}
            all={all}
            today={today}
            banner={
              nextCard ? (
                <div className="flex flex-col gap-2 empty:hidden">
                  {nextCard}
                  {platformBanner}
                </div>
              ) : (
                platformBanner
              )
            }
            onSelect={(entry) => setSelected(keyOf(entry))}
          />
        ) : (
          <DeadlinesView
            span={span ?? year}
            scope={
              <>
                {nextCard && <div className="px-5 pt-4">{nextCard}</div>}
                {year.periods.length > 0 && (
                  <ScopeChips
                    year={year}
                    chosen={period?.name ?? ""}
                    onChoose={(name) => setChosenScope(name)}
                  />
                )}
              </>
            }
            courses={courses}
            all={all}
            today={today}
            banner={platformBanner}
            filter={filter}
            onFilter={setFilter}
            selected={selected}
            onSelect={(entry) =>
              setSelected((current) => (current === keyOf(entry) ? null : keyOf(entry)))
            }
          />
        )}
        {selectedEntry && (
          <DeadlinePanel
            key={selected}
            course={selectedEntry.course}
            deadline={selectedEntry.deadline}
            today={today}
            onClose={() => setSelected(null)}
            onEdit={() =>
              setDialog({
                kind: "deadline",
                course: selectedEntry.course.path,
                id: selectedEntry.deadline.id,
              })
            }
            onRemove={() =>
              setDialog({
                kind: "remove-deadline",
                course: selectedEntry.course.path,
                id: selectedEntry.deadline.id,
              })
            }
            onDraft={() =>
              setDialog({
                kind: "plan",
                course: selectedEntry.course.path,
                id: selectedEntry.deadline.id,
              })
            }
            onChange={(change) =>
              degree.changeDeadline(
                selectedEntry.course.path,
                selectedEntry.deadline.id,
                change,
              )
            }
          />
        )}
      </div>
    );
  };
  const body = phone ? null : bodyOf(view);

  const editingCourse =
    dialog?.kind === "course" && dialog.path
      ? courses.find((course) => course.path === dialog.path)
      : undefined;
  const editingYear =
    dialog?.kind === "year" && dialog.folder
      ? degree.years.find((one) => one.folder === dialog.folder)
      : undefined;

  return (
    <BinderStates.Provider value={binderStates}>
      <DocumentStates.Provider value={documentStates}>
        <LinkNotes.Provider value={degree.linkNotes}>
          <PlatformName.Provider
            value={platform?.link ? platformName(platform.link) : null}
          >
            <div className={cn("app", navOpen && "nav-open", phone && "app-phone")}>
              {phone ? (
                <PhoneLayout
                  name={name}
                  title={shown.label}
                  subtitle={phoneSubtitle}
                  offline={phone.offline}
                  years={degree.years}
                  year={year}
                  onYear={switchYear}
                  views={allViews.map((entry) => ({
                    id: entry.id,
                    label: entry.label,
                    icon: <entry.icon aria-hidden />,
                    badge:
                      entry.id === "deadlines"
                        ? soon
                        : entry.id === "tracker"
                          ? openThisWeek
                          : entry.id === "audit"
                            ? spots.length
                            : undefined,
                  }))}
                  view={view}
                  onView={setView}
                  add={
                    year && courses.length > 0
                      ? { label: addLabel, run: phoneAdd }
                      : undefined
                  }
                  account={account}
                  status={status}
                  thesis={
                    thesis
                      ? {
                          label: t("Your thesis"),
                          run: () => setDialog({ kind: "your-thesis" }),
                        }
                      : year
                        ? {
                            label: t("Plan a thesis"),
                            run: () => setDialog({ kind: "thesis" }),
                          }
                        : undefined
                  }
                  onDegrees={phone.onDegrees}
                  onSettings={() => setDialog({ kind: "settings" })}
                >
                  <TabViews
                    active={view}
                    views={
                      Object.fromEntries(
                        allViews.map((entry) => [entry.id, () => bodyOf(entry.id)]),
                      ) as Record<View, () => ReactNode>
                    }
                  />
                </PhoneLayout>
              ) : (
                <>
                  <aside className="sidebar" aria-label={t("Study plan")}>
                    <div
                      className="sidebar-head flex h-11 flex-none items-center gap-1 px-2 text-sm font-semibold"
                      onPointerDown={dragWindow}
                    >
                      {switcher ?? (
                        <span className="mr-1 flex-none">
                          <Mark className="size-[22px]" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                    </div>

                    {year && (
                      <YearCard
                        years={degree.years}
                        year={year}
                        today={today}
                        onSwitch={switchYear}
                        onEdit={() => setDialog({ kind: "year", folder: year.folder })}
                        onAdd={() => setDialog({ kind: "year" })}
                      />
                    )}

                    {year && (
                      <button
                        type="button"
                        onClick={() => {
                          setNavOpen(false);
                          add();
                        }}
                        className="mx-0.5 mt-2 flex h-8 flex-none items-center gap-2 rounded-md border bg-card px-2.5 text-xs font-medium shadow-[0_1px_2px_oklch(14.5%_0.008_326/5%)] hover:bg-muted"
                      >
                        <Plus className={ICON} aria-hidden />
                        <span className="flex-1 text-left">{addLabel}</span>
                        <kbd className="font-sans text-2xs text-muted-foreground">
                          {shortcut("Mod+N")}
                        </kbd>
                      </button>
                    )}

                    <nav
                      aria-label={t("Views")}
                      className="mt-2 flex flex-none flex-col gap-px"
                    >
                      {allViews.map((entry) => (
                        <NavRow
                          key={entry.id}
                          icon={<entry.icon className={ICON} aria-hidden />}
                          label={entry.label}
                          count={
                            entry.id === "deadlines" && soon > 0
                              ? soon
                              : entry.id === "tracker" && openThisWeek > 0
                                ? openThisWeek
                                : entry.id === "audit" && spots.length > 0
                                  ? spots.length
                                  : undefined
                          }
                          active={entry.id === view}
                          onClick={() => {
                            setView(entry.id);
                            setNavOpen(false);
                          }}
                        />
                      ))}
                    </nav>

                    {year && (
                      <CourseList
                        year={year}
                        courses={courses}
                        period={period ?? periodOn(year, today)}
                        filtered={
                          view === "audit"
                            ? (audited?.path ?? null)
                            : view === "grades"
                              ? gradesCourse
                              : filter.course
                        }
                        onFilter={(path) => {
                          if (view === "grades") {
                            setNavOpen(false);
                            setGradesCourse((current) =>
                              current === path ? null : path,
                            );
                            return;
                          }
                          if (view === "audit") {
                            setNavOpen(false);
                            setAuditCourse(path);
                            setTopicId(null);
                            return;
                          }
                          if (view !== "tracker") setView("deadlines");
                          setNavOpen(false);
                          setFilter((current) => ({
                            ...current,
                            course: current.course === path ? null : path,
                          }));
                        }}
                        onAdd={() => setDialog({ kind: "course", adding: true })}
                        onEdit={editCourse}
                        onMenu={courseMenu}
                      />
                    )}

                    <div className="mt-auto flex-none border-t pt-1">
                      <p
                        role="status"
                        className={cn(
                          "flex items-center gap-1.5 truncate px-2 py-1 text-2xs",
                          "transition-opacity duration-500",
                          status.warn ? "text-destructive" : "text-muted-foreground",
                          savedFaded && "opacity-0",
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 flex-none rounded-full",
                            status.warn ? "bg-destructive" : "bg-success",
                          )}
                        />
                        {status.text}
                      </p>
                      {year && (
                        <NavRow
                          icon={<FileUp className={ICON} aria-hidden />}
                          label={t("Import a syllabus…")}
                          onClick={() => {
                            setNavOpen(false);
                            setDialog({ kind: "import" });
                          }}
                        />
                      )}
                      <NavRow
                        icon={<LayoutTemplate className={ICON} aria-hidden />}
                        label={t("Add a template…")}
                        onClick={() => {
                          setNavOpen(false);
                          setDialog({ kind: "add-template" });
                        }}
                      />
                      <DownloadApps app="waypoint">
                        {(open, label) => (
                          <NavRow
                            icon={<MonitorSmartphone className={ICON} aria-hidden />}
                            label={label}
                            onClick={open}
                          />
                        )}
                      </DownloadApps>
                      <div className="flex items-center gap-1">
                        <div className="min-w-0 flex-1">
                          <NavRow
                            icon={<Settings className={ICON} aria-hidden />}
                            label={t("Settings")}
                            onClick={() => {
                              setNavOpen(false);
                              setDialog({ kind: "settings" });
                            }}
                          />
                        </div>
                        <HelpButton
                          start="https://scholarkit.app/docs/waypoint/getting-started/"
                          guide={{
                            label: t("Waypoint documentation"),
                            url: "https://scholarkit.app/docs/waypoint/",
                          }}
                          source="https://github.com/dwarsbit/waypoint-oss"
                          shortcuts={[["Mod+N", t("Add to the open view")]]}
                        />
                      </div>
                    </div>
                  </aside>
                  <div className="scrim" onClick={() => setNavOpen(false)} />

                  <main className="relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[10px] bg-card shadow-[0_1px_2px_oklch(14.5%_0.008_326/5%),0_0_0_1px_var(--border)]">
                    <header
                      className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs"
                      onPointerDown={dragWindow}
                    >
                      <button
                        type="button"
                        className="menu-button"
                        aria-label={t("Show the sidebar")}
                        onClick={() => setNavOpen(true)}
                      >
                        <PanelLeft className="size-4" aria-hidden />
                      </button>
                      <h1 className="truncate text-sm font-semibold">{shown.label}</h1>
                      {view === "today" && (
                        <span className="truncate text-muted-foreground">
                          {[longDay(today), todaySummary(items, todayPlanned, today)]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                      {view === "deadlines" && year && all.length > 0 && (
                        <span className="truncate text-muted-foreground">
                          {tn(all.length, "{count} this year", "{count} this year")}
                          {", "}
                          {tn(
                            all.filter((entry) => entry.deadline.status === "handed-in")
                              .length,
                            "{count} handed in",
                            "{count} handed in",
                          )}
                        </span>
                      )}
                      {view === "grades" && yearCredits.total > 0 && (
                        <span className="truncate text-muted-foreground">
                          {t("{done} of {count} credits", {
                            done: formatNumber(yearCredits.earned, {
                              maximumFractionDigits: 1,
                            }),
                            count: formatNumber(yearCredits.total, {
                              maximumFractionDigits: 1,
                            }),
                          })}
                        </span>
                      )}
                      {view === "audit" && audited && (
                        <Select
                          value={audited.path}
                          onChange={(path) => {
                            setAuditCourse(path);
                            setTopicId(null);
                          }}
                          aria-label={t("Course")}
                          className="h-7 max-w-56 min-w-0"
                          options={courses.map((course) => ({
                            value: course.path,
                            label: course.title,
                            icon: (
                              <span
                                className="size-2 rounded-full"
                                style={{ background: courseColor(course.color) }}
                              />
                            ),
                          }))}
                        />
                      )}
                      {view === "thesis" && theses.length > 1 && thesis && (
                        <Select
                          value={thesis.path}
                          onChange={(path) => {
                            setThesisPath(path);
                            setThesisOpen(null);
                          }}
                          aria-label={t("Thesis")}
                          className="h-7 max-w-56 min-w-0"
                          options={theses.map((course) => ({
                            value: course.path,
                            label: course.title,
                          }))}
                        />
                      )}
                      <span className="flex-1" />
                      {view === "thesis" && thesis && (
                        <button
                          type="button"
                          className={HEADER_BUTTON}
                          onClick={() =>
                            setDialog({ kind: "thesis", path: thesis.path })
                          }
                        >
                          {t("Change plan…")}
                        </button>
                      )}
                      {view === "tracker" && toBinder.length > 0 && (
                        <button
                          type="button"
                          className={cn(BUTTON, "inline-flex h-7 items-center gap-1.5")}
                          onClick={() =>
                            setDialog({
                              kind: "readings",
                              course:
                                toBinder.find((course) => course.path === filter.course)
                                  ?.path ?? toBinder[0].path,
                            })
                          }
                          title={t("Add readings to a binder")}
                        >
                          <BookPlus className="size-3.5" aria-hidden />
                          {t("Add to Binder")}
                        </button>
                      )}
                      {view === "audit" && audited && practiceTopic && practice && (
                        <button
                          type="button"
                          className={cn(BUTTON, "inline-flex h-7 items-center gap-1.5")}
                          onClick={() => practice(audited.path, practiceTopic.id)}
                          title={t("Practice {topic} in Primer", {
                            topic: practiceTopic.title,
                          })}
                        >
                          <PrimerMark className="size-3.5" />
                          {t("Practice in Primer")}
                        </button>
                      )}
                      {view === "week" &&
                        courses.length > 0 &&
                        !week.shown.past &&
                        week.shown.work.length > 0 && (
                          <button
                            type="button"
                            className={cn(
                              BUTTON,
                              "inline-flex h-7 items-center gap-1.5",
                            )}
                            onClick={() => planWeekOf(week.monday)}
                          >
                            <CalendarCheck className="size-3.5" aria-hidden />
                            {week.shown.planned.length > 0
                              ? t("Plan again")
                              : t("Plan my week")}
                          </button>
                        )}
                      {year &&
                        courses.length > 0 &&
                        view !== "today" &&
                        view !== "week" && (
                          <button
                            type="button"
                            className={cn(HEADER_BUTTON, "header-add")}
                            onClick={add}
                            title={`${addLabel} (${shortcut("Mod+N")})`}
                          >
                            <Plus className="size-3.5" aria-hidden />
                            {addLabel}
                          </button>
                        )}
                      {account}
                    </header>
                    {body}
                  </main>
                </>
              )}

              {platform &&
                platform.unplaced.length > 0 &&
                !placeLater &&
                !dialog &&
                year && (
                  <PlacementDialog
                    sync={platform}
                    courses={courses}
                    onClose={() => setPlaceLater(true)}
                  />
                )}
              {dialog?.kind === "settings" && (
                <SettingsDialog
                  open={dialog.section}
                  theme={theme}
                  accountCard={accountSettings}
                  feed={feed}
                  platform={platform}
                  reminders={reminders}
                  week={weekEmail}
                  templates={templates}
                  project={project}
                  memory={memory}
                  sync={sync}
                  push={phonePush}
                  onClose={() => {
                    setDialog(null);
                    setTemplatesAsked((n) => n + 1);
                  }}
                />
              )}
              {dialog?.kind === "study-hours" &&
                (() => {
                  const Hours = phone ? HoursSheet : StudyHoursDialog;
                  const close = () => setDialog(dialog.back ? { kind: "week" } : null);
                  return (
                    <Hours
                      study={week.study}
                      planning={dialog.plan !== undefined}
                      onSave={(hours, reviews) => {
                        if (dialog.plan !== undefined)
                          return planWeekOf(dialog.plan, {
                            study: { ...week.study, hours, reviews },
                          });
                        week.saveStudy(hours, reviews);
                        close();
                      }}
                      onClose={close}
                    />
                  );
                })()}
              {dialog?.kind === "week" && year && (
                <WeekSheet
                  week={week.shown}
                  control={week}
                  label={weekLabel(year, week.monday)}
                  items={items}
                  deadlines={weekDeadlines}
                  meetings={meetings}
                  onMeeting={openMeeting}
                  today={today}
                  onPlan={() => planWeekOf(week.monday)}
                  onHours={() => setDialog({ kind: "study-hours", back: true })}
                  onOpen={openWork}
                  ask={weekAsk}
                  onClose={() => {
                    setDialog(null);
                    week.show(null);
                  }}
                />
              )}
              {dialog?.kind === "your-thesis" && thesis && (
                <ThesisSheet
                  course={thesis}
                  today={today}
                  banner={thesisBanner}
                  ask={thesisAsk}
                  onOpen={setThesisOpen}
                  onDeadline={(deadline) => openDeadline({ course: thesis, deadline })}
                  onAddMeeting={addMeeting}
                  onChange={() => setDialog({ kind: "thesis", path: thesis.path })}
                  onClose={() => setDialog(null)}
                />
              )}
              {phone && thesisPanel}
              {dialog?.kind === "publish-template" && templates && degree.pages && (
                <PublishTemplateDialog
                  pages={degree.pages}
                  course={dialog.course}
                  control={templates}
                  onPublished={(own) => {
                    degree.putCourses(own);
                    setTemplatesAsked((n) => n + 1);
                  }}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.kind === "template-changes" &&
                templates &&
                degree.pages &&
                (() => {
                  const template = myTemplates.find((one) => one.id === dialog.id);
                  return template ? (
                    <PublishChangesDialog
                      template={template}
                      pages={degree.pages}
                      control={templates}
                      onPublished={(own) => {
                        degree.putCourses(own);
                        setTemplatesAsked((n) => n + 1);
                      }}
                      onClose={() => setDialog(null)}
                    />
                  ) : null;
                })()}
              {dialog?.kind === "add-template" && degree.pages && (
                <AddTemplateDialog
                  pages={degree.pages}
                  years={degree.years}
                  planName={name}
                  source={templateSource}
                  project={project}
                  address={dialog.address}
                  onAdd={(added, template) => {
                    degree.putPages(added.pages);
                    if (template.follows && templateSource)
                      void templateSource
                        .added(templateAddress(template.source) ?? template.source)
                        .catch(() => undefined);
                  }}
                  onReadings={
                    binderWriter && toBinder.length > 0
                      ? () => setDialog({ kind: "readings", course: toBinder[0].path })
                      : undefined
                  }
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.kind === "quick-add" && year && (
                <QuickAdd
                  courses={courses}
                  course={dialog.course}
                  what={dialog.what}
                  day={dialog.day}
                  onClose={() => setDialog(null)}
                  onDeadline={(path, draft) => {
                    degree.saveDeadline(path, draft);
                    setDialog(null);
                    haptic("success");
                    toast(t("Deadline added"));
                  }}
                  onItem={(path, draft) => {
                    degree.saveItems(path, [draft]);
                    setDialog(null);
                    haptic("success");
                    toast(
                      draft.kind === "reading"
                        ? t("Reading added")
                        : draft.kind === "exercise"
                          ? t("Exercise added")
                          : t("Lecture added"),
                    );
                  }}
                />
              )}
              {dialog?.kind === "deadline" && year && (
                <DeadlineDialog
                  courses={courses}
                  course={dialog.course}
                  deadline={
                    dialog.id
                      ? courses
                          .find((course) => course.path === dialog.course)
                          ?.deadlines.find((deadline) => deadline.id === dialog.id)
                      : undefined
                  }
                  onClose={() => setDialog(null)}
                  onSave={(path, draft) => {
                    const id = degree.saveDeadline(path, draft, dialog.course);
                    if (id) setSelected(`${path}#${id}`);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.kind === "item" && year && (
                <ItemDialog
                  courses={courses}
                  course={dialog.course}
                  item={
                    dialog.id
                      ? courses
                          .find((course) => course.path === dialog.course)
                          ?.items.find((item) => item.id === dialog.id)
                      : undefined
                  }
                  day={dialog.day}
                  kind={dialog.itemKind}
                  onClose={() => setDialog(null)}
                  onSave={(path, drafts) => {
                    degree.saveItems(path, drafts, dialog.course);
                    setDialog(null);
                  }}
                  extra={
                    dialog.id && (
                      <button
                        type="button"
                        className="h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                        onClick={() =>
                          setDialog({
                            kind: "remove-item",
                            course: dialog.course,
                            id: dialog.id!,
                          })
                        }
                      >
                        {t("Delete")}
                      </button>
                    )
                  }
                />
              )}
              {dialog?.kind === "remove-item" && (
                <ConfirmDialog
                  title={t("Delete {name}?", { name: dialog.id })}
                  body={t("It is deleted from the tracker.")}
                  confirmLabel={t("Delete")}
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    degree.removeItem(dialog.course, dialog.id);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.kind === "topic" &&
                courses.some((c) => c.path === dialog.course) && (
                  <TopicDialog
                    course={courses.find((course) => course.path === dialog.course)!}
                    topic={
                      dialog.id
                        ? courses
                            .find((course) => course.path === dialog.course)
                            ?.topics.find((one) => one.id === dialog.id)
                        : undefined
                    }
                    onClose={() => setDialog(null)}
                    onSave={(draft) => {
                      const id = degree.saveTopic(dialog.course, draft);
                      if (id) {
                        setAuditCourse(dialog.course);
                        setTopicId(id);
                      }
                      setDialog(null);
                    }}
                    extra={
                      dialog.id && (
                        <button
                          type="button"
                          className="h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                          onClick={() =>
                            setDialog({
                              kind: "remove-topic",
                              course: dialog.course,
                              id: dialog.id!,
                            })
                          }
                        >
                          {t("Delete")}
                        </button>
                      )
                    }
                  />
                )}
              {dialog?.kind === "remove-topic" && (
                <ConfirmDialog
                  title={t("Delete {name}?", { name: dialog.id })}
                  body={t("The topic and its checks are deleted.")}
                  confirmLabel={t("Delete")}
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    degree.removeTopic(dialog.course, dialog.id);
                    setTopicId(null);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.kind === "plan" &&
                (() => {
                  const course = courses.find((one) => one.path === dialog.course);
                  const found = course?.deadlines.find((one) => one.id === dialog.id);
                  if (!course || !found) return null;
                  return (
                    <PlanDialog
                      key={dialog.task}
                      course={course}
                      deadline={found}
                      others={all}
                      today={today}
                      place={place}
                      steps={dialog.steps}
                      work={work}
                      onPlans={onPlans}
                      onClose={() => setDialog(dialog.back ? { kind: "week" } : null)}
                      onSave={(steps) => {
                        degree.changeDeadline(course.path, found.id, (current) => ({
                          ...current,
                          steps: [...current.steps, ...steps].sort((a, b) =>
                            (a.by ?? "9999").localeCompare(b.by ?? "9999"),
                          ),
                        }));
                        if (dialog.task) void dismissTask(dialog.task);
                        setDialog(dialog.back ? { kind: "week" } : null);
                      }}
                    />
                  );
                })()}
              {dialog?.kind === "setup" && year && phone && (
                <PhoneCourses
                  year={year}
                  calendar={calendar}
                  link={platform?.link}
                  onAdd={addSetUp}
                  onOther={(way) =>
                    setDialog({ kind: way === "import" ? "import" : "add-template" })
                  }
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.kind === "setup" && year && !phone && (
                <Dialog
                  title={t("Add your courses")}
                  onClose={() => setDialog(null)}
                  className="new-plan"
                >
                  <div className="mt-4">
                    <CoursesStep
                      year={year}
                      calendar={calendar}
                      link={platform?.link}
                      onAdd={addSetUp}
                      onOther={(way) =>
                        setDialog({
                          kind: way === "import" ? "import" : "add-template",
                        })
                      }
                      onLater={() => setDialog(null)}
                    />
                  </div>
                </Dialog>
              )}
              {dialog?.kind === "import" && year && (
                <ImportDialog
                  key={dialog.task}
                  year={year}
                  courses={courses}
                  course={filter.course}
                  found={dialog.found}
                  onRead={
                    work &&
                    (async (guide) => {
                      await work(guideTask(place, guide, year, today));
                      setDialog(null);
                    })
                  }
                  onClose={() => setDialog(null)}
                  onAdd={(target, rows, credits) => {
                    const path =
                      target.kind === "course"
                        ? target.path
                        : degree.addCourse(
                            year.folder,
                            target.title,
                            nextColor(courses),
                            target.periods,
                          );
                    degree.importInto(path, rows, credits);
                    if (dialog.task) void dismissTask(dialog.task);
                    // Readings can go to Binder straight away.
                    const readings = rows.some(
                      (row) => row.include && row.tab === "readings",
                    );
                    setDialog(
                      binderWriter && readings
                        ? { kind: "readings", course: path }
                        : null,
                    );
                    // Show what was added: its deadlines, else its tracker, else its topics.
                    const added = new Set(
                      rows.filter((row) => row.include).map((row) => row.tab),
                    );
                    setFilter((current) => ({ ...current, course: path }));
                    setSelected(null);
                    setAuditCourse(path);
                    setTopicId(null);
                    setView(
                      added.has("deadlines")
                        ? "deadlines"
                        : added.has("readings") || added.has("lectures")
                          ? "tracker"
                          : "audit",
                    );
                  }}
                />
              )}
              {dialog?.kind === "score" &&
                (() => {
                  const course = courses.find((one) => one.path === dialog.course);
                  const found = course?.topics.find((one) => one.id === dialog.id);
                  if (!course || !found) return null;
                  return (
                    <ScoreDialog
                      topic={found}
                      today={today}
                      onClose={() => setDialog(null)}
                      onSave={(check) => {
                        degree.changeTopic(course.path, found.id, (current) => ({
                          ...current,
                          checks: [...current.checks, check],
                        }));
                        setDialog(null);
                      }}
                    />
                  );
                })()}
              {dialog?.kind === "thesis" &&
                year &&
                (() => {
                  const course = weekCourses.find((one) => one.path === dialog.path);
                  const thesisPeriod = period ?? currentPeriod(year, today);
                  return (
                    <ThesisDialog
                      course={course ?? null}
                      first={firstDays(today, thesisPeriod)}
                      today={today}
                      tabs={addKinds("thesis")}
                      onClose={() => setDialog(null)}
                      onRemove={
                        course?.thesis
                          ? () =>
                              setDialog({ kind: "remove-thesis", path: course.path })
                          : undefined
                      }
                      onSave={(title, draft) => {
                        const path =
                          course?.path ??
                          degree.addCourse(
                            year.folder,
                            title,
                            nextColor(courses),
                            periodsFor(year, draft.starts, draft.due),
                          );
                        degree.changeCourse(path, (now) => ({
                          ...setUpThesis(now, draft, today).course,
                          title,
                        }));
                        setThesisPath(path);
                        setThesisOpen(null);
                        thesisChanged();
                        if (!phone) setView("thesis");
                      }}
                    />
                  );
                })()}
              {dialog?.kind === "remove-thesis" && (
                <ConfirmDialog
                  title={t("Remove the thesis plan?")}
                  body={t(
                    "Its chapters and meetings are deleted. The course and its deadlines stay.",
                  )}
                  confirmLabel={t("Remove")}
                  onCancel={() => setDialog({ kind: "thesis", path: dialog.path })}
                  onConfirm={() => {
                    degree.changeCourse(dialog.path, (now) => ({
                      ...now,
                      thesis: null,
                    }));
                    setThesisOpen(null);
                    setDialog(null);
                    if (theses.length < 2 && view === "thesis") setView("today");
                  }}
                />
              )}
              {dialog?.kind === "meeting" &&
                (() => {
                  const course = theses.find((one) => one.path === dialog.path);
                  return (
                    course && (
                      <MeetingDialog
                        course={course}
                        today={today}
                        onClose={() => setDialog(null)}
                        onSave={(draft, { weeks }) => {
                          degree.changeThesis(course.path, (now) =>
                            addMeetings(now, draft, weeks),
                          );
                          thesisChanged();
                        }}
                      />
                    )
                  );
                })()}
              {dialog?.kind === "thesis-again" &&
                (() => {
                  const course = theses.find((one) => one.path === dialog.path);
                  return (
                    course && (
                      <PlanAgainDialog
                        course={course}
                        today={today}
                        onClose={() => setDialog(null)}
                        onPlan={() => {
                          degree.changeThesis(
                            course.path,
                            (now) => planAgain(now, today).course,
                          );
                          thesisChanged();
                        }}
                      />
                    )
                  );
                })()}
              {dialog?.kind === "internship" &&
                year &&
                (() => {
                  const course =
                    courses.find((one) => one.path === dialog.path) ?? null;
                  return (
                    <InternshipDialog
                      course={course}
                      first={firstDays(today, period ?? currentPeriod(year, today))}
                      color={nextColor(courses)}
                      tabs={addKinds("internship")}
                      onClose={() => setDialog(null)}
                      onSave={(title, color, internship, report) => {
                        const periods = periodsFor(
                          year,
                          internship.starts,
                          internship.ends,
                        );
                        const path =
                          course?.path ??
                          degree.addCourse(year.folder, title, color, periods);
                        degree.changeCourse(path, (now) => ({
                          ...now,
                          title,
                          color,
                          periods,
                          internship,
                        }));
                        if (report)
                          degree.saveDeadline(path, {
                            title: t("Internship report"),
                            kind: "hand-in",
                            due: report,
                            time: null,
                            weight: "",
                            status: "not-started",
                            length: "",
                            handIn: "",
                            notes: "",
                            steps: [],
                            otherLines: [],
                            otherPlanLines: [],
                          });
                        setDialog(null);
                      }}
                      extra={
                        course && (
                          <button
                            type="button"
                            className="h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                            onClick={() =>
                              setDialog({ kind: "remove-course", path: course.path })
                            }
                          >
                            {t("Delete internship")}
                          </button>
                        )
                      }
                    />
                  );
                })()}
              {dialog?.kind === "course" && year && (
                <CourseDialog
                  title={
                    editingCourse
                      ? t("Edit course")
                      : dialog.adding
                        ? t("Add to curriculum")
                        : t("New course")
                  }
                  tabs={addKinds("course")}
                  label={editingCourse ? t("Save") : t("Add course")}
                  initial={
                    editingCourse ?? {
                      title: "",
                      color: nextColor(courses),
                      periods: period ? { from: period.name, to: period.name } : null,
                    }
                  }
                  periods={year.periods.map((one) => one.name)}
                  template={
                    editingCourse?.template &&
                    templateAddress(editingCourse.template.source)
                      ? {
                          name:
                            follow?.news.get(editingCourse.template.source)?.name ??
                            templateAddress(editingCourse.template.source)!,
                          updates: editingCourse.template.updates,
                        }
                      : undefined
                  }
                  onClose={() => setDialog(null)}
                  onSave={(title, color, periods, subject, updates) => {
                    if (editingCourse)
                      degree.editCourse(
                        editingCourse.path,
                        title,
                        color,
                        periods,
                        subject,
                        updates,
                      );
                    else degree.addCourse(year.folder, title, color, periods, subject);
                    setDialog(null);
                  }}
                  extra={
                    editingCourse && (
                      <>
                        <button
                          type="button"
                          className="h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                          onClick={() =>
                            setDialog({
                              kind: "remove-course",
                              path: editingCourse.path,
                            })
                          }
                        >
                          {t("Delete course")}
                        </button>
                        {templates &&
                          (() => {
                            const published = templateOfCourse(
                              myTemplates,
                              project,
                              editingCourse.path,
                            );
                            return (
                              <button
                                type="button"
                                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium hover:bg-muted"
                                onClick={() =>
                                  setDialog(
                                    published
                                      ? { kind: "template-changes", id: published.id }
                                      : {
                                          kind: "publish-template",
                                          course: editingCourse.path,
                                        },
                                  )
                                }
                              >
                                <LayoutTemplate className="size-3.5" aria-hidden />
                                {published
                                  ? t("Publish changes")
                                  : t("Publish as a template")}
                              </button>
                            );
                          })()}
                      </>
                    )
                  }
                />
              )}
              {dialog?.kind === "readings" && binderWriter && (
                <ReadingsDialog
                  courses={
                    toBinder.some((course) => course.path === dialog.course)
                      ? toBinder
                      : [
                          ...courses.filter((course) => course.path === dialog.course),
                          ...toBinder,
                        ]
                  }
                  course={dialog.course}
                  writer={binderWriter}
                  onClose={() => setDialog(null)}
                  onAdded={(path, links) => {
                    for (const { id, ref } of links)
                      degree.changeItem(path, id, (current) => ({
                        ...current,
                        binder: ref,
                      }));
                  }}
                />
              )}
              {dialog?.kind === "grading" &&
                (() => {
                  const course = courses.find((one) => one.path === dialog.path);
                  return (
                    course && (
                      <GradingDialog
                        course={course}
                        onClose={() => setDialog(null)}
                        onSave={(grading) => {
                          degree.gradeCourse(course.path, grading);
                          setDialog(null);
                        }}
                      />
                    )
                  );
                })()}
              {dialog?.kind === "year" && (
                <YearDialog
                  year={editingYear}
                  onClose={() => setDialog(null)}
                  onSave={(saved, renames) => {
                    if (editingYear) {
                      degree.editYear(
                        { ...saved, folder: editingYear.folder },
                        renames,
                      );
                      setChosenScope(null);
                    } else switchYear(degree.addYear(saved));
                    setDialog(null);
                  }}
                  extra={
                    editingYear &&
                    degree.years.length > 1 && (
                      <button
                        type="button"
                        className="h-8 rounded-md px-2 text-[13px] font-medium text-destructive hover:bg-destructive/10"
                        onClick={() =>
                          setDialog({ kind: "remove-year", folder: editingYear.folder })
                        }
                      >
                        {t("Delete year")}
                      </button>
                    )
                  }
                />
              )}
              {dialog?.kind === "remove-deadline" && (
                <ConfirmDialog
                  title={t("Delete {name}?", { name: dialog.id })}
                  body={t("The deadline and its plan are deleted.")}
                  confirmLabel={t("Delete")}
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    degree.removeDeadline(dialog.course, dialog.id);
                    setSelected(null);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.kind === "remove-course" && (
                <ConfirmDialog
                  title={t("Delete {name}?", {
                    name:
                      courses.find((course) => course.path === dialog.path)?.title ??
                      "",
                  })}
                  body={t("The course and its deadlines are deleted.")}
                  confirmLabel={t("Delete")}
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    degree.removeCourse(dialog.path);
                    setSelected(null);
                    setFilter((current) => ({ ...current, course: null }));
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.kind === "remove-year" && (
                <ConfirmDialog
                  title={t("Delete {name}?", {
                    name:
                      degree.years.find((one) => one.folder === dialog.folder)?.name ??
                      "",
                  })}
                  body={t("The year, its courses and their deadlines are deleted.")}
                  confirmLabel={t("Delete")}
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    degree.removeYear(dialog.folder);
                    setChosenYear(null);
                    setSelected(null);
                    setDialog(null);
                  }}
                />
              )}
              <TaskTray
                app="waypoint"
                onOpen={openTask}
                openPage={openPage}
                own={Boolean(phone)}
              />
            </div>
          </PlatformName.Provider>
        </LinkNotes.Provider>
      </DocumentStates.Provider>
    </BinderStates.Provider>
  );
}

/** Where "Not now" on what slipped is remembered: the items it was said for. */
const DISMISSED = "waypoint.slipped-not-now";
/** And on planning a week: its Monday, or what was missed in it. */
const WEEK_NOT_NOW = "waypoint.week-not-now";
/** And on planning the rest of a thesis again: what is late in it. */
const THESIS_NOT_NOW = "waypoint.thesis-not-now";

function readNotNow(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** "Semester 2, week 7 · March 15 to March 21", for the week that starts on a Monday. */
function weekLabel(year: Year, monday: Day): string {
  const period = periodOn(year, addDays(monday, 3));
  const week = weekOf(period ?? year, monday);
  const range = dayRange(monday, addDays(monday, 6));
  if (period)
    return t("{period}, week {week} · {range}", { period: period.name, week, range });
  return week >= 1 && monday <= year.ends
    ? t("Week {week} · {range}", { week, range })
    : range;
}

function writeNotNow(name: string, key: string) {
  try {
    localStorage.setItem(name, key);
  } catch {
    // Without storage, Not now holds until the window closes.
  }
}

/** The periods of a year that some days fall in, for a course; null for the whole year. */
function periodsFor(year: Year, starts: Day, ends: Day): CoursePeriods | null {
  const touched = year.periods.filter(
    (one) => one.starts <= ends && one.ends >= starts,
  );
  return touched.length > 0
    ? { from: touched[0].name, to: touched[touched.length - 1].name }
    : null;
}

/** A color no course of the year has yet, if there is one. */
function nextColor(courses: Course[]) {
  const used = new Set(courses.map((course) => course.color));
  return (
    (["blue", "violet", "pink", "green", "orange", "teal", "red"] as const).find(
      (color) => !used.has(color),
    ) ?? "gray"
  );
}

/** The year at the top of the sidebar: which one, today's period and week, and the weeks as dots. */
function YearCard({
  years,
  year,
  today,
  onSwitch,
  onEdit,
  onAdd,
}: {
  years: Year[];
  year: Year;
  today: Day;
  onSwitch: (folder: string) => void;
  onEdit: () => void;
  onAdd: () => void;
}) {
  const ADD = "\nadd";
  const period = periodOn(year, today);
  const span: Span = period ?? year;
  const inside = today >= span.starts && today <= span.ends;
  const week = weekOf(span, today);
  const weeks = weeksIn(span);
  const where = !inside
    ? today < year.starts
      ? t("Starts {range}", { range: dayRange(year.starts, year.ends) })
      : t("Ended")
    : period
      ? t("{period}, week {week} of {weeks}", { period: period.name, week, weeks })
      : t("Week {week} of {weeks}", { week, weeks });

  return (
    <div className="mx-0.5 flex-none px-1.5 pt-1">
      <div className="flex items-center gap-1">
        <Select
          value={year.folder}
          onChange={(value) => (value === ADD ? onAdd() : onSwitch(value))}
          aria-label={t("Year")}
          className="h-7 min-w-0 flex-1 border-transparent bg-transparent px-1.5 text-[13px] font-medium hover:bg-accent"
          options={[
            ...years.map((one) => ({ value: one.folder, label: one.name })),
            { value: ADD, label: t("Add year…") },
          ]}
        />
        <button
          type="button"
          aria-label={t("Edit {year}", { year: year.name })}
          title={t("Edit year")}
          onClick={onEdit}
          className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Pencil className="size-3.5" aria-hidden />
        </button>
      </div>
      <p className="mt-1 px-1.5 text-xs text-muted-foreground">{where}</p>
      <p className="px-1.5 text-xs">{dayRange(span.starts, span.ends)}</p>
      {inside && (
        <div
          className="mt-2 flex gap-[3px] px-1.5"
          role="progressbar"
          aria-label={t("Weeks")}
          aria-valuemin={1}
          aria-valuemax={weeks}
          aria-valuenow={week}
        >
          {Array.from({ length: weeks }, (_, index) => (
            <span
              key={index}
              className={cn(
                "h-[3px] min-w-0 flex-1 rounded-full bg-border",
                index + 1 < week && "bg-tint-edge",
                index + 1 === week && "bg-tint",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** The periods of the year over the strip, and the whole year. */
function ScopeChips({
  year,
  chosen,
  onChoose,
}: {
  year: Year;
  /** The period shown, or "" for the whole year. */
  chosen: string;
  onChoose: (name: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={t("Weeks to show")}
      className="flex flex-wrap gap-1 px-5 pt-3"
    >
      {[...year.periods.map((period) => period.name), ""].map((name) => (
        <button
          key={name || "year"}
          type="button"
          role="radio"
          aria-checked={chosen === name}
          onClick={() => onChoose(name)}
          className={cn(
            "h-6 rounded-[5px] px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
            chosen === name && "bg-muted text-foreground",
          )}
        >
          {name || t("Whole year")}
        </button>
      ))}
    </div>
  );
}

/** The year's courses: those running in the period first, then the others, quieter. */
function CourseList({
  year,
  courses,
  period,
  filtered,
  onFilter,
  onAdd,
  onEdit,
  onMenu,
}: {
  year: Year;
  courses: Course[];
  period: Span | null;
  filtered: string | null;
  onFilter: (path: string) => void;
  onAdd: () => void;
  onEdit: (path: string) => void;
  onMenu: (event: React.MouseEvent, course: Course) => void;
}) {
  const now = (course: Course) => !period || runsIn(course, year, period);
  const sorted = [...courses.filter(now), ...courses.filter((course) => !now(course))];
  return (
    <section className="mt-4 flex min-h-0 flex-1 flex-col" aria-label={t("Curriculum")}>
      <div className="flex h-7 flex-none items-center px-2 text-xs text-muted-foreground">
        <span className="flex-1">{t("Curriculum")}</span>
        <button
          type="button"
          aria-label={t("Add to curriculum")}
          title={t("Add to curriculum")}
          onClick={onAdd}
          className="grid size-6 place-items-center rounded-md hover:bg-accent hover:text-foreground"
        >
          <Plus className="size-3.5" aria-hidden />
        </button>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {sorted.map((course) => (
          <li key={course.path} className="group relative">
            <button
              type="button"
              aria-pressed={filtered === course.path}
              onClick={() => onFilter(course.path)}
              onContextMenu={(event) => onMenu(event, course)}
              className={cn(
                "row w-full gap-2 px-2 pr-8 text-left",
                filtered === course.path && "row-active",
                !now(course) && "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "size-2 flex-none rounded-full",
                  !now(course) && "opacity-50",
                )}
                style={{ background: courseColor(course.color) }}
              />
              <span className="min-w-12 truncate" title={course.title}>
                {course.title}
              </span>
              {(course.internship?.where || course.periods) && (
                <span className="ml-auto min-w-0 shrink-[999] truncate text-2xs text-muted-foreground group-hover:invisible">
                  {course.internship?.where
                    ? course.internship.where
                    : course.periods!.from === course.periods!.to
                      ? course.periods!.from
                      : t("{from} to {to}", { ...course.periods! })}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={t("Edit {course}", { course: course.title })}
              title={course.internship ? t("Edit internship") : t("Edit course")}
              onClick={() => onEdit(course.path)}
              className="absolute top-0.5 right-1 grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100"
            >
              <Pencil className="size-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A degree with no year yet: its first one. */
function FirstYear({
  phone = false,
  onAdd,
}: {
  /** On the phone the form sits under the view's title, as wide as the screen. */
  phone?: boolean;
  onAdd: (year: Omit<Year, "folder">) => void;
}) {
  const [draft, setDraft] = useState<{
    name: string;
    starts: string;
    ends: string;
    periods: PeriodRow[];
  }>({ name: "", starts: "", ends: "", periods: [] });
  return (
    <div
      className={
        phone
          ? "phone-scroll px-5 pt-2 pb-6"
          : "grid min-h-0 flex-1 place-items-center overflow-y-auto p-6"
      }
    >
      <form
        className="w-full max-w-[420px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            !draft.name.trim() ||
            !draft.starts ||
            !draft.ends ||
            draft.ends < draft.starts
          )
            return;
          onAdd({
            name: draft.name.trim(),
            starts: draft.starts,
            ends: draft.ends,
            periods: draft.periods.map(({ name, starts, ends }) => ({
              name,
              starts,
              ends,
            })),
          });
        }}
      >
        <h2 className="text-sm font-semibold">{t("Add the first year")}</h2>
        <p className="mt-1 mb-3 text-[13px] text-muted-foreground">
          {t("A year has its own days, its periods and its courses.")}
        </p>
        <YearFields {...draft} autoFocus={!phone} onChange={setDraft} />
        <button type="submit" className={cn(PRIMARY_BUTTON, "mt-4")}>
          {t("Add year")}
        </button>
      </form>
    </div>
  );
}

function NavRow({
  icon,
  label,
  count,
  active = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn("row w-full gap-2 px-2 text-left", active && "row-active")}
    >
      <span className="flex-none text-muted-foreground [.row-active_&]:text-tint-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className="rounded-full bg-foreground/[0.06] px-1.5 text-2xs font-medium tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}
