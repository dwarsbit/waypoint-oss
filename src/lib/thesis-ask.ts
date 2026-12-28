import type { ChatMessage, SendTurn, ToolSpec } from "@scholarkit/assistant";
import { withDays } from "./labels";
import { languageName } from "./plan";
import {
  busiestWeek,
  handInOf,
  isOpen,
  movedDays,
  newChapter,
  PHASES,
  planAgain,
  stateOf,
  withChapterIds,
  wordsOf,
  type Chapter,
  type GivenUp,
  type Moved,
  type PhaseId,
  type Thesis,
  type ThesisCourse,
} from "./thesis";
import {
  KEPT_TURNS,
  list,
  oneLine,
  parse,
  WeekAskError,
  type AskedBefore,
} from "./week-ask";
import { addDays, dateOf, isDay, type Day, type Step } from "./year";

/**
 * The assistant on the Thesis page, on our model (Plus and Pro). It never sets the days itself:
 * what someone asks becomes what the rules work with, and the rules plan the thesis again. It
 * also suggests steps for a chapter, which the person checks before they are added. It never
 * writes a word of the thesis.
 */

/** The most steps it suggests for a chapter. */
const MAX_STEPS = 7;
const MAX_WORDS = 200_000;

const DATE = { type: "string", description: "A day, as YYYY-MM-DD." };
const DAYS = { type: "integer", minimum: 0, maximum: 90 };
const CHAPTER = {
  type: "integer",
  description: "The number of a chapter in the list.",
};
const PHASE = {
  type: "string",
  enum: PHASES,
  description: "The part of the thesis in which it is written.",
};
const DRAFT_BY = {
  type: "string",
  description:
    'The day the student wants the draft done, as YYYY-MM-DD, or "free" to let the rules choose again.',
};

const CHANGE_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "change_thesis",
    description:
      "Changes what the student's thesis is planned with, and plans the rest again. Call it once, with everything the student asked for. Leave out what stays the same.",
    parameters: {
      type: "object",
      properties: {
        hand_in: { ...DATE, description: "The new day the thesis is handed in." },
        supervisor: { type: "string", description: "The supervisor's name." },
        reads_in_days: {
          ...DAYS,
          description:
            "How many days the supervisor needs to read. 0 for no feedback at all.",
        },
        revise_in_days: {
          ...DAYS,
          description: "How many days the student revises after feedback.",
        },
        spare_days: {
          ...DAYS,
          description: "How many days before the hand-in everything is ready.",
        },
        words_an_hour: { type: "integer", minimum: 20, maximum: 2000 },
        away: {
          type: "array",
          description: "Days the supervisor reads nothing, to add.",
          items: {
            type: "object",
            properties: { from: DATE, to: DATE },
            required: ["from", "to"],
          },
        },
        not_away: {
          type: "array",
          description:
            "Days the supervisor was away and no longer is: numbers in the list.",
          items: { type: "integer" },
        },
        full_draft_by: DRAFT_BY,
        chapters: {
          type: "array",
          description: "What changes in a chapter that is there.",
          items: {
            type: "object",
            properties: {
              chapter: CHAPTER,
              title: { type: "string" },
              words: {
                type: "integer",
                description: "How many words it should have.",
              },
              written: {
                type: "integer",
                description: "How many words it has, when the student says so.",
              },
              phase: PHASE,
              draft_by: DRAFT_BY,
            },
            required: ["chapter"],
          },
        },
        add_chapters: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              words: { type: "integer" },
              phase: PHASE,
            },
            required: ["title", "words"],
          },
        },
        remove_chapters: { type: "array", items: CHAPTER },
        order: {
          type: "array",
          description:
            "The order the chapters are written in, when it changes: the numbers of all of them.",
          items: CHAPTER,
        },
      },
    },
  },
};

