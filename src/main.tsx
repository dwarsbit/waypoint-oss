import React from "react";
import ReactDOM from "react-dom/client";
import { askThrough, startFeatures } from "@scholarkit/features";
import { startLanguage } from "@scholarkit/i18n";
import { guardStartUp } from "@scholarkit/updates/web/start-up";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { invoke } from "@tauri-apps/api/core";
import { catalogs, saveBeforeReload } from "./lib/languages";
import { startMonitoring } from "./lib/monitoring";
import { isPhone } from "@scholarkit/mobile/phone";
import "./index.css";
// Light, Dark or the system's, from Settings, before the first paint.
import "./lib/theme";
import { pageAddress } from "@scholarkit/account-menu/addresses";
import { ContextMenuHost, TooltipHost } from "@scholarkit/menu";

// After a deploy, an open page can ask for a code file that only the other version has. Reload
// once to get the version now served, and say so if the app still can't start, instead of
// leaving the page blank (@scholarkit/updates/web/start-up).
const startUp = guardStartUp({ app: "Waypoint" });

// The desktop app has its own menus: the webview's (Reload, Inspect
// Element) shows only in fields, for spelling and copy and paste, and
// in development.
if (isDesktop && !isPhone && import.meta.env.PROD) {
  window.addEventListener("contextmenu", (event) => {
    const target = event.target as Element | null;
    if (!target?.closest?.("input, textarea, [contenteditable='true']")) {
      event.preventDefault();
    }
  });
}

void start().catch(startUp.failed);

/** Which new features to show, asked through the Rust side. */
const askServer = () =>
  invoke<{ status: number; body: string }>("server_request", {
    method: "GET",
    path: "/api/features",
    json: null,
    bytes: null,
  });

/**
 * The language and the features come first: the app's modules translate
 * their text and look at the features as they load, so they load once both
 * are known.
 */
async function start() {
  void startMonitoring();
  await Promise.all([
    startLanguage({ loaders: catalogs, dev: import.meta.env.DEV }),
    startFeatures({
      ask: isDesktop ? askThrough(askServer) : undefined,
      phone: isPhone,
      dev: import.meta.env.DEV,
    }),
  ]);
  const [
    { default: App },
    { Desktop },
    { Mobile },
    { Web },
    { UpdateCard },
    updates,
    { NewVersionCard },
    { watchNewVersion },
    { browserStore },
    { sampleDegree, SAMPLE_NAME },
    { dayOf },
    { assistantTurn },
    { WaypointServer, browserTransport, feedControl, templateControl, templateSource },
    { accountBinderSource, setBinderSource },
    { serverBinderWriter, setBinderWriter },
    { holdTab, openTab, serverDocumentSource, setDocumentSource },
    { connectTasks, startTask },
  ] = await Promise.all([
    import("./App"),
    import("./components/Desktop"),
    import("./components/Mobile"),
    import("./components/Web"),
    import("@scholarkit/updates/components/UpdateCard"),
    import("./lib/updates"),
    import("@scholarkit/updates/web/NewVersionCard"),
    import("@scholarkit/updates/web/new-version"),
    import("./lib/store"),
    import("./lib/sample"),
    import("./lib/year"),
    import("./lib/ask"),
    import("./lib/server"),
    import("@scholarkit/editor/references/binders"),
    import("./lib/binder-writes"),
    import("./lib/documents"),
    import("@scholarkit/account-menu"),
  ]);
  const { DOWNLOAD_URL, updater } = updates;
  // The browser build says when a newer one is served (development builds have no name).
  const newVersion =
    !isDesktop && import.meta.env.MODE === "web"
      ? watchNewVersion(import.meta.env.BASE_URL)
      : null;

  // The desktop app keeps degrees in folders, and signs in to the account in the browser. The
  // phone app keeps the account's degrees, with a copy on the phone. The web build
  // (`pnpm build:web`) runs on the Scholarkit server. Any other browser build is the demo: a
  // sample degree, kept in this browser.
  const app = isPhone ? (
    <Mobile />
  ) : isDesktop ? (
    <>
      <Desktop />
      {updater && (
        <UpdateCard
          updater={updater}
          app="Waypoint"
          downloadUrl={DOWNLOAD_URL}
          openUrl={(url) => void invoke("open_in_browser", { url }).catch(() => {})}
        />
      )}
    </>
  ) : import.meta.env.MODE === "web" ? (
    <>
      <Web />
      {newVersion && <NewVersionCard watcher={newVersion} save={saveBeforeReload} />}
    </>
  ) : (
    <App
      store={browserStore(sampleDegree(dayOf(new Date())))}
      name={SAMPLE_NAME}
      // The demo has no account: work-back plans and reading a syllabus ask only on a
      // development server, to try them out.
      ask={import.meta.env.DEV ? assistantTurn() : undefined}
      work={import.meta.env.DEV ? startTask : undefined}
      feed={
        import.meta.env.DEV
          ? feedControl(new WaypointServer(browserTransport), "demo")
          : undefined
      }
      calendar={
        import.meta.env.DEV
          ? (url) => new WaypointServer(browserTransport).fetchCalendar(url)
          : undefined
      }
      templates={
        import.meta.env.DEV
          ? templateControl(new WaypointServer(browserTransport), "demo")
          : undefined
      }
      project={import.meta.env.DEV ? "demo" : undefined}
      templateSource={
        import.meta.env.DEV
          ? templateSource(new WaypointServer(browserTransport))
          : undefined
      }
      openTemplate={
        import.meta.env.DEV
          ? (new URLSearchParams(window.location.search).get("template") ?? undefined)
          : undefined
      }
    />
  );

  // On a development server, the demo's readings ask the server's binders, and can go to
  // them, and its deadlines start writing on the server, to try them out.
  if (import.meta.env.DEV && !isDesktop && import.meta.env.MODE !== "web") {
    const server = new WaypointServer(browserTransport);
    setBinderSource(
      accountBinderSource(server, (page) =>
        window.open(pageAddress(page), "_blank", "noopener"),
      ),
    );
    setBinderWriter(serverBinderWriter(server));
    setDocumentSource(serverDocumentSource(server, openTab, holdTab));
    connectTasks(server.tasks(true));
  }

  // The desktop app checks for a new version soon after it starts, and once a day after that.
  // Development builds only check from Settings.
  if (import.meta.env.PROD) updater?.start();

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      {app}
      {!isPhone && <ContextMenuHost />}
      {!isPhone && <TooltipHost />}
    </React.StrictMode>,
  );
}
