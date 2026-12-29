import { invoke } from "@tauri-apps/api/core";
import { Cloud, FolderOpen } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import App from "@/App";
import { AccountDialog } from "@/components/AccountDialog";
import { Mark } from "@/components/Mark";
import {
  AppSwitcher,
  connectTasks,
  FeedbackProvider,
  setSystemNotifier,
  startTask,
  SupportProvider,
  systemDetails,
  TaskTray,
  type TaskPlace,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import { contactSupportSignedOut } from "@scholarkit/editor/lib/account";
import { AccountMenu } from "@/components/AccountMenu";
import { START_LINK, StartSection } from "@scholarkit/editor/components/StartPage";
import {
  dragWindow,
  formatOpened,
  hasWindowButtons,
  openExternal,
} from "@scholarkit/editor/lib/platform";
import { serverBinderWriter, setBinderWriter } from "@/lib/binder-writes";
import { serverDocumentSource, setDocumentSource } from "@/lib/documents";
import { t } from "@scholarkit/i18n";
import { NewDegree } from "@/components/NewDegree";
import { desktopStore } from "@/lib/store";
import { writeSetupNext } from "@/lib/setup";
import { syncAll, syncedStore } from "@/lib/degree-sync";
import { useSyncSetting } from "@scholarkit/editor/lib/sync-setting";
import {
  WaypointServer,
  templateSource,
  desktopTransport,
  type Account,
  type ServerProject,
} from "@/lib/server";
import { assistantTurn } from "@/lib/ask";
import { primerPractice } from "@/lib/primer";
import { folderMemoryId, memoryAt } from "@scholarkit/editor/lib/memory";
import type { WaypointMemory } from "@/components/SettingsDialog";
import {
  accountBinderSource,
  setBinderSource,
} from "@scholarkit/editor/references/binders";
import { pageAddress } from "@scholarkit/account-menu/addresses";

/** A reminder, as the system shows notifications. */
const notify = (title: string, body: string) => invoke<void>("notify", { title, body });

const server = new WaypointServer(desktopTransport);
const reportActivation = () => void server.reportActivation();
const templates = templateSource(server);
/** Reads a learning platform's calendar link through our server. */
const fetchCalendar = (url: string) => server.fetchCalendar(url);
/** Our model, for a deadline's work-back plan. */
const ask = assistantTurn();

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** Opens a page of Scholarkit (the account, a binder, a project) on its host, in the browser. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: pageAddress(path, url) }),
  );

/** The project in the account this folder syncs with, if any. */
const projectOf = async (dir: string) =>
  (await invoke<Linked[]>("link_list").catch(() => [])).find((link) => link.dir === dir)
    ?.projectId;

/** Names this computer's folders to the account without saying where they are. */
const FOLDERS = "waypoint.folders";

/** Where the list of work in the background has this folder: its project, or this computer. */
function usePlace(dir: string, syncing: boolean): TaskPlace {
  const [linked, setProject] = useState<string>();
  const project = syncing ? linked : undefined;
  useEffect(() => {
    if (!syncing) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    // A new folder gets its project with its first sync.
    const look = (wait: number) =>
      void projectOf(dir).then((found) => {
        if (!current) return;
        if (found) setProject(found);
        else if (wait < 60_000) timer = setTimeout(() => look(wait * 2), wait);
      });
    look(2_000);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [dir, syncing]);
  return useMemo(
    () => (project ? { project } : { device: folderMemoryId(FOLDERS, dir) ?? "here" }),
    [project, dir],
  );
}

/**
 * Opens a topic in Primer, in the browser: the degree's project in the account is the one this
 * folder syncs with.
 */
async function openInPrimer(dir: string, course: string, topic: string) {
  const project = await projectOf(dir);
  if (project) openAccountPage(primerPractice(project, course, topic));
}

/** The assistant's memory in Waypoint, with the account: the settings change it. */
const waypointMemory: WaypointMemory = {
  here: memoryAt(server, "Waypoint", {}),
  onPlans: () => openAccountPage("/account#plan"),
};

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

/** The macOS window buttons sit over the app's top left corner, which makes room for them. */
function useWindowButtons() {
  useEffect(() => {
    if (!hasWindowButtons) return;
    const root = document.documentElement;
    root.classList.add("window-buttons");
    let live = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const appWindow = getCurrentWindow();
        // A full-screen window has none.
        const sync = () =>
          void appWindow.isFullscreen().then(
            (full) => live && root.classList.toggle("window-buttons", !full),
            () => {},
          );
        sync();
        const unlisten = await appWindow.onResized(sync);
        if (live) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop?.();
    };
  }, []);
}

