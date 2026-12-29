import type { TaskPlace, TaskRequest, TaskResult } from "@scholarkit/account-menu";
import type { AssistantReply, ChatMessage, ToolSpec } from "@scholarkit/assistant";
import { taskProblem } from "@scholarkit/account-menu";
import { AssistantError, errorFromServer } from "@scholarkit/assistant";
import { ServerError } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { covers } from "./audit";
import { withDays } from "./labels";
import {
  addDays,
  isDay,
  type Course,
  type Day,
  type Deadline,
  type Step,
} from "./year";

/**
 * Work-back plans: the assistant on our model (Plus and Pro) drafts the steps towards a
 * deadline, each with the day it should be done by, from today to the day it is due. The
 * person checks them before any is added to the plan.
 */

/** The most steps a draft has. */
export const MAX_STEPS = 8;

const PLAN_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "write_plan",
    description: "Hands over the plan. Call it once, with every step.",
    parameters: {
      type: "object",
      properties: {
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
              by: {
                type: "string",
                description: "The day it should be done by, as YYYY-MM-DD.",
              },
            },
            required: ["text", "by"],
          },
        },
      },
      required: ["steps"],
    },
  },
};

/** The language's name in English, for the model: "Dutch" for "nl". */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? "English";
  } catch {
    return "English";
  }
}

const KIND_WORDS: Record<Deadline["kind"], string> = {
  exam: "an exam",
  "hand-in": "a piece of work to hand in",
  presentation: "a presentation",
};

/** What the model is asked: the deadline, the days there are, and what else is due then. */
export function planMessages(
  course: Course,
  deadline: Deadline,
  today: Day,
  language: string,
  others: Array<{ course: Course; deadline: Deadline }>,
): ChatMessage[] {
  const busy = others
    .filter(
      (other) =>
        other.deadline !== deadline &&
        other.deadline.status !== "handed-in" &&
        other.deadline.due >= today &&
        other.deadline.due <= deadline.due,
    )
    .map(
      (other) =>
        `- ${other.deadline.due}: ${other.deadline.title} (${other.course.title}${
          other.deadline.weight ? `, ${other.deadline.weight}` : ""
        })`,
    );
  const topics =
    deadline.kind === "exam"
      ? course.topics
          .filter((topic) => covers(deadline, topic))
          .map((topic) => topic.title)
      : [];
  const done = deadline.steps.map(
    (step) =>
      `- ${step.done ? "[done] " : ""}${step.text}${step.by ? ` (${step.by})` : ""}`,
  );
  const facts = [
    `Today: ${today}`,
    `Course: ${course.title}`,
    `Deadline: ${deadline.title}, ${KIND_WORDS[deadline.kind]}`,
    `Due: ${deadline.due}${deadline.time ? ` ${deadline.time}` : ""}`,
    ...(deadline.weight ? [`Counts for: ${deadline.weight}`] : []),
    ...(deadline.length ? [`Length: ${deadline.length}`] : []),
    ...(deadline.handIn ? [`Hand in: ${deadline.handIn}`] : []),
    ...(deadline.notes.trim()
      ? [`The student's notes:\n${deadline.notes.trim()}`]
      : []),
    ...(topics.length > 0
      ? [`Topics it covers:\n${topics.map((one) => `- ${one}`).join("\n")}`]
      : []),
    ...(done.length > 0 ? [`Steps the plan has already:\n${done.join("\n")}`] : []),
    ...(busy.length > 0 ? [`Other deadlines before it:\n${busy.join("\n")}`] : []),
  ];
  return [
    {
      role: "system",
      content: [
        "You draft work-back plans for university students: the steps that get a piece of work done by its deadline, worked out backwards from the day it is due.",
        `Write three to ${MAX_STEPS} steps, in order, each with the day it should be done by, from today to the due day. The last step is the deadline itself, on the due day.`,
        "Give each step enough days, more for the bigger ones, and keep the days around the other deadlines free where you can. Leave a little room before the due day.",
        "For an exam, plan revision by topic and a practice exam. For a presentation, plan the slides and a rehearsal. Leave out steps the plan has already.",
        "Write each step as a short instruction of two to eight words, without the day in it.",
        `Write the steps in ${languageName(language)}.`,
        "Call write_plan once with the whole plan, and write nothing else.",
      ].join("\n"),
    },
    { role: "user", content: facts.join("\n") },
  ];
}

