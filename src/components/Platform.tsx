import { createContext, useContext, useState } from "react";
import { RotateCcw } from "lucide-react";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatDate, formatList, t, tn } from "@scholarkit/i18n";
import { SettingsRow } from "@scholarkit/settings";
import { courseColor, shortDay } from "@/lib/labels";
import { platformName, unseen, unseenChanges } from "@/lib/platform";
import type { PlatformSync } from "@/lib/use-platform";
import type { CalendarRef, Course } from "@/lib/year";
import { INPUT } from "./Forms";

const PILL = "inline-flex h-5 items-center rounded-[5px] px-1.5 text-2xs font-semibold";

/** "08:12": when the calendar was checked. */
const clock = (at: number) =>
  formatDate(new Date(at), { hour: "2-digit", minute: "2-digit" });

/** The learning platform's name, for the marks: "Brightspace", or null for one Waypoint can't tell. */
export const PlatformName = createContext<string | null>(null);

/** What the platform changed on a deadline or an item, until it is seen. */
export function CalendarMark({ calendar }: { calendar?: CalendarRef | null }) {
  const name = useContext(PlatformName);
  const change = calendar?.change;
  if (!change) return null;
  if (change.kind === "removed")
    return (
      <span
        className={cn(PILL, "flex-none bg-destructive/10 text-destructive")}
        title={t("It may be cancelled. Waypoint keeps it until you delete it.")}
      >
        {name ? t("Not on {platform}", { platform: name }) : t("Not on your platform")}
      </span>
    );
  return change.kind === "new" ? (
    <span className={cn(PILL, "flex-none bg-success/10 text-success")}>{t("New")}</span>
  ) : (
    <span
      className={cn(PILL, "flex-none bg-warning/10 text-warning")}
      title={t("Was {day}", { day: shortDay(change.from) })}
    >
      {t("Changed")}
    </span>
  );
}

/** A moved deadline's day then, struck through, before its new one: moved by the platform or the template. */
export function MovedFrom({
  calendar,
  template,
}: {
  calendar?: CalendarRef | null;
  template?: CalendarRef | null;
}) {
  const change =
    calendar?.change?.kind === "moved" ? calendar.change : template?.change;
  if (change?.kind !== "moved") return null;
  return (
    <span className="mr-1.5 text-muted-foreground line-through">
      <span className="sr-only">{t("Was")} </span>
      {shortDay(change.from)}
    </span>
  );
}

/**
 * What the platform changed that isn't seen yet, over Deadlines and the Tracker: "Brightspace
 * changed 3 deadlines: 1 new, 1 moved, 1 removed." Mark as seen takes the marks off.
 */
export function PlatformBanner({
  courses,
  sync,
  onSeen,
}: {
  courses: Course[];
  sync: PlatformSync;
  onSeen: () => void;
}) {
  const counts = unseenChanges(courses);
  const total = counts.deadlines + counts.items;
  if (total === 0) return null;
  const name = platformName(sync.link);
  const what =
    counts.items === 0
      ? tn(counts.deadlines, "{count} deadline", "{count} deadlines")
      : counts.deadlines === 0
        ? tn(
            counts.items,
            "{count} thing in the tracker",
            "{count} things in the tracker",
          )
        : t("{deadlines} and {items}", {
            deadlines: tn(counts.deadlines, "{count} deadline", "{count} deadlines"),
            items: tn(
              counts.items,
              "{count} thing in the tracker",
              "{count} things in the tracker",
            ),
          });
  const parts = formatList(
    [
      counts.added ? t("{count} new", { count: counts.added }) : "",
      counts.moved ? t("{count} moved", { count: counts.moved }) : "",
      counts.removed ? t("{count} removed", { count: counts.removed }) : "",
    ].filter(Boolean),
  );
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]"
    >
      <RotateCcw className="size-3.5 flex-none text-tint-foreground" aria-hidden />
      <span className="min-w-0 flex-1 basis-60">
        <span className="font-semibold">
          {name
            ? t("{platform} changed {what}", { platform: name, what })
            : t("Your learning platform changed {what}", { what })}
        </span>
        : {parts}.
      </span>
      {sync.checkedAt && (
        <span className="text-xs text-muted-foreground">
          {t("Checked {time}", { time: clock(sync.checkedAt) })}
        </span>
      )}
      <button type="button" className={BUTTON} onClick={onSeen}>
        {t("Mark as seen")}
      </button>
    </div>
  );
}

/**
 * Asks once where the events go that no course fits: each label the platform gives them, a
 * course, or none of them. Events of a course of none are left out from then on.
 */