interface Recent {
  name: string;
  path: string;
  openedAt: number;
}

/** A degree of the account that is on this computer (`link_list`). */
interface Linked {
  projectId: string;
  dir: string;
}

/** The degree opened last, to open again when the app starts. */
const LAST = "waypoint.last-degree";

const remember = (dir: string | null) => {
  try {
    if (dir) localStorage.setItem(LAST, dir);
    else localStorage.removeItem(LAST);
  } catch {
    // Without storage the app starts on the list.
  }
};

/** One degree, open: its folder on this computer. */
function OpenDegree({
  dir,
  name,
  onHome,
  account,
  accountSettings,
  memory,
  sync,
  onActivated,
}: {
  dir: string;
  name: string;
  onHome: () => void;
  /** Waypoint's first real step, while signed in. */
  onActivated?: () => void;
  account?: React.ReactNode;
  accountSettings?: React.ReactNode;
  memory?: WaypointMemory;
  /** The switch for syncing with the account, while signed in. */
  sync?: { on: boolean; set: (on: boolean) => void };
}) {
  const syncing = sync?.on === true;
  const store = useMemo(
    () => (syncing ? syncedStore(dir, name, server) : desktopStore(dir)),
    // The name only names a new project in the account: a rename doesn't open the degree anew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dir, syncing],
  );
  useEffect(() => () => store.close(), [store]);
  const place = usePlace(dir, syncing);
  return (
    <App
      store={store}
      name={name}
      switcher={
        <AppSwitcher
          app="waypoint"
          openPage={openAccountPage}
          list={{ label: t("Your study plans"), onSelect: onHome }}
        >
          <Mark className="size-[22px]" />
        </AppSwitcher>
      }
      onActivated={onActivated}
      account={account}
      accountSettings={accountSettings}
      ask={ask}
      practice={
        syncing ? (course, topic) => void openInPrimer(dir, course, topic) : undefined
      }
      work={sync && startTask}
      place={place}
      openPage={openAccountPage}
      calendar={fetchCalendar}
      plan={dir}
      templateSource={templates}
      notify={notify}
      memory={memory}
      onPlans={memory?.onPlans}
      sync={sync}
    />
  );
}

