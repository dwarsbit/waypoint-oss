import { useEffect, useState } from "react";
import { useUpgrade } from "@scholarkit/account-menu";
import { Check, Copy } from "lucide-react";
import type { WaypointFeedResponse } from "@scholarkit/contracts";
import {
  BUTTON,
  PRIMARY_BUTTON,
  messageOf,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { SettingsRow } from "@scholarkit/settings";
import type { FeedControl } from "@/lib/server";
import { feedOffer } from "@/lib/upgrade-offers";

/** An API from before Plan my week leaves `planned` out. */
const choicesOf = ({
  lectures,
  planned,
}: NonNullable<WaypointFeedResponse["feed"]>) => ({
  lectures,
  planned: Boolean(planned),
});

const SMALL = "h-7 px-2.5 text-xs";

/**
 * The degree's calendar feed (Plus and Pro): a link that Google Calendar, Apple Calendar or
 * Outlook subscribes to, with the deadlines and, if asked, the lectures and what is planned. A new link ends the
 * old one.
 */
export function FeedSettings({ feed }: { feed: FeedControl }) {
  const [state, setState] = useState<WaypointFeedResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let current = true;
    feed.load().then(
      (loaded) => current && setState(loaded),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [feed]);

  const run = (work: () => Promise<WaypointFeedResponse>) => {
    setBusy(true);
    setProblem(null);
    work().then(
      (next) => {
        setState(next);
        setBusy(false);
        setConfirmReset(false);
      },
      (error: unknown) => {
        setProblem(messageOf(error));
        setBusy(false);
      },
    );
  };

  const description = t(
    "Your deadlines and thesis meetings in Google Calendar, Apple Calendar or Outlook, kept up to date. Calendar apps check the feed every few hours.",
  );
  const shown = state?.feed ?? null;
  const upgrade = useUpgrade();

  return (
    <>
      <SettingsRow
        label={t("Calendar feed")}
        badge={state && !state.allowed ? t("Plus") : undefined}
        description={description}
        note={
          state && !state.allowed
            ? t("The calendar feed comes with Plus and Pro.")
            : undefined
        }
        control={
          !state ? (
            <span className="text-xs text-muted-foreground">
              {problem ? null : t("Loading…")}
            </span>
          ) : !state.allowed ? (
            upgrade && (
              <button
                type="button"
                className={cn(BUTTON, SMALL)}
                onClick={() => upgrade(feedOffer())}
              >
                {t("See plans")}
              </button>
            )
          ) : !shown ? (
            <button
              type="button"
              className={cn(PRIMARY_BUTTON, SMALL)}
              disabled={busy}
              onClick={() => run(() => feed.save({ lectures: false, planned: false }))}
            >
              {t("Turn on")}
            </button>
          ) : shown ? (
            <button
              type="button"
              className={cn(BUTTON, SMALL)}
              disabled={busy}
              onClick={() => run(() => feed.remove())}
            >
              {t("Turn off")}
            </button>
          ) : null
        }
      >
        {problem && <p className="pb-2 text-xs text-destructive">{problem}</p>}
      </SettingsRow>
      {shown && (
        <>
          <SettingsRow
            label={t("Link")}
            description={t(
              "Add it as a calendar by link (Google Calendar: Other calendars, From URL).",
            )}
            note={t("Anyone with the link sees your deadlines and meetings.")}
          >
            <div className="flex gap-1.5 pb-2.5">
              <input
                readOnly
                value={shown.url}
                aria-label={t("Link")}
                onFocus={(event) => event.target.select()}
                className="h-7 min-w-0 flex-1 rounded-md border bg-muted/50 px-2 font-mono text-xs text-muted-foreground outline-none"
              />
              <button
                type="button"
                className={cn(BUTTON, SMALL, "inline-flex items-center gap-1.5")}
                onClick={() =>
                  void navigator.clipboard.writeText(shown.url).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  })
                }
              >
                {copied ? (
                  <Check className="size-3.5" aria-hidden />
                ) : (
                  <Copy className="size-3.5" aria-hidden />
                )}
                {copied ? t("Copied") : t("Copy")}
              </button>
              <a
                href={shown.webcal}
                className={cn(BUTTON, SMALL, "inline-flex items-center")}
              >
                {t("Open in calendar app")}
              </a>
            </div>
          </SettingsRow>
          <SettingsRow
            label={t("Lectures too")}
            description={t("With the day, time and room of each lecture.")}
            control={
              <input
                type="checkbox"
                checked={shown.lectures}
                disabled={busy}
                aria-label={t("Lectures too")}
                onChange={(event) => {
                  const lectures = event.target.checked;
                  run(() => feed.save({ ...choicesOf(shown), lectures }));
                }}
                className="size-4 accent-[var(--primary-fill)]"
              />
            }
          />
          <SettingsRow
            label={t("Your week too")}
            description={t("What you planned with Plan my week, as one event a day.")}
            control={
              <input
                type="checkbox"
                checked={choicesOf(shown).planned}
                disabled={busy}
                aria-label={t("Your week too")}
                onChange={(event) => {
                  const planned = event.target.checked;
                  run(() => feed.save({ ...choicesOf(shown), planned }));
                }}
                className="size-4 accent-[var(--primary-fill)]"
              />
            }
          />
          <SettingsRow
            label={t("New link")}
            description={t("For when the link got out. The old one stops working.")}
            note={
              confirmReset
                ? t(
                    "The old link stops working. Calendars that use it need the new one.",
                  )
                : undefined
            }
            control={
              confirmReset ? (
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    className={cn(BUTTON, SMALL)}
                    onClick={() => setConfirmReset(false)}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="button"
                    className={cn(PRIMARY_BUTTON, SMALL)}
                    disabled={busy}
                    onClick={() => run(() => feed.save(choicesOf(shown), true))}
                  >
                    {t("Make a new link")}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={cn(BUTTON, SMALL)}
                  onClick={() => setConfirmReset(true)}
                >
                  {t("Make a new link")}
                </button>
              )
            }
          />
        </>
      )}
    </>
  );
}