const STEPS_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "suggest_steps",
    description:
      "Suggests steps that get a chapter drafted, besides the writing itself. The student chooses which to keep. Call it when the student asks for steps or for help to start on a chapter.",
    parameters: {
      type: "object",
      properties: {
        chapter: CHAPTER,
        steps: {
          type: "array",
          minItems: 2,
          maxItems: MAX_STEPS,
          items: {
            type: "object",
            properties: {
              text: {
                type: "string",
                description: "The step, as a short instruction of two to eight words.",
              },
              by: DATE,
              minutes: {
                type: "integer",
                minimum: 15,
                maximum: 960,
                description: "How long it takes, in minutes.",
              },
            },
            required: ["text", "by"],
          },
        },
      },
      required: ["chapter", "steps"],
    },
  },
};

const dayText = (day: Day) =>
  `${dateOf(day).toLocaleDateString("en-US", { weekday: "short" })} ${day}`;
const optionalDay = (name: string, day: Day | null) =>
  day ? [`${name} ${dayText(day)}`] : [];

/** A chapter, for the model. */
function describe(chapter: Chapter, n: number): string {
  const { title, phase, written, words, draft, fixed, steps } = chapter;
  return [
    `${n}. ${oneLine(title)} (${phase}, ${stateOf(chapter).replace(/-/g, " ")})`,
    `${written} of ${words} words`,
    ...(chapter.done
      ? [`done ${chapter.done}`]
      : [
          ...(draft
            ? [`draft by ${dayText(draft)}${fixed ? ", chosen by the student" : ""}`]
            : []),
          ...optionalDay("sent", chapter.sent),
          ...optionalDay("feedback back by", chapter.feedback),
          ...optionalDay("revised by", chapter.revised),
        ]),
    ...(steps.length > 0
      ? [
          `steps: ${steps.map((step) => `${oneLine(step.text)}${step.done ? " (done)" : ""}`).join(", ")}`,
        ]
      : []),
  ].join("; ");
}

/** The thesis as the model reads it. */
function thesisFacts(course: ThesisCourse, today: Day): string {
  const { thesis } = course;
  const { full } = thesis;
  const handIn = handInOf(course);
  const { written, words } = wordsOf(thesis);
  const busiest = busiestWeek(thesis, today);
  const milestones = course.deadlines.filter(
    (one) => one !== handIn && one.status !== "handed-in" && one.due >= today,
  );
  const meetings = thesis.meetings.filter((one) => one.day >= today).slice(0, 6);
  return [
    `Today: ${dayText(today)}`,
    `Thesis: ${oneLine(course.title)}, ${thesis.kind === "own-data" ? "with the student's own data" : "chapter by chapter"}`,
    `Started: ${thesis.starts}`,
    `Hand in: ${handIn ? dayText(handIn.due) : "no day yet"}`,
    `Supervisor: ${thesis.supervisor || "not named"}, reads in ${thesis.reads} days`,
    ...(thesis.away.length > 0
      ? [
          `The supervisor is away:\n${thesis.away.map((one, n) => `${n + 1}. ${one.starts} to ${one.ends}`).join("\n")}`,
        ]
      : []),
    `Written: ${written} of ${words} words. The busiest week from now has about ${busiest.words}.`,
    `Chapters, in the order they are written:\n${thesis.chapters.map((one, n) => describe(one, n + 1)).join("\n") || "- none"}`,
    `Full draft: ${
      [
        ...optionalDay("by", full.draft),
        ...(full.fixed ? ["chosen by the student"] : []),
        ...optionalDay("sent", full.sent),
        ...optionalDay("feedback back by", full.feedback),
        ...optionalDay("revised by", full.revised),
      ].join("; ") || "no day"
    }`,
    ...(milestones.length > 0
      ? [
          `Other deadlines of the thesis:\n${milestones.map((one) => `- ${oneLine(one.title)}: ${dayText(one.due)}`).join("\n")}`,
        ]
      : []),
    ...(meetings.length > 0
      ? [`Next meetings: ${meetings.map((one) => one.day).join(", ")}`]
      : []),
  ].join("\n");
}