/** With no degree open: a new one, Open folder… and the degrees opened lately. */
function DegreePicker({
  onOpen,
  account,
  syncing,
  onSignIn,
}: {
  onOpen: (recent: Recent) => void;
  account?: React.ReactNode;
  /** Signs in, while signed out: reading a calendar needs an account. */
  onSignIn?: () => void;
  /** Signed in with sync on: the account's degrees not on this computer show too. */
  syncing: boolean;
}) {
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [inAccount, setElsewhere] = useState<ServerProject[]>([]);
  // With sync off, the account's degrees aren't offered.
  const elsewhere = syncing ? inAccount : [];
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    invoke<{ recent: Recent[] }>("degrees_list").then(
      (list) => setRecent(list.recent),
      () => setRecent([]),
    );
  }, []);

  useEffect(() => {
    if (!syncing) return;
    let current = true;
    Promise.all([server.projects(), invoke<Linked[]>("link_list")]).then(
      ([projects, linked]) => {
        if (!current) return;
        const here = new Set(linked.map((link) => link.projectId));
        setElsewhere(projects.filter((project) => !here.has(project.id)));
      },
      // Offline: only the degrees on this computer.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [syncing]);

  /** A degree of the account in a new folder here, which its first sync fills. */
  const bringHere = async (project: ServerProject) => {
    setProblem(null);
    try {
      const dir = await invoke<string>("degrees_create", {
        name: project.name,
        unique: true,
      });
      await invoke("link_save", { dir, projectId: project.id, state: "" });
      await open(dir);
    } catch (error) {
      setProblem(typeof error === "string" ? error : String(error));
    }
  };

  const open = async (dir: string) => {
    setProblem(null);
    try {
      onOpen(await invoke<Recent>("degrees_opened", { dir }));
    } catch (error) {
      setProblem(typeof error === "string" ? error : String(error));
    }
  };

  return (
    <NewDegree
      account={account}
      onDrag={dragWindow}
      guide={
        recent?.length === 0
          ? "https://scholarkit.app/docs/waypoint/getting-started/"
          : undefined
      }
      first={recent?.length === 0 && elsewhere.length === 0}
      calendar={onSignIn ? undefined : fetchCalendar}
      onSignIn={onSignIn}
      onCreate={async (name, files, next) => {
        const dir = await invoke<string>("degrees_create", {
          name,
          unique: false,
        }).catch(fail);
        const store = desktopStore(dir);
        for (const [path, source] of Object.entries(files))
          await store.writePage(path, source);
        writeSetupNext(dir, next);
        await open(dir);
      }}
      links={
        <button
          type="button"
          className={START_LINK}
          onClick={() =>
            void invoke<Recent | null>("degrees_pick").then(
              (picked) => picked && onOpen(picked),
              (error: unknown) => setProblem(String(error)),
            )
          }
        >
          <FolderOpen aria-hidden />
          {t("Open folder…")}
        </button>
      }
    >
      {problem && (
        <p className="mt-3 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      {recent !== null && recent.length > 0 && (
        <StartSection title={t("Recent")}>
          <ul className="-mx-1 space-y-0.5">
            {recent.map((degree) => (
              <li key={degree.path}>
                <button
                  type="button"
                  title={degree.path}
                  onClick={() => void open(degree.path)}
                  className="flex w-full min-w-0 items-baseline gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-muted"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{degree.name}</span>
                  <span className="flex-none text-2xs text-muted-foreground">
                    {formatOpened(degree.openedAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </StartSection>
      )}
      {elsewhere.length > 0 && (
        <StartSection title={t("In your account, not on this computer yet")}>
          <ul className="-mx-1 space-y-0.5">
            {elsewhere.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  onClick={() => void bringHere(project)}
                  className="flex w-full min-w-0 items-baseline gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-muted"
                >
                  <Cloud
                    aria-hidden
                    className="size-3.5 flex-none self-center text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {project.name}
                  </span>
                  <span className="flex-none text-2xs text-muted-foreground">
                    {t("opens in a new folder")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </StartSection>
      )}
    </NewDegree>
  );
}

/**
 * Waypoint on the desktop: degrees as folders on this computer, which need no
 * account, and the Scholarkit account, which signs in through the browser.
 */
export function Desktop() {
  useWindowButtons();
  const [degree, setDegree] = useState<Recent | null>(null);
  const [last] = useState(() => {
    try {
      return localStorage.getItem(LAST);
    } catch {
      // No storage: start on the list.
      return null;
    }
  });
  // Whether the degree opened last was looked for yet.
  const [started, setStarted] = useState(last === null);

  useEffect(() => {
    if (!last) return;
    invoke<Recent>("degrees_opened", { dir: last }).then(
      (found) => {
        setDegree(found);
        setStarted(true);
      },
      () => {
        remember(null);
        setStarted(true);
      },
    );
  }, [last]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [syncOn, setSyncOn] = useSyncSetting("waypoint");
  const syncing = signedIn === true && syncOn;
  const sync = signedIn ? { on: syncOn, set: setSyncOn } : undefined;

  // Sync on, every degree on this computer comes into the account, not only the open one.
  const openDir = degree?.path;
  useEffect(() => {
    if (!syncing) return;
    let stopped = false;
    void invoke<{ recent: Recent[] }>("degrees_list").then(
      (list) => syncAll(list.recent, server, { skip: openDir, stopped: () => stopped }),
      () => {},
    );
    return () => {
      stopped = true;
    };
    // Once each time sync starts: the open degree syncs in its own window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncing]);

  useEffect(() => {
    invoke<boolean>("account_signed_in").then(setSignedIn, () => setSignedIn(false));
  }, []);

  // Readings linked to Binder items ask the account's binders how far each is.
  const linked = account !== null;
  useEffect(() => {
    setBinderSource(linked ? accountBinderSource(server, openAccountPage) : null);
    setBinderWriter(linked ? serverBinderWriter(server) : null);
    setDocumentSource(linked ? serverDocumentSource(server, openAccountPage) : null);
    return () => {
      setBinderSource(null);
      setBinderWriter(null);
      setDocumentSource(null);
    };
  }, [linked]);

  useEffect(
    () => (signedIn ? connectTasks(server.tasks(false)) : undefined),
    [signedIn],
  );
  // What arrives in the account's notifications while the window is in the background.
  useEffect(
    () =>
      setSystemNotifier((title, body) => {
        void invoke("system_notify", { title, body }).catch(() => {});
      }),
    [],
  );

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    server.me().then(
      (me) => {
        if (!current) return;
        if (me) setAccount(me);
        else setSignedIn(false);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [signedIn]);

  const signIn = async (create: boolean) => {
    setAccount(await invoke<Account>("account_sign_in", { create }).catch(fail));
    setSignedIn(true);
  };

  const signOut = async () => {
    await invoke("account_sign_out").catch(fail);
    setAccount(null);
    setSignedIn(false);
  };

  const accountMenu = (place: "header" | "settings") => (
    <AccountMenu
      place={place}
      signedIn={signedIn === true}
      account={account}
      loadUsage={loadUsage}
      onSignIn={() => setSigningIn(true)}
      onManage={() => openAccountPage("/account")}
      onUpgrade={openAccountPage}
      openLink={openExternal}
      onSignOut={signOut}
      sync={sync}
    />
  );

  const header = signedIn === null ? undefined : accountMenu("header");
  return (
    <UpgradeProvider
      onUpgrade={account ? openAccountPage : null}
      openLink={openExternal}
      plan={account?.plan}
    >
      <SupportProvider
        app="waypoint"
        account={account}
        plan={account?.plan}
        details={systemDetails(__APP_VERSION__, "desktop")}
        send={async (message) =>
          account
            ? server.contactSupport(message)
            : contactSupportSignedOut(await invoke<string>("account_server"), message)
        }
        openLink={openExternal}
      >
        <FeedbackProvider
          app="waypoint"
          account={account}
          version={__APP_VERSION__}
          send={(feedback) => server.rateExperience(feedback)}
          shouldAsk={() => server.shouldAskRating("waypoint")}
        >
          {!started || signedIn === null ? null : degree ? (
            <OpenDegree
              key={degree.path}
              dir={degree.path}
              name={degree.name}
              onHome={() => {
                remember(null);
                setDegree(null);
              }}
              account={header}
              onActivated={signedIn ? reportActivation : undefined}
              accountSettings={signedIn === null ? undefined : accountMenu("settings")}
              memory={account ? waypointMemory : undefined}
              sync={sync}
            />
          ) : (
            <>
              <DegreePicker
                account={header}
                syncing={syncing}
                onSignIn={signedIn ? undefined : () => setSigningIn(true)}
                onOpen={(opened) => {
                  remember(opened.path);
                  setDegree(opened);
                }}
              />
              <TaskTray app="waypoint" openPage={openAccountPage} />
            </>
          )}
          {signingIn && (
            <AccountDialog
              onSignIn={async (create) => {
                await signIn(create);
                setSigningIn(false);
              }}
              onCancelSignIn={() => void invoke("account_cancel_sign_in")}
              onClose={() => {
                void invoke("account_cancel_sign_in");
                setSigningIn(false);
              }}
            />
          )}
        </FeedbackProvider>
      </SupportProvider>
    </UpgradeProvider>
  );
}
