import { useEffect, useState } from "react";
import { useUpgrade } from "@scholarkit/account-menu";
import type { WaypointWeekResponse } from "@scholarkit/contracts";
import { BUTTON, messageOf } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { mondayOffer } from "@/lib/upgrade-offers";
import { Select } from "@scholarkit/editor/components/Select";
import { t } from "@scholarkit/i18n";
import { SettingsRow, Switch } from "@scholarkit/settings";
import { EVENINGS } from "@/lib/reminders";
import type { PhonePushControl, PhonePushState } from "@/lib/phone-push";
import type { WeekEmailControl } from "@/lib/server";
import type { Reminders } from "@/lib/use-reminders";

/** Settings, General: the reminders this computer shows while Waypoint is open. */
export function ReminderSettings({ reminders }: { reminders: Reminders }) {
  const { settings, save } = reminders;
  return (
    <>
      <SettingsRow
        label={t("The evening before a deadline")}
        description={t("At {time}, with what is still open in its plan", {
          time: settings.evening,
        })}
        control={
          <span className="flex items-center gap-3">
            <Select
              value={settings.evening}
              onChange={(evening) => save({ ...settings, evening })}
              aria-label={t("Time of the evening reminder")}
              className="h-7 w-24 rounded-md border bg-background px-2 text-[13px] outline-none focus:border-ring"
              disabled={!settings.deadlines && !settings.weakSpots}
              options={EVENINGS.map((time) => ({ value: time, label: time }))}
            />
            <Switch
              checked={settings.deadlines}
              onChange={(deadlines) => save({ ...settings, deadlines })}
              label={t("The evening before a deadline")}
            />
          </span>
        }
      />
      <SettingsRow
        label={t("Before a lecture")}
        description={t("15 minutes before it starts, with its room")}
        control={
          <Switch
            checked={settings.lectures}
            onChange={(lectures) => save({ ...settings, lectures })}
            label={t("Before a lecture")}
          />
        }
      />
      <SettingsRow
        label={t("Weak spots before an exam")}
        description={t("Three days before, with the topics to review")}
        control={
          <Switch
            checked={settings.weakSpots}
            onChange={(weakSpots) => save({ ...settings, weakSpots })}
            label={t("Weak spots before an exam")}
          />
        }
      />
    </>
  );
}

/** Settings, General: the Monday email of a degree in the account (Plus and Pro). */
export function WeekEmailSettings({ week }: { week: WeekEmailControl }) {
  const [state, setState] = useState<WaypointWeekResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    week.load().then(
      (loaded) => current && setState(loaded),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [week]);

  const upgrade = useUpgrade();
  const label = t("Your week, every Monday at 07:00");
  return (
    <SettingsRow
      label={label}
      badge={state && !state.allowed ? t("Plus") : undefined}
      description={t("Deadlines, readings and weak spots for the week ahead")}
      note={
        state && !state.allowed
          ? t("The Monday email comes with Plus and Pro.")
          : undefined
      }
      control={
        state ? (
          <Switch
            checked={state.on}
            disabled={busy || !state.allowed}
            label={label}
            onChange={(on) => {
              setBusy(true);
              setProblem(null);
              week.save(on).then(
                (next) => {
                  setState(next);
                  setBusy(false);
                },
                (error: unknown) => {
                  setProblem(messageOf(error));
                  setBusy(false);
                },
              );
            }}
          />
        ) : problem ? null : (
          <span className="text-xs text-muted-foreground">{t("Loading…")}</span>
        )
      }
    >
      {problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      {state && !state.allowed && upgrade && (
        <button
          type="button"
          className={cn(BUTTON, "mt-2 mb-1 h-7 px-2.5 text-xs")}
          onClick={() => upgrade(mondayOffer())}
        >
          {t("See plans")}
        </button>
      )}
      {state?.allowed && (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("Sent to {email}. Every email has a link to stop it.", {
            email: state.email,
          })}
        </p>
      )}
    </SettingsRow>
  );
}

/**
 * Settings, Monday: the week ahead as a notification on this phone, on Plus and Pro. Says so
 * when the phone's own settings keep Waypoint's notifications off.
 */
export function WeekPushSettings({
  push,
  week,
}: {
  push: PhonePushControl;
  /** The Monday email, which says whether the plan has the Monday week. */
  week?: WeekEmailControl;
}) {
  const [state, setState] = useState<PhonePushState | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void push.load().then((loaded) => current && setState(loaded));
    week?.load().then(
      (loaded) => current && setAllowed(loaded.allowed),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [push, week]);
  const label = t("On this phone");
  const off = state?.permission === "denied";
  return (
    <SettingsRow
      label={label}
      badge={allowed === false ? t("Plus") : undefined}
      description={t("Your week ahead as a notification, with how much is due")}
      note={
        off
          ? t(
              "Notifications are off for Waypoint. Turn them on in your phone's Settings to get it.",
            )
          : undefined
      }
      control={
        state ? (
          <Switch
            checked={state.week && !off}
            disabled={busy || off || allowed === false}
            label={label}
            onChange={(on) => {
              setBusy(true);
              void push.setWeek(on).then((next) => {
                setState(next);
                setBusy(false);
              });
            }}
          />
        ) : (
          <span className="text-xs text-muted-foreground">{t("Loading…")}</span>
        )
      }
    />
  );
}
