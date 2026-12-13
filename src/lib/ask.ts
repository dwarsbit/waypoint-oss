import { invoke } from "@tauri-apps/api/core";
import { serverTurn, type SendTurn } from "@scholarkit/assistant";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import type { Answer } from "@scholarkit/editor/lib/account";

/** The desktop app's fetch for the server: through Rust, which adds the account's token. */
const desktopFetch: typeof fetch = async (input, init) => {
  const path =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.pathname
        : input.url;
  const answer = await invoke<Answer>("server_request", {
    method: init?.method ?? "GET",
    path,
    json: typeof init?.body === "string" ? init.body : null,
    bytes: null,
  });
  return new Response(answer.body || null, {
    status: answer.status,
    headers: { "content-type": "text/event-stream" },
  });
};

/** One turn on our model, from the browser or the desktop app: for work-back plans. */
export const assistantTurn = (): SendTurn =>
  serverTurn({ app: "waypoint", fetch: isDesktop ? desktopFetch : undefined });
