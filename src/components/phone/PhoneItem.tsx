import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { CheckBox } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { courseColor } from "@/lib/labels";
import type { DatedItem } from "@/lib/tracker";
import { BinderChip, ITEM_ICONS, itemLink } from "../ItemParts";
import { NotesButton } from "../LectureNotes";
import { CalendarMark } from "../Platform";
import { TemplateMark } from "../AddTemplate";

/**
 * A reading, an exercise or a lecture on the phone: a box to tick it off (or the kind's icon),
 * its name, and its course with what else matters under it. A tap opens it.
 */
export function PhoneItem({
  entry,
  details,
  check,
  onToggle,
  onOpen,
}: {
  entry: DatedItem;
  /** After the course: the time and room, how far it is, when. */
  details: string[];
  /** A box to tick it off; without one, the kind's icon. */
  check: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { course, item } = entry;
  const done = item.done !== null;
  const Icon = ITEM_ICONS[item.kind];
  const quiz = item.quiz ? itemLink(item) : null;
  return (
    <div
      role="button"
      tabIndex={0}
      className="phone-item"
      data-done={check && done ? "" : undefined}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || event.key !== "Enter") return;
        event.preventDefault();
        onOpen();
      }}
    >
      {check ? (
        <CheckBox
          checked={done}
          label={
            done
              ? t("{name}, done", { name: item.title })
              : t("Mark {name} as done", { name: item.title })
          }
          onChange={onToggle}
        />
      ) : (
        <span className="phone-kind">
          <Icon aria-hidden />
        </span>
      )}
      <span className="phone-item-text">
        <span className="phone-item-title">{item.title}</span>
        <Meta color={courseColor(course.color)}>
          {[course.title, ...details].filter(Boolean).join(" · ")}
        </Meta>
      </span>
      <CalendarMark calendar={item.calendar} />
      <TemplateMark template={item.template} quiz={item.quiz} />
      <BinderChip item={item} />
      <NotesButton course={course} item={item} />
      {quiz && (
        <a
          href={quiz.href}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="grid size-9 flex-none place-items-center text-tint-foreground"
          aria-label={quiz.label}
        >
          <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </div>
  );
}

/** The line under a row's name: the course's color, then the text. */
export function Meta({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="phone-item-meta">
      <span className="phone-dot" style={{ background: color }} aria-hidden />
      <span>{children}</span>
    </span>
  );
}