export function askMessages(
  course: ThesisCourse,
  today: Day,
  language: string,
  question: string,
  before: AskedBefore[] = [],
): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You help a university student with the plan of their thesis in Waypoint.",
        "Waypoint works out the days by fixed rules, back from the day the thesis is handed in: a draft day for each chapter, time for the supervisor to read and time to revise. You don't work out days. You set what the rules work with: the hand-in day, how long the supervisor reads and when they are away, the chapters with their words and order, and a draft day the student wants themselves.",
        "When the student asks for a change, call change_thesis once with everything they asked for and only that. Then you get what the rules made of it.",
        "When the student asks for steps for a chapter, call suggest_steps with three to six concrete steps that fit that chapter of this thesis, each done before the chapter's draft day, none in the past, and none that it has already. Leave the writing itself out: Waypoint plans that.",
        "Afterwards, say in one or two short sentences what changed and, if there is less time for something or a request wasn't possible, what and why. Name chapters and days, not numbers from the list. Don't offer more help.",
        "When the student asks a question about the plan, answer it from the facts below in one to three short sentences, without a tool.",
        "You never write, rewrite or judge text of the thesis. When the student asks for that, say that Waypoint only plans, and that writing is up to them. When they ask for something else you can't do here, such as adding a meeting, say so.",
        `Write plain text in ${languageName(language)}, or in the student's language if they write in another.`,
        "",
        "The plan now:",
        thesisFacts(course, today),
      ].join("\n"),
    },
    ...before.slice(-KEPT_TURNS).flatMap<ChatMessage>((turn) => [
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    ]),
    { role: "user", content: question },
  ];
}

const whole = (value: unknown, least: number, most: number): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(most, Math.max(least, Math.round(value)))
    : null;
const dayIn = (value: unknown): Day | null =>
  typeof value === "string" && isDay(value.trim()) ? value.trim() : null;
const phaseIn = (value: unknown) => PHASES.find((phase) => phase === value);

export interface AskedThesis {
  /** The course with what was asked and its days planned again; null when nothing changes. */
  after: ThesisCourse | null;
  /** The days that moved. */
  moved: Moved[];
  /** Each chapter before and after; null before one that is new, and after one that is gone. */
  chapters: Array<{ before: Chapter | null; after: Chapter | null }>;
  gaveUp: GivenUp[];
  /** What couldn't be done, for the model. */
  problems: string[];
}

/**
 * What the model asked for, in the course, with the rest planned again by the rules. The
 * model's numbers are those of the thesis it was shown, which may have changed since.
 */