/** The steps of the model's reply, between today and the due day, in order of their days. */
export function readPlan(reply: AssistantReply, today: Day, due: Day): Step[] {
  const call = reply.tool_calls?.find(
    (one) => one.function.name === PLAN_TOOL.function.name,
  );
  const text = call
    ? call.function.arguments
    : (/\{[\s\S]*\}/.exec(reply.content)?.[0] ?? "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PlanError();
  }
  const list = (parsed as { steps?: unknown })?.steps;
  if (!Array.isArray(list)) throw new PlanError();
  const latest = due < today ? today : due;
  const steps = list.flatMap((entry: Record<string, unknown>) => {
    const words = typeof entry?.text === "string" ? entry.text.trim() : "";
    if (!words) return [];
    const by =
      typeof entry?.by === "string" && isDay(entry.by.trim()) ? entry.by.trim() : null;
    return [
      {
        // The format joins a step and its day with " · ".
        text: withDays(words).replace(/\s+/g, " ").replace(/·/g, "-").slice(0, 160),
        by: by === null ? null : by < today ? today : by > latest ? latest : by,
        done: false,
      },
    ];
  });
  if (steps.length === 0) throw new PlanError();
  return steps
    .slice(0, MAX_STEPS)
    .sort((a, b) => (a.by ?? "9999").localeCompare(b.by ?? "9999"));
}

/** The model answered, but not with a plan Waypoint can read. */
export class PlanError extends Error {
  constructor() {
    super("The plan couldn't be read.");
    this.name = "PlanError";
  }
}

/** Starts work in the background, on our model. Rejects when it can't start. */
export type StartWork = (request: TaskRequest) => Promise<unknown>;

/** What a plan's task keeps: the deadline, by its course's path and its id. */
interface PlanData {
  course: string;
  id: string;
}

/** The task that asks our model for a plan towards a deadline. */
export const planTask = (
  place: TaskPlace,
  course: Course,
  deadline: Deadline,
  today: Day,
  language: string,
  others: Array<{ course: Course; deadline: Deadline }>,
): TaskRequest => ({
  app: "waypoint",
  kind: "plan",
  name: deadline.title.slice(0, 300),
  place,
  data: { course: course.path, id: deadline.id } satisfies PlanData,
  work: {
    kind: "turns",
    turns: [
      {
        messages: planMessages(course, deadline, today, language, others),
        tools: [PLAN_TOOL],
      },
    ],
  },
});

/** The steps of a task that is done, for the deadline as it is now. Throws without any. */
export function planFound(
  { data, answers }: Pick<TaskResult, "data" | "answers">,
  courses: Course[],
  today: Day,
): { course: Course; deadline: Deadline; steps: Step[] } {
  const { course: path, id } = data as unknown as PlanData;
  const course = courses.find((one) => one.path === path);
  const deadline = course?.deadlines.find((one) => one.id === id);
  if (!course || !deadline)
    throw new Error(t("The deadline these steps are for is gone."));
  const [answer] = answers;
  try {
    if (!answer || !("reply" in answer)) throw new PlanError();
    return { course, deadline, steps: readPlan(answer.reply, today, deadline.due) };
  } catch (error) {
    throw error instanceof PlanError ? new Error(planProblem(error)) : error;
  }
}

/** Whether a deadline can get a drafted plan: not handed in, and not past. */
export const canDraft = (deadline: Deadline, today: Day) =>
  deadline.status !== "handed-in" && deadline.due >= addDays(today, 1);

/** Whether a plan failed because the plan has no assistant: Free. */
export const planNeedsPlan = (error: unknown) =>
  (error instanceof AssistantError || error instanceof ServerError) &&
  error.code === "plus_needed";

/** Whether a plan failed because this month's AI credits are used: extra credits, or Pro on Plus. */
export const planUsedUp = (error: unknown) =>
  (error instanceof AssistantError && error.code === "used_up") ||
  (error instanceof ServerError && error.code === "assistant_used_up");

/** Why nothing reached the model: the person didn't allow sending to Mistral. */
export const notAllowedText = () =>
  t("Nothing was sent. Allow sending to Mistral to use the assistant.");

/** Why a plan couldn't be drafted, for the person. */
export function planProblem(error: unknown): string {
  // What the server says when the work can't start in the background.
  if (error instanceof ServerError) {
    const known = errorFromServer(error.code, error.message);
    return known.code === "failed"
      ? taskProblem({ problem: error })
      : planProblem(known);
  }
  if (error instanceof PlanError)
    return t("The assistant's plan couldn't be read. Try again.");
  if (!(error instanceof AssistantError)) return t("The assistant stopped. Try again.");
  switch (error.code) {
    case "signed_out":
      return t("Sign in to your Scholarkit account to draft a plan.");
    case "plus_needed":
      return t("Drafting a plan comes with Plus and Pro.");
    case "used_up":
      return t(
        "You've used this month's AI credits. You get new ones on the 1st, or buy extra credits to keep going.",
      );
    case "rate_limited":
      return t("Too many questions at once. Wait a moment.");
    case "too_long":
      return t("This deadline's notes are too long. Shorten them and try again.");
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
