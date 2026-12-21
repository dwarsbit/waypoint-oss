import {
  notificationPermission,
  pushToken,
  stopPush,
  type NotificationPermission,
} from "@scholarkit/mobile";
import { currentLanguage } from "@scholarkit/i18n";
import type { WaypointServer } from "./server";

/** Whether this phone gets the Monday push: kept on the phone, on until turned off. */
const WEEK_KEY = "waypoint.push.week";
/** The token last handed to the server, to forget it there on sign-out. */
const TOKEN_KEY = "waypoint.push.token";
/** The question before the phone's own was answered: it comes once. */
const ASKED_KEY = "waypoint.push.asked";

export interface PhonePushState {
  permission: NotificationPermission;
  /** The Monday push on this phone. */
  week: boolean;
}

/** Settings, Monday: the Monday push on this phone, and whether the phone lets it come. */
export interface PhonePushControl {
  load(): Promise<PhonePushState>;
  setWeek(on: boolean): Promise<PhonePushState>;
}

const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode: it asks again next time.
  }
};

const weekOn = () => stored(WEEK_KEY) !== "off";

const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

/**
 * Hands the server this phone's token for the open study plan, when the phone lets Waypoint
 * show notifications. Quietly does nothing without permission, or without Firebase on Android.
 */
export async function registerPhone(
  server: WaypointServer,
  project: string,
): Promise<void> {
  if ((await notificationPermission().catch(() => "denied")) !== "granted") return;
  const phone = await pushToken().catch(() => null);
  if (!phone) return;
  await server.registerPush({
    app: "waypoint",
    platform: phone.platform,
    token: phone.token,
    sandbox: phone.sandbox,
    project,
    week: weekOn(),
    timeZone: timeZone(),
    language: currentLanguage(),
  });
  store(TOKEN_KEY, phone.token);
}

/** After signing out on the phone: no more pushes for that account. */
export async function forgetPhone(server: WaypointServer): Promise<void> {
  const token = stored(TOKEN_KEY);
  store(TOKEN_KEY, null);
  if (token) await server.forgetPush(token).catch(() => {});
  await stopPush();
}

/** Whether to show the question before the phone's own: once, while the phone hasn't asked. */
export async function shouldAsk(): Promise<boolean> {
  if (stored(ASKED_KEY)) return false;
  return (await notificationPermission().catch(() => "denied")) === "prompt";
}

/** The question was answered; with `allow`, the phone asks next. */
export async function answerAsk(allow: boolean): Promise<NotificationPermission> {
  store(ASKED_KEY, "1");
  return allow ? notificationPermission(true) : "prompt";
}

export const phonePushControl = (
  server: WaypointServer,
  project: string,
): PhonePushControl => {
  const state = async (): Promise<PhonePushState> => ({
    permission: await notificationPermission().catch(() => "denied" as const),
    week: weekOn(),
  });
  return {
    load: state,
    async setWeek(on) {
      store(WEEK_KEY, on ? "on" : "off");
      // Turning it on is the moment to ask, if the phone hasn't yet.
      if (on) await notificationPermission(true).catch(() => {});
      await registerPhone(server, project).catch(() => {});
      return state();
    },
  };
};
