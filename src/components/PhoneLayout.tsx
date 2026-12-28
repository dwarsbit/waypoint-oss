import { useState, type ReactNode } from "react";
import {
  BookText,
  Check,
  ChevronRight,
  CloudOff,
  GraduationCap,
  Plus,
  Settings,
} from "lucide-react";
import { HeaderButton, PhoneHeader, Sheet, TabBar, type Tab } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { cn } from "@scholarkit/editor/lib/cn";
import type { View } from "@/App";
import type { Year } from "@/lib/year";
import { Mark } from "./Mark";

/**
 * Waypoint on the phone: the degree and year at the top, which open a sheet to switch them, the
 * view's title and the view, and the five views as tabs at the foot (mocks 2 to 5). Settings
 * and the other degrees are in the same sheet.
 */
export function PhoneLayout({
  name,
  title,
  subtitle,
  offline,
  years,
  year,
  onYear,
  views,
  view,
  onView,
  add,
  account,
  status,
  thesis,
  onDegrees,
  onSettings,
  children,
}: {
  /** The degree's name. */
  name: string;
  /** The open view's name, such as Today. */
  title: string;
  /** Under the title: the day and week, the period. */
  subtitle?: string;
  /** Shows that changes wait on the phone. */
  offline?: boolean;
  years: Year[];
  year: Year | null | undefined;
  onYear: (folder: string) => void;
  views: Tab<View>[];
  view: View;
  onView: (view: View) => void;
  /** The view's add button: a deadline, a reading. */
  add?: { label: string; run: () => void };
  /** The avatar, which opens the account menu. */
  account?: ReactNode;
  /** Whether everything is saved, and where. */
  status: { text: string; warn?: boolean };
  /** Opens the year's thesis, or plans one. */
  thesis?: { label: string; run: () => void };
  onDegrees: () => void;
  onSettings: () => void;
  children: ReactNode;
}) {
  const [picking, setPicking] = useState(false);
  const close = () => setPicking(false);

  return (
    <div className="phone-shell">
      <div className="phone-top">
        <PhoneHeader
          icon={<Mark />}
          place={year ? `${name} · ${year.name}` : name}
          pickLabel={t("Switch year or study plan")}
          onPick={() => setPicking(true)}
        >
          {add && (
            <HeaderButton label={add.label} onClick={add.run}>
              <Plus aria-hidden />
            </HeaderButton>
          )}
          {account}
        </PhoneHeader>
        <h1 className="phone-title">{title}</h1>
        {subtitle && <p className="phone-sub">{subtitle}</p>}
        {offline && (
          <p role="status" className="phone-banner">
            <CloudOff aria-hidden />
            <span>
              <b>{t("You're offline.")}</b>{" "}
              {t("Your changes stay on this phone and sync when you're back online.")}
            </span>
          </p>
        )}
      </div>
      <div className="phone-view">{children}</div>
      <TabBar tabs={views} active={view} onSelect={onView} label={t("Views")} />

      {picking && (
        <Sheet title={name} onClose={close}>
          {years.length > 0 && (
            <>
              <p className="phone-section">{t("Years")}</p>
              <ul className="phone-list">
                {years.map((one) => (
                  <li key={one.folder}>
                    <button
                      type="button"
                      className="phone-row"
                      aria-current={one.folder === year?.folder ? "true" : undefined}
                      onClick={() => {
                        onYear(one.folder);
                        close();
                      }}
                    >
                      <span className="flex-1">{one.name}</span>
                      {one.folder === year?.folder && (
                        <Check className="size-5 text-tint-foreground" aria-hidden />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ul className="phone-list">
            {thesis && (
              <li>
                <button
                  type="button"
                  className="phone-row"
                  onClick={() => {
                    close();
                    thesis.run();
                  }}
                >
                  <BookText className="size-5 text-muted-foreground" aria-hidden />
                  <span className="flex-1">{thesis.label}</span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </button>
              </li>
            )}
            <li>
              <button
                type="button"
                className="phone-row"
                onClick={() => {
                  close();
                  onDegrees();
                }}
              >
                <GraduationCap className="size-5 text-muted-foreground" aria-hidden />
                <span className="flex-1">{t("Your study plans")}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </button>
            </li>
            <li>
              <button
                type="button"
                className="phone-row"
                onClick={() => {
                  close();
                  onSettings();
                }}
              >
                <Settings className="size-5 text-muted-foreground" aria-hidden />
                <span className="flex-1">{t("Settings")}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </button>
            </li>
          </ul>
          <p
            role="status"
            className={cn(
              "mt-4 text-center text-sm",
              status.warn ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {status.text}
          </p>
        </Sheet>
      )}
    </div>
  );
}
