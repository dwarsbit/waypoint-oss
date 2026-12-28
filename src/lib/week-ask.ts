import type { ChatMessage, SendTurn, ToolSpec } from "@scholarkit/assistant";
import { AssistantError } from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import { languageName, notAllowedText } from "./plan";
import type { PlanChange, PlanInput, Week } from "./use-week";
import {
  hasTime,
  isAbout,
  kindAsked,
  movedBetween,
  sameWish,
  withWeek,
  type Planned,
  type StudySettings,
  type Wish,
  type Work,
} from "./week-plan";
import {
  addDays,
  dateOf,
  type DatedDeadline,
  type Day,
  type SittingKind,
} from "./year";

/**
 * The assistant in Plan my week, on our model (Plus and Pro). It never plans itself: what
 * someone asks becomes hours, wishes, times and days for the rules, and the rules plan the
 * week again. Estimates are checked by the person before they are used.
 */

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const KINDS: SittingKind[] = [
  "reading",
  "exercise",
  "lecture",
  "step",
  "review",
  "write",
  "revise",
  "meeting",
];
/** Earlier questions of the same week that go along, for "and Friday too". */
export const KEPT_TURNS = 3;

const DAY = { type: "string", enum: DAYS };
const THING = { type: "integer", description: "The number of a thing in the list." };
const MINUTES = { type: "integer", minimum: 0, maximum: 960 };

const CHANGE_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "change_week",
    description:
      "Changes what the student's week is planned with, and plans it again. Call it once, with everything the student asked for. Leave out what stays the same.",
    parameters: {
      type: "object",
      properties: {
        hours: {
          type: "array",
          description:
            "The study time of a day, in this week only. 0 keeps the day free.",
          items: {
            type: "object",
            properties: { day: DAY, minutes: MINUTES },
            required: ["day", "minutes"],
          },
        },
        avoid: {
          type: "array",
          description: "Work to keep off a day, such as no reading on Friday.",
          items: {
            type: "object",
            properties: {
              what: {
                type: "string",
                description: `A kind of work (${KINDS.join(", ")}), or the exact name of a course, a deadline or a thing in the list.`,
              },
              day: DAY,
            },
            required: ["what", "day"],
          },
        },
        first: {
          type: "array",
          description:
            "Work to do before the rest of the week: a kind of work, or the exact name of a course, a deadline or a thing in the list.",
          items: { type: "string" },
        },
        move: {
          type: "array",
          description: "A thing the student wants on a certain day.",
          items: {
            type: "object",
            properties: { thing: THING, day: DAY },
            required: ["thing", "day"],
          },
        },
        times: {
          type: "array",
          description: "How long a thing takes, when the student says so.",
          items: {
            type: "object",
            properties: { thing: THING, minutes: { ...MINUTES, minimum: 5 } },
            required: ["thing", "minutes"],
          },
        },
      },
    },
  },
};

const TIMES_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "estimate_times",
    description: "Hands over the estimates. Call it once, with every thing asked for.",
    parameters: {
      type: "object",
      properties: {
        times: {
          type: "array",
          items: {
            type: "object",
            properties: {
              thing: THING,
              minutes: { ...MINUTES, minimum: 5 },
              why: {
                type: "string",
                description: "What the estimate is based on, in at most ten words.",
              },
            },
            required: ["thing", "minutes", "why"],
          },
        },
      },
      required: ["times"],
    },
  },
};

const weekdayIn = (day: Day) => (dateOf(day).getDay() + 6) % 7;
const dayName = (day: Day) => DAYS[weekdayIn(day)];
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

function daysOf(planned: Planned[], key: string): string {
  const days = planned
    .filter((one) => one.key === key && !one.done)
    .map((one) => `${dayName(one.sitting.day)} ${one.sitting.minutes} min`);
  return days.length > 0 ? days.join(", ") : "no day yet";
}

