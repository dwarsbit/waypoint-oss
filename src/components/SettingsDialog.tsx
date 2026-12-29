import {
  Bell,
  CalendarSync,
  LayoutTemplate,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { t } from "@scholarkit/i18n";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import {
  Settings,
  SettingsModal,
  Switch,
  ThemeTiles,
  useTheme,
  type SectionDef,
  type Theme,
} from "@scholarkit/settings";
import { UpdatesSettings } from "@scholarkit/updates/components/UpdatesSettings";
import { Select } from "@scholarkit/editor/components/Select";
import type { MemoryHere } from "@scholarkit/editor/lib/memory";
import { MemorySettings } from "@scholarkit/settings";
import { languageCodes } from "@/lib/languages";
import { reportsBuiltIn } from "@/lib/monitoring";
import type { FeedControl, TemplateControl, WeekEmailControl } from "@/lib/server";
import { updater } from "@/lib/updates";
import { ErrorReportSettings } from "./ErrorReportSettings";
import { FeedSettings } from "./FeedSettings";
import { TemplateSettings } from "./TemplateDialogs";
import { PlatformSettings } from "./Platform";
import {
  ReminderSettings,
  WeekEmailSettings,
  WeekPushSettings,
} from "./ReminderSettings";
import type { PhonePushControl } from "@/lib/phone-push";
import type { Reminders } from "@/lib/use-reminders";
import type { PlatformSync } from "@/lib/use-platform";
import { LanguageSettings } from "./LanguageSettings";
import { Mark } from "./Mark";

/** The assistant's memory in Waypoint, and where the plans are. */
export interface WaypointMemory {
  here: MemoryHere;
  onPlans: () => void;
}

/** The app's settings: one dialog with a list of sections, as in Polemic, Cursive and Binder. */
export function SettingsDialog({
  onClose,
  theme,
  accountCard,
  feed,
  platform,
  reminders,
  week,
  templates,
  project,
  memory,
  sync,
  push,
  open = "general",
}: {
  onClose: () => void;
  /** The section it opens on. */
  open?: string;
  /** Light, dark or the system's, kept on this device. */
  theme: Theme;
  /** The Account section's content: the account's card, or signing in. None in the demo. */
  accountCard?: ReactNode;
  /** The degree's calendar feed: only for a degree in the account. */
  feed?: FeedControl;
  /** The learning platform's calendar: with our server. */
  platform?: PlatformSync | null;
  /** Reminders on this computer: the desktop app's. */
  reminders?: Reminders | null;
  /** The degree's Monday email: only for a degree in the account. */
  week?: WeekEmailControl;
  /** Templates published from this study plan: only for one in the account. */
  templates?: TemplateControl;
  /** The study plan's project in the account. */
  project?: string;
  /** The assistant's memory in Waypoint: with the account. */
  memory?: WaypointMemory;
  /** Whether the degrees on this computer sync with the account: the desktop app's, signed in. */
  sync?: { on: boolean; set: (on: boolean) => void };
  /** The Monday push on this phone: the phone app's. */
  push?: PhonePushControl;
}) {
  const [section, setSection] = useState(open);
  const mode = useTheme(theme);
  const sections: SectionDef[] = [
    {
      id: "general",
      label: t("General"),
      icon: <SlidersHorizontal />,
      cards: [
        {
          title: t("Language"),
          hidden: languageCodes.length < 2,
          rows: [
            {
              id: "language",
              label: t("Interface language"),
              keywords: t("language translation locale menus"),
              control: null,
            },
          ],
          content: <LanguageSettings />,
        },
        {
          title: t("Error reports"),
          hidden: !(isDesktop && reportsBuiltIn),
          rows: [
            {
              id: "error-reports",
              label: t("Send error reports"),
              keywords: t("crash error report sentry privacy"),
              control: null,
            },
          ],
          content: <ErrorReportSettings />,
        },
      ],
    },
    {
      id: "appearance",
      label: t("Appearance"),
      icon: <Palette />,
      cards: [
        {
          title: t("Theme"),
          rows: [
            {
              id: "theme",
              label: t("Mode"),
              description: t("Light, dark, or the same as your system."),
              keywords: t("theme light dark system night colors appearance"),
              control: null,
              after: <ThemeTiles value={mode} onChange={theme.set} />,
            },
          ],
        },
      ],
    },
    {
      id: "reminders",
      own: true,
      hidden: !reminders && !week && !push,
      label: t("Reminders"),
      icon: <Bell />,
      cards: [
        {
          title: t("Reminders"),
          hidden: !reminders,
          rows: [
            {
              id: "reminders",
              label: t("Reminders on this computer"),
              keywords: t(
                "reminders notifications notify alert deadline lecture exam weak spots evening",
              ),
              control: null,
            },
          ],
          content: reminders ? <ReminderSettings reminders={reminders} /> : null,
        },
        {
          title: t("Monday email"),
          hidden: !week && !push,
          rows: [
            {
              id: "monday-email",
              label: t("Monday email"),
              keywords: t(
                "monday email week mail summary deadlines readings weak spots",
              ),
              control: null,
            },
          ],
          content: (
            <>
              {week && <WeekEmailSettings week={week} />}
              {push && <WeekPushSettings push={push} week={week} />}
            </>
          ),
        },
      ],
    },
    {
      id: "calendar",
      own: true,
      hidden: !feed && !platform,
      label: t("Calendar"),
      icon: <CalendarSync />,
      cards: [
        {
          title: t("Learning platform"),
          hidden: !platform,
          rows: [
            {
              id: "learning-platform",
              label: t("Learning platform"),
              keywords: t(
                "learning platform brightspace canvas moodle blackboard lms sync calendar link ics import",
              ),
              control: null,
            },
          ],
          content: platform ? (
            <PlatformSettings key={platform.link} sync={platform} />
          ) : null,
        },
        {
          title: t("Calendar feed"),
          hidden: !feed,
          rows: [
            {
              id: "calendar-feed",
              label: t("Calendar feed"),
              keywords: t(
                "calendar feed ics ical google apple outlook subscribe deadlines lectures link",
              ),
              control: null,
            },
          ],
          content: feed ? <FeedSettings feed={feed} /> : null,
        },
      ],
    },
    {
      id: "templates",
      own: true,
      hidden: !templates,
      label: t("Templates"),
      icon: <LayoutTemplate />,
      cards: [
        {
          title: t("Your templates"),
          rows: [
            {
              id: "templates",
              label: t("Your templates"),
              keywords: t(
                "template templates publish share students teacher course link qr unpublish",
              ),
              control: null,
            },
          ],
          content: templates ? (
            <TemplateSettings control={templates} project={project} />
          ) : null,
          bare: true,
        },
      ],
    },
    {
      id: "account",
      hidden: !accountCard,
      label: t("Account"),
      icon: <UserRound />,
      cards: [
        {
          title: t("Scholarkit account"),
          rows: [
            {
              id: "account",
              label: t("Scholarkit account"),
              keywords: t(
                "sign in sign out login logout account avatar plan free plus pro usage storage upgrade manage",
              ),
              control: null,
            },
          ],
          content: accountCard,
        },
        {
          title: t("Sync"),
          hidden: !sync,
          rows: [
            {
              id: "sync",
              label: t("Sync study plans with your account"),
              description: t(
                "Every study plan on this computer is kept in your account too, so it shows on your phone and in the browser. Study plans made there show up here.",
              ),
              keywords: t("sync account phone browser cloud upload folder"),
              control: sync ? (
                <Switch
                  checked={sync.on}
                  onChange={sync.set}
                  label={t("Sync study plans with your account")}
                />
              ) : null,
            },
          ],
        },
        {
          title: t("Memory"),
          hidden: !memory,
          rows: [
            {
              id: "assistant-memory",
              label: t("Memory"),
              keywords: t("assistant memory remember forget clear notes quiz"),
              control: null,
            },
          ],
          content: memory ? (
            <MemorySettings
              memory={memory.here}
              appName="Waypoint"
              onPlans={memory.onPlans}
              select={(props) => (
                <Select
                  id={props.id}
                  aria-label={props.label}
                  className="h-7 w-56 rounded-md border bg-background px-2 text-[13px] outline-none focus:border-ring"
                  value={props.value}
                  disabled={props.disabled}
                  options={props.options}
                  onChange={(value) => props.onChange(value as typeof props.value)}
                />
              )}
            />
          ) : null,
          bare: true,
        },
      ],
    },
    {
      id: "updates",
      hidden: !updater,
      label: t("Updates"),
      icon: <RefreshCw />,
      cards: [
        {
          title: t("Updates"),
          rows: [
            {
              id: "updates-auto",
              label: t("Check for updates automatically"),
              keywords: t(
                "update upgrade new version release download install restart",
              ),
              control: null,
            },
            {
              id: "updates-version",
              label: t("Version"),
              keywords: t("version about check now latest"),
              control: null,
            },
          ],
          content: updater ? (
            <UpdatesSettings updater={updater} app="Waypoint" />
          ) : null,
          bare: true,
        },
      ],
    },
  ];
  return (
    <SettingsModal label={t("Settings")} onClose={onClose}>
      <Settings
        sections={sections}
        section={section}
        onSectionChange={setSection}
        app={{ name: "Waypoint", icon: <Mark /> }}
        footer={`Waypoint ${__APP_VERSION__}`}
        onClose={onClose}
      />
    </SettingsModal>
  );
}