export function changeThesis(
  args: Record<string, unknown>,
  course: ThesisCourse,
  today: Day,
  shown: Thesis = course.thesis,
): AskedThesis {
  const problems: string[] = [];
  const handIn = handInOf(course);
  let { deadlines } = course;
  let thesis: Thesis = { ...course.thesis };
  let changed = false;
  const set = (next: Partial<Thesis>) => {
    thesis = { ...thesis, ...next };
    changed = true;
  };
  const chapterOf = (value: unknown): Chapter | null => {
    const id = typeof value === "number" ? shown.chapters[value - 1]?.id : undefined;
    const found = thesis.chapters.find((one) => one.id === id);
    if (!found) problems.push(`There is no chapter number ${String(value)}.`);
    return found ?? null;
  };

  let due = handIn?.due ?? null;
  if (args.hand_in !== undefined) {
    const day = dayIn(args.hand_in);
    if (!day || day <= today || day <= thesis.starts)
      problems.push(`The thesis can't be handed in on ${String(args.hand_in)}.`);
    else if (!handIn) problems.push("The thesis has no hand-in deadline to move.");
    else if (day !== handIn.due) {
      due = day;
      deadlines = deadlines.map((one) =>
        one.id === handIn.id ? { ...one, due: day } : one,
      );
      changed = true;
    }
  }
  if (typeof args.supervisor === "string" && args.supervisor.trim())
    set({ supervisor: oneLine(args.supervisor).slice(0, 80) });
  const reads = whole(args.reads_in_days, 0, 90);
  if (reads !== null) set({ reads });
  const revise = whole(args.revise_in_days, 0, 90);
  if (revise !== null) set({ revise });
  const spare = whole(args.spare_days, 0, 90);
  if (spare !== null) set({ spare });
  const wordsAnHour = whole(args.words_an_hour, 20, 2000);
  if (wordsAnHour !== null) set({ wordsAnHour });

  if (Array.isArray(args.not_away)) {
    const numbers = new Set(args.not_away);
    const gone = shown.away.filter((_, n) => numbers.has(n + 1));
    const away = thesis.away.filter(
      (one) =>
        !gone.some(({ starts, ends }) => one.starts === starts && one.ends === ends),
    );
    if (away.length < thesis.away.length) set({ away });
  }
  for (const one of list(args.away)) {
    const [starts, ends] = [dayIn(one.from), dayIn(one.to)];
    if (!starts || !ends || ends < starts)
      problems.push(`${String(one.from)} to ${String(one.to)} aren't days.`);
    else
      set({
        away: [...thesis.away, { starts, ends }].sort((a, b) =>
          a.starts.localeCompare(b.starts),
        ),
      });
  }

  /** A draft day the student chose; undefined when it can't be. */
  const chosen = (value: unknown, name: string): Day | null | undefined => {
    if (typeof value === "string" && value.trim().toLowerCase() === "free") return null;
    const day = dayIn(value);
    if (day && day >= today && (!due || day <= due)) return day;
    problems.push(
      `The draft of ${name} can't be due on ${String(value)}: it has to be from today to the hand-in.`,
    );
    return undefined;
  };
  if (args.full_draft_by !== undefined) {
    if (thesis.full.sent) problems.push("The full draft was sent already.");
    else {
      const day = chosen(args.full_draft_by, "the full draft");
      if (day !== undefined)
        set({
          full: {
            ...thesis.full,
            draft: day ?? thesis.full.draft,
            fixed: day !== null,
          },
        });
    }
  }
  for (const one of list(args.chapters)) {
    const chapter = chapterOf(one.chapter);
    if (!chapter) continue;
    const next: Partial<Chapter> = {};
    if (typeof one.title === "string" && one.title.trim())
      next.title = oneLine(one.title).slice(0, 120);
    const words = whole(one.words, 0, MAX_WORDS);
    if (words !== null) next.words = words;
    const written = whole(one.written, 0, MAX_WORDS);
    if (written !== null) {
      // The words of a page are counted there.
      if (chapter.document)
        problems.push(`The words of ${chapter.title} are counted in its document.`);
      else next.written = written;
    }
    const phase = phaseIn(one.phase);
    if (phase) next.phase = phase;
    if (one.draft_by !== undefined) {
      if (!isOpen(chapter)) problems.push(`${chapter.title} is drafted already.`);
      else {
        const day = chosen(one.draft_by, chapter.title);
        if (day !== undefined) {
          next.draft = day ?? chapter.draft;
          next.fixed = day !== null;
        }
      }
    }
    if (Object.keys(next).length > 0)
      set({
        chapters: thesis.chapters.map((now) =>
          now.id === chapter.id ? { ...now, ...next } : now,
        ),
      });
  }
  if (Array.isArray(args.remove_chapters))
    for (const one of args.remove_chapters) {
      const chapter = chapterOf(one);
      if (!chapter) continue;
      if (!isOpen(chapter))
        problems.push(`${chapter.title} is drafted already, so it stays.`);
      else if (thesis.chapters.length === 1)
        problems.push("A thesis needs at least one chapter.");
      else set({ chapters: thesis.chapters.filter(({ id }) => id !== chapter.id) });
    }
  if (Array.isArray(args.order)) {
    const rank = new Map(
      args.order.flatMap((one, n) => {
        const id = chapterOf(one)?.id;
        return id === undefined ? [] : [[id, n] as const];
      }),
    );
    // What it leaves out comes after, in the order it had.
    const place = (one: Chapter) => rank.get(one.id) ?? rank.size;
    if (rank.size > 1)
      set({ chapters: [...thesis.chapters].sort((a, b) => place(a) - place(b)) });
  }
  for (const one of list(args.add_chapters)) {
    const title = typeof one.title === "string" ? oneLine(one.title).slice(0, 120) : "";
    if (!title) continue;
    const phase: PhaseId = phaseIn(one.phase) ?? "write";
    const words = whole(one.words, 0, MAX_WORDS) ?? 1000;
    const taken = new Set(thesis.chapters.map(({ id }) => id));
    let id = title;
    for (let n = 2; taken.has(id); n++) id = `${title} (${n})`;
    set({ chapters: [...thesis.chapters, { ...newChapter(title, words, phase), id }] });
  }
  if (!changed) return { after: null, moved: [], chapters: [], gaveUp: [], problems };

  // Chapters are kept by the part of the thesis they belong to.
  const chapters = PHASES.flatMap((phase) =>
    thesis.chapters.filter((one) => one.phase === phase),
  );
  const { course: planned, gaveUp } = planAgain(
    { ...course, deadlines, thesis: { ...thesis, chapters } },
    today,
  );
  // A chapter is known by its name, as in the file: one that got another name gets its id.
  const named = withChapterIds(planned.thesis.chapters);
  const idNow = new Map(planned.thesis.chapters.map(({ id }, n) => [id, named[n].id]));
  return {
    after: { ...planned, thesis: { ...planned.thesis, chapters: named } },
    moved: movedDays(course.thesis, planned.thesis).map((one) => ({
      ...one,
      chapter: one.chapter === null ? null : (idNow.get(one.chapter) ?? one.chapter),
    })),
    chapters: [
      ...planned.thesis.chapters.map(({ id }, n) => ({
        before: course.thesis.chapters.find((one) => one.id === id) ?? null,
        after: named[n],
      })),
      ...course.thesis.chapters
        .filter(({ id }) => !idNow.has(id))
        .map((before) => ({ before, after: null })),
    ],
    gaveUp,
    problems,
  };
}