/** What a kind of a thesis's work is about, for the model. */
const KIND_NOTES: Partial<Record<SittingKind, string>> = {
  write: "write, a chapter of the thesis",
  revise: "revise, with the feedback on the thesis",
  meeting: "meeting, to prepare",
};

/** One thing to do, for the model. */
function describe(work: Work, n: number, planned: Planned[]): string {
  const { towards } = work;
  return [
    `${n}. ${oneLine(work.title || "The supervisor")} (${KIND_NOTES[work.kind] ?? work.kind}, ${work.course.title})`,
    ...(work.words ? [`about ${work.words} words`] : []),
    `${work.minutes} min${work.guess ? ", a guess" : ""}`,
    ...(towards
      ? [
          `for ${oneLine(towards.title)}, due ${dayName(towards.due)} ${towards.due}${towards.time ? ` ${towards.time}` : ""}`,
        ]
      : []),
    `planned: ${daysOf(planned, work.key)}`,
  ].join("; ");
}

/** The week as the model reads it. */
function weekFacts(week: Week, deadlines: DatedDeadline[], today: Day): string {
  const sunday = addDays(week.monday, 6);
  const due = deadlines.filter(
    ({ deadline }) =>
      deadline.due >= week.monday &&
      deadline.due <= sunday &&
      deadline.status !== "handed-in",
  );
  const wishes = week.wishes.map((wish) =>
    wish.kind === "avoid"
      ? `- no ${wish.what} on ${DAYS[wish.weekday]}`
      : `- ${wish.what} first`,
  );
  return [
    `Today: ${dayName(today)} ${today}`,
    `The week: Monday ${week.monday} to Sunday ${sunday}`,
    `Study time:\n${week.hours
      .map((minutes, n) => {
        const day = addDays(week.monday, n);
        const used = week.planned
          .filter((one) => one.sitting.day === day)
          .reduce((sum, one) => sum + one.sitting.minutes, 0);
        return `- ${DAYS[n]}: ${minutes} min, ${used} min planned${day < today ? " (over)" : ""}`;
      })
      .join("\n")}`,
    `Things to do:\n${week.work.map((work, n) => describe(work, n + 1, week.planned)).join("\n") || "- nothing"}`,
    ...(due.length > 0
      ? [
          `Due this week:\n${due
            .map(
              ({ course, deadline }) =>
                `- ${oneLine(deadline.title)} (${course.title}): ${dayName(deadline.due)}${deadline.time ? ` ${deadline.time}` : ""}`,
            )
            .join("\n")}`,
        ]
      : []),
    ...(wishes.length > 0
      ? [`Asked for this week already:\n${wishes.join("\n")}`]
      : []),
  ].join("\n");
}

export interface AskedBefore {
  question: string;
  answer: string;
}

export function askMessages(
  week: Week,
  deadlines: DatedDeadline[],
  today: Day,
  language: string,
  question: string,
  before: AskedBefore[] = [],
): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You help a university student with the plan of one study week in Waypoint.",
        "Waypoint plans the week by fixed rules: no day gets more than its study time, and nothing lands after its deadline. You don't plan. You set what the rules work with: study time per day, work to keep off a day, work to do first, a day for a thing, and how long things take.",
        "When the student asks for a change, call change_week once with everything they asked for and only that. Days that are over can't change. For a lighter day, take about half its study time. Then you get what the rules made of it.",
        "Afterwards, say in one or two short sentences what changed and, if something no longer fits or stayed where it was, which thing and why. Name things and days, not numbers from the list. Don't offer more help.",
        "When the student asks a question about the week, answer it from the facts below in one to three short sentences, without calling the tool. When they ask for something you can't do here, such as adding a deadline, say so.",
        `Write plain text in ${languageName(language)}, or in the student's language if they write in another. Write times like "1 h 30 min".`,
        "",
        "The week now:",
        weekFacts(week, deadlines, today),
      ].join("\n"),
    },
    ...before.slice(-KEPT_TURNS).flatMap<ChatMessage>((turn) => [
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    ]),
    { role: "user", content: question },
  ];
}