export function PlacementDialog({
  sync,
  courses,
  onClose,
}: {
  sync: PlatformSync;
  courses: Course[];
  onClose: () => void;
}) {
  const name = platformName(sync.link);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return (
    <Dialog
      title={
        name
          ? t("Which courses are these on {platform}?", { platform: name })
          : t("Which courses are these?")
      }
      onClose={onClose}
    >
      <div className="mt-1 w-[520px] max-w-full">
        <ul className="mt-3 flex flex-col divide-y rounded-lg border">
          {sync.unplaced.map((group) => (
            <li key={group.label} className="flex flex-col gap-2 px-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">
                  {group.label}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {tn(group.count, "{count} event", "{count} events")}
                  {" · "}
                  {formatList(group.examples)}
                </span>
              </span>
              <Select
                value={answers[group.label] ?? ""}
                onChange={(value) =>
                  setAnswers((current) => ({ ...current, [group.label]: value }))
                }
                placeholder={t("Choose a course")}
                aria-label={t("Course of {label}", { label: group.label })}
                className="w-full"
                options={[
                  ...courses.map((course) => ({
                    value: course.path,
                    label: course.title,
                    before: (
                      <span
                        className="size-2 rounded-full"
                        style={{ background: courseColor(course.color) }}
                      />
                    ),
                  })),
                  { value: "-", label: t("None of my courses") },
                ]}
              />
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Later")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON}
            disabled={Object.values(answers).every((value) => !value)}
            onClick={() => {
              sync.place(
                Object.entries(answers)
                  .filter(([, value]) => value)
                  .map(([label, value]) => ({
                    label,
                    course: value === "-" ? null : value,
                  })),
              );
              onClose();
            }}
          >
            {t("Save")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

const SMALL = "h-7 px-2.5 text-xs";

/** Where each platform gives its calendar link, step by step. */
export const LINK_STEPS = (): Array<{ name: string; steps: string[] }> => [
  {
    name: "Brightspace",
    steps: [
      t("Open Calendar, then Settings."),
      t("Tick Enable Calendar Feeds and save."),
      t("Choose Subscribe and copy the link."),
    ],
  },
  {
    name: "Canvas",
    steps: [
      t("Open Calendar."),
      t("Choose Calendar Feed at the bottom right and copy the link."),
    ],
  },
  {
    name: "Moodle",
    steps: [
      t("Open Calendar, then Import or export calendars, then Export calendar."),
      t("Pick all events and the longest period."),
      t("Choose Get calendar URL and copy the link."),
    ],
  },
  {
    name: "Blackboard",
    steps: [
      t("Open Calendar, then the settings icon."),
      t("Choose Share calendar and copy the link."),
    ],
  },
];

/** Whether a text is a link a calendar can be read from. */
export const isCalendarLink = (text: string) =>
  /^(https?|webcals?):\/\/\S+$/i.test(text.trim());

/**
 * Settings, Calendar: the learning platform's calendar link, checked when Waypoint opens and
 * every three hours while it is open. Give it the link as its key, so a new link starts afresh.
 */
export function PlatformSettings({ sync }: { sync: PlatformSync }) {
  const [draft, setDraft] = useState(sync.link);
  const [editing, setEditing] = useState(!sync.link);
  const name = platformName(sync.link);
  const valid = isCalendarLink(draft);

  return (
    <SettingsRow
      label={t("Learning platform")}
      description={t(
        "Paste the calendar link of Brightspace, Canvas, Moodle or Blackboard. Waypoint adds new deadlines and lectures, marks the ones that moved and flags the ones that are gone. Your notes and plans stay.",
      )}
    >
      {editing ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) sync.setLink(draft);
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="https://"
            aria-label={t("Calendar link")}
            className={cn(INPUT, "h-7 min-w-0 flex-1 text-xs")}
            spellCheck={false}
          />
          {sync.link && (
            <button
              type="button"
              className={cn(BUTTON, SMALL)}
              onClick={() => setEditing(false)}
            >
              {t("Cancel")}
            </button>
          )}
          <button type="submit" className={cn(PRIMARY_BUTTON, SMALL)} disabled={!valid}>
            {t("Save")}
          </button>
        </form>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 text-xs">
            <span className="font-medium">{name ?? t("Calendar link")}</span>
            <span className="text-muted-foreground">
              {" · "}
              {sync.checking
                ? t("Checking…")
                : sync.checkedAt
                  ? t("Checked {time}", { time: clock(sync.checkedAt) })
                  : t("Not checked yet")}
            </span>
          </span>
          <button
            type="button"
            className={cn(BUTTON, SMALL)}
            disabled={sync.checking}
            onClick={() => void sync.check()}
          >
            {t("Check now")}
          </button>
          <button
            type="button"
            className={cn(BUTTON, SMALL)}
            onClick={() => setEditing(true)}
          >
            {t("Change link")}
          </button>
          <button
            type="button"
            className={cn(BUTTON, SMALL)}
            onClick={() => sync.setLink("")}
          >
            {t("Remove")}
          </button>
        </div>
      )}
      {sync.problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {sync.problem}
        </p>
      )}
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">
          {t("Where to find the link")}
        </summary>
        <ul className="mt-1.5 flex flex-col gap-1">
          {LINK_STEPS().map((one) => (
            <li key={one.name}>
              <span className="font-medium text-foreground">{one.name}</span>:{" "}
              {one.steps.join(" ")}
            </li>
          ))}
        </ul>
        <p className="mt-1.5">
          {t(
            "The link is private: anyone who has it can see your platform's calendar.",
          )}
        </p>
      </details>
    </SettingsRow>
  );
}

/** Whether any change is still to be seen. */
export const hasUnseen = (calendar?: CalendarRef | null) => unseen(calendar?.change);