const GIVEN_UP: Record<GivenUp, string> = {
  spare: "there are no spare days before the hand-in",
  "chapter-feedback":
    "there is no time for feedback per chapter: it goes in with the full draft",
  "full-feedback": "there is no time for feedback on the full draft",
};
const MOVED: Record<Moved["what"], string> = {
  draft: "draft",
  feedback: "feedback back",
  revised: "revised",
};

/** What the rules made of it, for the model to tell the student. */
function outcome(
  before: ThesisCourse,
  { after, moved, gaveUp, problems }: AskedThesis,
  today: Day,
): string {
  const failed = problems.map((problem) => `Not done: ${problem}`);
  if (!after) return ["Nothing changed.", ...failed].join("\n");
  const names = new Map(after.thesis.chapters.map((one) => [one.id, one.title]));
  const lines = moved.map(
    ({ chapter, what, from, to }) =>
      `- ${chapter === null ? "Full draft" : oneLine(names.get(chapter) ?? "")}, ${MOVED[what]}: ${from ?? "no day"} to ${to ?? "no day"}`,
  );
  const [was, now] = [before, after].map(
    ({ thesis }) => busiestWeek(thesis, today).words,
  );
  return [
    ...failed,
    lines.length > 0
      ? `Days that moved:\n${lines.join("\n")}`
      : "No day had to move. What was asked is saved.",
    ...gaveUp.map((one) => `Note: ${GIVEN_UP[one]}.`),
    `The busiest week goes from about ${was} to about ${now} words.`,
    "The plan now:",
    thesisFacts(after, today),
  ].join("\n");
}

export interface SuggestedSteps {
  /** The chapter's id. */
  chapter: string;
  steps: Step[];
}