export const list = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value)
    ? value.filter(
        (one): one is Record<string, unknown> => typeof one === "object" && !!one,
      )
    : [];
const weekdayOf = (value: unknown) =>
  typeof value === "string"
    ? DAYS.findIndex((day) => day.toLowerCase() === value.trim().toLowerCase())
    : -1;
const minutesOf = (value: unknown, least: number): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(960, Math.max(least, Math.round(value / 5) * 5))
    : null;

export function parse(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export interface AskedChange {
  input: PlanInput;
  /** The wishes that are new this week. */
  wishes: Wish[];
  /** The times that were set. */
  times: Array<{ work: Work; minutes: number }>;
  /** What couldn't be done, for the model. */
  problems: string[];
}

/** What the model asked for, as input for the rules; only what this week can take. */
export function readChange(
  args: Record<string, unknown>,
  week: Week,
  study: StudySettings,
  today: Day,
): AskedChange {
  const problems: string[] = [];
  const over = (weekday: number) => addDays(week.monday, weekday) < today;
  const thingOf = (value: unknown): Work | null => {
    const work = typeof value === "number" ? week.work[value - 1] : undefined;
    if (!work) problems.push(`There is no thing number ${String(value)}.`);
    return work ?? null;
  };
  const dayOf = (value: unknown): number | null => {
    const weekday = weekdayOf(value);
    if (weekday < 0) problems.push(`There is no day ${String(value)}.`);
    else if (over(weekday)) problems.push(`${DAYS[weekday]} is over.`);
    else return weekday;
    return null;
  };

  const hours: Partial<Record<number, number>> = {};
  for (const one of list(args.hours)) {
    const weekday = dayOf(one.day);
    const minutes = minutesOf(one.minutes, 0);
    if (weekday !== null && minutes !== null) hours[weekday] = minutes;
  }

  const wishes: Wish[] = [];
  const wish = (value: unknown, make: (what: string) => Wish) => {
    const asked = typeof value === "string" ? oneLine(value) : "";
    const kind = kindAsked(asked);
    // The list's own words may come with its brackets or number.
    const what = kind ?? asked;
    if (!what) return;
    if (!kind && !week.work.some((w) => isAbout(w, what)))
      return void problems.push(`Nothing this week is called "${what}".`);
    const next = make(what);
    if (![...week.wishes, ...wishes].some((one) => sameWish(one, next)))
      wishes.push(next);
  };
  for (const one of list(args.avoid)) {
    const weekday = dayOf(one.day);
    if (weekday !== null) wish(one.what, (what) => ({ kind: "avoid", what, weekday }));
  }
  if (Array.isArray(args.first))
    for (const one of args.first) wish(one, (what) => ({ kind: "first", what }));

  const pins = list(args.move).flatMap((one) => {
    const work = thingOf(one.thing);
    const weekday = dayOf(one.day);
    if (!work || weekday === null) return [];
    const day = addDays(week.monday, weekday);
    if (day > work.last) {
      problems.push(`"${work.title}" has to be done by ${dayName(work.last)}.`);
      return [];
    }
    return [{ key: work.key, day }];
  });
  const times = list(args.times).flatMap((one) => {
    const work = thingOf(one.thing);
    const minutes = minutesOf(one.minutes, 5);
    return work && minutes !== null && hasTime(work.kind) ? [{ work, minutes }] : [];
  });

  const changed = Object.keys(hours).length + wishes.length > 0;
  return {
    input: {
      ...(changed
        ? {
            study: withWeek(study, week.monday, (now) => ({
              hours: { ...now.hours, ...hours },
              wishes: [...now.wishes, ...wishes],
            })),
          }
        : {}),
      times,
      pins,
      // What comes first can only do so when the rest may move.
      fresh: wishes.some((one) => one.kind === "first"),
    },
    wishes,
    times,
    problems,
  };
}

/** What the rules made of it, for the model to tell the student. */
export function outcome(change: PlanChange, problems: string[]): string {
  const hours = change.hours.flatMap((minutes, n) =>
    minutes === change.hoursBefore[n]
      ? []
      : [`${DAYS[n]} from ${change.hoursBefore[n]} to ${minutes} min`],
  );
  const names = (days: Day[]) => days.map(dayName).join(" and ") || "no day";
  const moves = movedBetween(change.before, change.after).map(
    ({ planned, from, to }) =>
      `- ${oneLine(planned.title)}: from ${names(from)} to ${names(to)}`,
  );
  const perDay = change.hours.map((minutes, n) => {
    const mine = change.after.filter(
      (one) => one.sitting.day === addDays(change.monday, n),
    );
    const used = mine.reduce((sum, one) => sum + one.sitting.minutes, 0);
    return `- ${DAYS[n]} (${used} of ${minutes} min): ${mine.map((one) => oneLine(one.title)).join("; ") || "nothing"}`;
  });
  return [
    ...problems.map((problem) => `Not done: ${problem}`),
    hours.length > 0 ? `Study time: ${hours.join(", ")}` : "Study time: the same",
    moves.length > 0 ? `Moved:\n${moves.join("\n")}` : "Moved: nothing",
    `The week now:\n${perDay.join("\n")}`,
    change.left.length > 0
      ? `Doesn't fit: ${change.left.map(({ work, minutes }) => `${oneLine(work.title)} (${minutes} min)`).join(", ")}`
      : "Everything fits.",
  ].join("\n");
}

export interface WeekAnswer {
  text: string;
  change: (AskedChange & { done: PlanChange }) | null;
}

/**
 * Asks for a change to a week. `apply` plans it with what the model asked for; the model then
 * says what became of it.
 */
export async function askWeek(
  send: SendTurn,
  {
    week,
    study,
    deadlines,
    today,
    language,
    question,
    before,
    apply,
    onText,
    onChange,
    signal,
  }: {
    week: Week;
    study: StudySettings;
    deadlines: DatedDeadline[];
    today: Day;
    language: string;
    question: string;
    before?: AskedBefore[];
    apply: (input: PlanInput) => PlanChange;
    /** The answer as it comes in; what came before a change is replaced. */
    onText: (text: string) => void;
    onChange: (change: NonNullable<WeekAnswer["change"]>) => void;
    signal?: AbortSignal;
  },
): Promise<WeekAnswer> {
  const messages = askMessages(week, deadlines, today, language, question, before);
  const turn = async (tools: ToolSpec[]) => {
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
  const reply = await turn([CHANGE_TOOL]);
  const calls = reply.tool_calls ?? [];
  if (calls.length === 0) {
    if (!reply.content.trim()) throw new WeekAskError();
    return { text: reply.content.trim(), change: null };
  }
  if (signal?.aborted) return { text: "", change: null };
  onText("");
  const args = parse(
    calls.find((call) => call.function.name === "change_week")?.function.arguments ??
      "",
  );
  if (!args) throw new WeekAskError();
  const asked = readChange(args, week, study, today);
  const { input } = asked;
  const some = input.study || input.times?.length || input.pins?.length;
  const change = some ? { ...asked, done: apply(input) } : null;
  if (change) onChange(change);
  messages.push(
    { role: "assistant", content: reply.content, tool_calls: calls },
    ...calls.map<ChatMessage>((call, n) => ({
      role: "tool",
      tool_call_id: call.id,
      content:
        n > 0
          ? "Only one call is needed."
          : change
            ? outcome(change.done, asked.problems)
            : ["Nothing changed.", ...asked.problems].join("\n"),
    })),
  );
  try {
    const { content } = await turn([]);
    return { text: content.trim(), change };
  } catch (error) {
    // The week has changed: the card says how, also without the model's words.
    if (change) return { text: "", change };
    throw error;
  }
}

export interface Estimate {
  work: Work;
  minutes: number;
  why: string;
}

/** The things of a week that Waypoint guessed a time for. */
export const guessedIn = (week: Week) =>
  week.work.filter((work) => work.guess && hasTime(work.kind));

/** Asks how long the things without a time take. Nothing is changed. */
export async function estimateTimes(
  send: SendTurn,
  things: Work[],
  language: string,
  signal?: AbortSignal,
): Promise<Estimate[]> {
  const facts = things.map(({ kind, course, title, towards }, n) => {
    const others = towards?.steps
      .filter((step) => step.text !== title)
      .map((step) => oneLine(step.text));
    return [
      `${n + 1}. ${oneLine(title)} (${kind}, ${course.title})`,
      ...(towards
        ? [
            `for ${oneLine(towards.title)} (${towards.kind}${towards.length ? `, ${towards.length}` : ""}${towards.weight ? `, counts for ${towards.weight}` : ""})`,
          ]
        : []),
      ...(others?.length ? [`its other steps: ${others.join(", ")}`] : []),
      ...(towards?.notes.trim()
        ? [`notes: ${oneLine(towards.notes).slice(0, 400)}`]
        : []),
    ].join("; ");
  });
  const reply = await send(
    [
      {
        role: "system",
        content: [
          "You estimate how long study tasks take a university student, in minutes of focused work.",
          "Base each estimate on what the task says: its length, the number of words, pages or questions, and the other steps of the same work, which take their own time.",
          "Use whole steps of 15 or 30 minutes. Say in at most ten words what the estimate is based on, and don't make up numbers that aren't given.",
          `Write that in ${languageName(language)}.`,
          "Call estimate_times once with every task, and write nothing else.",
        ].join("\n"),
      },
      { role: "user", content: facts.join("\n") },
    ],
    [TIMES_TOOL],
    () => {},
    signal,
  );
  const call = reply.tool_calls?.find((one) => one.function.name === "estimate_times");
  const args = parse(
    call?.function.arguments ?? /\{[\s\S]*\}/.exec(reply.content)?.[0] ?? "",
  );
  const found = new Map<Work, Estimate>();
  for (const one of list(args?.times)) {
    const work = typeof one.thing === "number" ? things[one.thing - 1] : undefined;
    const minutes = minutesOf(one.minutes, 5);
    if (work && minutes !== null)
      found.set(work, {
        work,
        minutes,
        why: typeof one.why === "string" ? oneLine(one.why).slice(0, 120) : "",
      });
  }
  if (found.size === 0) throw new WeekAskError();
  return [...found.values()];
}

/** The model answered, but not with something Waypoint can use. */
export class WeekAskError extends Error {
  constructor() {
    super("The answer couldn't be read.");
    this.name = "WeekAskError";
  }
}

/** Why the assistant couldn't help with the week, for the person. */
export function weekProblem(error: unknown): string {
  if (error instanceof WeekAskError)
    return t("The assistant's answer couldn't be read. Try again.");
  if (!(error instanceof AssistantError)) return t("The assistant stopped. Try again.");
  switch (error.code) {
    case "signed_out":
      return t("Sign in to your Scholarkit account to use the assistant.");
    case "plus_needed":
      return t("The assistant comes with Plus and Pro. You can plan without it.");
    case "used_up":
      return t(
        "You've used this month's AI credits. You get new ones on the 1st, or buy extra credits to keep going.",
      );
    case "rate_limited":
      return t("Too many questions at once. Wait a moment.");
    case "too_long":
      return t("That question is too long. Shorten it and try again.");
    case "offline":
      return t("The server can't be reached. Check your connection.");
    case "not_allowed":
      return notAllowedText();
    case "off":
    case "model_unavailable":
      return t("The assistant isn't available right now. Try again later.");
    default:
      return t("The assistant stopped. Try again.");
  }
}
