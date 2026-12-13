import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** A notification the phone shows at a set time, also while the app is closed. */
export interface Notice {
  title: string;
  body: string;
  /** When, in milliseconds since 1970. */
  at: number;
  /** Its kind, which gives it buttons: see `setNoticeButtons`. */
  kind?: string;
  /** What it reminds of, handed back when one of its buttons is pressed. */
  key?: string;
}

/**
 * Local reminders: what the app hands the phone to show later, with no server involved. Each
 * call replaces everything handed before, so the app passes the whole coming list each time.
 * The app's Rust side has the `notify_cancel_all` and `notify_at` commands (Waypoint's
 * `src-tauri/src/notify.rs`). iOS keeps at most 64, so pass the soonest first and fewer than that.
 */
export async function replaceNotices(notices: Notice[]): Promise<void> {
  await invoke("notify_cancel_all");
  for (const [index, one] of notices.entries())
    await invoke("notify_at", {
      id: index + 1,
      title: one.title,
      body: one.body,
      at: one.at,
      kind: one.kind ?? null,
      key: one.key ?? null,
    });
}

/** A kind of notice and its buttons. "later" shows it again in an hour, on its own. */
export interface NoticeKind {
  id: string;
  buttons: Array<{
    id: string;
    title: string;
    /** Opens the app to do it: needed for anything but "later". */
    open?: boolean;
  }>;
}

/** Sets the buttons of each kind of notice, in the app's language. */
export const setNoticeButtons = (kinds: NoticeKind[]) =>
  invoke("notify_actions", { kinds });

/** A button pressed on a notice: the button and the notice's key. */
export interface NoticePress {
  action: string;
  key: string;
}

/**
 * Calls `handler` for each button pressed on a notice, also for those pressed before the app
 * was open. Returns the function that stops it.
 */
export function onNoticePress(handler: (press: NoticePress) => void): () => void {
  let stopped = false;
  const take = () =>
    void invoke<NoticePress[]>("notify_take_actions")
      .then((pressed) => {
        if (!stopped) pressed.forEach(handler);
      })
      .catch(() => {});
  take();
  const unlisten = listen("notice-action", take);
  return () => {
    stopped = true;
    void unlisten.then((stop) => stop());
  };
}
