import type { ReactNode } from "react";
import {
  BellRing,
  CalendarSync,
  FileText,
  Mail,
  MonitorSmartphone,
  X,
} from "lucide-react";
import { DownloadApps } from "@scholarkit/account-menu";
import { t, tn } from "@scholarkit/i18n";

/** A thing left to set up: what it is, and the button that does it. */
function Left({
  icon,
  name,
  text,
  action,
  onClick,
}: {
  icon: ReactNode;
  name: string;
  text: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-md border bg-background px-2.5 py-2">
      <span className="flex-none text-tint-foreground [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{text}</span>
      </span>
      <button
        type="button"
        className="flex-none text-xs font-medium text-tint-foreground hover:underline"
        aria-label={`${action}: ${name}`}
        onClick={onClick}
      >
        {action}
      </button>
    </li>
  );
}

/**
 * Over the deadlines of a study plan that was just set up: what is in it, and what else
 * Waypoint can do for it. It stays until it is closed.
 */
export function SetupNextCard({
  courses,
  deadlines,
  onConnect,
  onReminders,
  onMondayEmail,
  onImport,
  onClose,
}: {
  courses: number;
  /** The deadlines still to come. */
  deadlines: number;
  /** Connects a learning platform: none once one is. */
  onConnect?: () => void;
  /** The reminders of this computer: the desktop app's. */
  onReminders?: () => void;
  /** The Monday email, in the browser. */
  onMondayEmail?: () => void;
  /** Reads a course guide. */
  onImport?: () => void;
  onClose: () => void;
}) {
  const inCourses = tn(courses, "{count} course", "{count} courses");
  return (
    <section
      aria-label={t("What's next")}
      className="rounded-lg border border-tint-edge bg-tint-soft/50 px-3.5 py-3"
    >
      <div className="mb-2 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[13px] font-semibold">
          {deadlines > 0
            ? t("Your study plan is ready: {deadlines} in {courses}. What's next:", {
                deadlines: tn(
                  deadlines,
                  "{count} deadline to come",
                  "{count} deadlines to come",
                ),
                courses: inCourses,
              })
            : t("Your study plan is ready: {courses}. What's next:", {
                courses: inCourses,
              })}
        </h2>
        <button
          type="button"
          className="grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2.5">
        {onConnect && (
          <Left
            icon={<CalendarSync />}
            name={t("Connect your learning platform")}
            text={t("Its deadlines come in by themselves")}
            action={t("Connect…")}
            onClick={onConnect}
          />
        )}
        {onReminders && (
          <Left
            icon={<BellRing />}
            name={t("Reminders")}
            text={t("Before deadlines and lectures")}
            action={t("Choose…")}
            onClick={onReminders}
          />
        )}
        {onMondayEmail && (
          <Left
            icon={<Mail />}
            name={t("Monday email")}
            text={t("Your week, with Plus and Pro")}
            action={t("Turn on…")}
            onClick={onMondayEmail}
          />
        )}
        {onImport && (
          <Left
            icon={<FileText />}
            name={t("Readings and lectures")}
            text={t("From a course guide")}
            action={t("Import…")}
            onClick={onImport}
          />
        )}
        <DownloadApps app="waypoint">
          {(open, label) => (
            <Left
              icon={<MonitorSmartphone />}
              name={label}
              text={t("The same study plans")}
              action={t("Show…")}
              onClick={open}
            />
          )}
        </DownloadApps>
      </ul>
    </section>
  );
}