/** The steps the model suggests for a chapter: only days that chapter still has. */
export function readSteps(
  args: Record<string, unknown>,
  course: ThesisCourse,
  today: Day,
): SuggestedSteps | null {
  const chapter =
    typeof args.chapter === "number" ? course.thesis.chapters[args.chapter - 1] : null;
  if (!chapter) return null;
  const last = chapter.draft && chapter.draft >= today ? chapter.draft : null;
  const has = new Set(chapter.steps.map((one) => oneLine(one.text).toLowerCase()));
  const steps = list(args.steps).flatMap<Step>((one) => {
    const text =
      typeof one.text === "string" ? withDays(oneLine(one.text)).slice(0, 160) : "";
    if (!text || has.has(text.toLowerCase())) return [];
    has.add(text.toLowerCase());
    const asked = dayIn(one.by) ?? last;
    const by =
      asked === null
        ? null
        : asked < today
          ? today
          : last && asked > last
            ? last
            : asked;
    const minutes = whole(one.minutes, 15, 960);
    return [
      {
        text,
        by,
        done: false,
        takes: minutes === null ? null : Math.round(minutes / 15) * 15,
      },
    ];
  });
  steps.sort((a, b) => (a.by ?? "9999").localeCompare(b.by ?? "9999"));
  return steps.length > 0
    ? { chapter: chapter.id, steps: steps.slice(0, MAX_STEPS) }
    : null;
}

export interface ThesisAnswer {
  text: string;
  /** What was changed, once it is. */
  change: (AskedThesis & { before: ThesisCourse; after: ThesisCourse }) | null;
  /** Steps to choose from. */
  steps: SuggestedSteps | null;
}

/**
 * Asks for a change to a thesis. `apply` saves the course as the rules planned it again; the
 * model then says what became of it. Steps are only suggested: nothing is saved.
 */
export async function askThesis(
  send: SendTurn,
  {
    course,
    latest = () => course,
    today,
    language,
    question,
    before,
    apply,
    onText,
    onChange,
    signal,
  }: {
    course: ThesisCourse;
    /** The course as it is once the answer is in. */
    latest?: () => ThesisCourse;
    today: Day;
    language: string;
    question: string;
    before?: AskedBefore[];
    apply: (after: ThesisCourse) => void;
    /** The answer as it comes in; what came before a change is replaced. */
    onText: (text: string) => void;
    onChange: (change: NonNullable<ThesisAnswer["change"]>) => void;
    signal?: AbortSignal;
  },
): Promise<ThesisAnswer> {
  const messages = askMessages(course, today, language, question, before);
  const turn = (tools: ToolSpec[]) => {
    let text = "";
    return send(
      messages,
      tools,
      (delta) => {
        text += delta;
        if (!signal?.aborted) onText(text);
      },
      signal,
    );
  };
  const reply = await turn([CHANGE_TOOL, STEPS_TOOL]);
  const calls = reply.tool_calls ?? [];
  const nothing = { text: "", change: null, steps: null };
  if (calls.length === 0) {
    if (!reply.content.trim()) throw new WeekAskError();
    return { ...nothing, text: reply.content.trim() };
  }
  if (signal?.aborted) return nothing;
  onText("");
  const argsOf = (name: string) =>
    parse(calls.find((call) => call.function.name === name)?.function.arguments ?? "");
  const args = argsOf("change_thesis");
  if (!args) {
    const steps = readSteps(argsOf("suggest_steps") ?? {}, course, today);
    if (!steps) throw new WeekAskError();
    return { text: reply.content.trim(), change: null, steps };
  }
  const now = latest();
  const asked = changeThesis(args, now, today, course.thesis);
  const change = asked.after ? { ...asked, before: now, after: asked.after } : null;
  if (change) {
    apply(change.after);
    onChange(change);
  }
  messages.push(
    { role: "assistant", content: reply.content, tool_calls: calls },
    ...calls.map<ChatMessage>((call) => ({
      role: "tool",
      tool_call_id: call.id,
      content:
        call.function.name === "change_thesis"
          ? outcome(now, asked, today)
          : "Not now: ask for steps apart from a change.",
    })),
  );
  try {
    const { content } = await turn([]);
    return { text: content.trim(), change, steps: null };
  } catch (error) {
    // The plan has changed: the card says how, also without the model's words.
    if (change) return { ...nothing, change };
    throw error;
  }
}

/** The chapter that is drafted next, when it has no steps yet and there is time for some. */
export function needsSteps(course: ThesisCourse, today: Day): Chapter | null {
  const next = course.thesis.chapters.find(
    (one) => isOpen(one) && one.draft && one.draft >= addDays(today, 5),
  );
  return next && next.steps.length === 0 ? next : null;
}
