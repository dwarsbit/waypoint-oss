import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import App from "@/App";
import { BUTTON, Dialog, messageOf } from "@scholarkit/editor/components/Dialog";
import { connectToServer } from "@scholarkit/editor/lib/sync";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import {
  WaypointServer,
  browserTransport,
  feedControl,
  templateControl,
  templateSource,
  weekEmailControl,
  type Account,
  type ServerProject,
} from "@/lib/server";
import { serverStore, whenSaved } from "@/lib/store";
import { templateAddress } from "@scholarkit/degree/template";
import { DEGREE_FILE } from "@/lib/year";
import { webAddresses } from "@/lib/web-address";
import { useProjectStart } from "@scholarkit/account-menu/starts";
import {
  accountPage,
  coursePath,
  pageAddress,
  signInPage,
  unavailablePage,
} from "@scholarkit/account-menu/addresses";
import { ServerError } from "@scholarkit/editor/lib/account";
import { serverBinderWriter, setBinderWriter } from "@/lib/binder-writes";
import { primerPractice } from "@/lib/primer";
import {
  holdTab,
  openTab,
  serverDocumentSource,
  setDocumentSource,
} from "@/lib/documents";
import { t } from "@scholarkit/i18n";
import {
  AppSwitcher,
  connectTasks,
  FeedbackProvider,
  onAccountChange,
  ProjectsPage,
  startTask,
  SupportProvider,
  systemDetails,
  TaskTray,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import { AccountMenu } from "./AccountMenu";
import { Mark } from "./Mark";
import { filesOf, NewDegree, splitPeriods } from "./NewDegree";
import { SetupForm, type CreatePlan } from "./Setup";
import { writeSetupNext } from "@/lib/setup";
import { SPLIT_OPTIONS, spanProblem } from "./Forms";
import { assistantTurn } from "@/lib/ask";
import { memoryAt } from "@scholarkit/editor/lib/memory";
import {
  accountBinderSource,
  setBinderSource,
} from "@scholarkit/editor/references/binders";

const server = new WaypointServer(browserTransport);
const reportActivation = () => void server.reportActivation();
/** The assistant's memory in Waypoint: the settings change it. */
const memory = {
  here: memoryAt(server, "Waypoint", {}),
  onPlans: () => window.location.assign(accountPage("/account#plan")),
};
/** Our model, for a deadline's work-back plan. */
const ask = assistantTurn();

/** Reads a learning platform's calendar link through our server. */
const fetchCalendar = (url: string) => server.fetchCalendar(url);

/** The app's name, which no language translates. */
const APP_NAME = "Waypoint";

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** The app's addresses on its own host: the list at /projects, one at /projects/<id>. */
const ADDRESS = webAddresses(import.meta.env.BASE_URL);

/** Waypoint's icon at the top left, with the list of Scholarkit's apps. */
const switcher = (
  <AppSwitcher app="waypoint">
    <Mark className="size-[22px]" />
  </AppSwitcher>
);

/** The avatar at the end of the header, as in the desktop app. */
const accountMenu = (account: Account, place?: "settings") => (
  <AccountMenu
    place={place}
    signedIn
    account={account}
    loadUsage={loadUsage}
    external={false}
    onManage={() => window.location.assign(accountPage("/account"))}
    onUpgrade={(path) => window.location.assign(accountPage(path))}
    onSignOut={async () => {
      await server.signOut();
      window.location.assign(signInPage());
    }}
  />
);

const subscribeToAddress = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
};

function go(path: string) {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/**
 * Writes a new degree's first files and waits until the server has them. A degree that has files
 * already stays as it is.
 */
async function fill(id: string, files: Record<string, string>) {
  const store = serverStore(id, connectToServer);
  try {
    if ((await store.load())[DEGREE_FILE] !== undefined) return;
    for (const [path, source] of Object.entries(files))
      await store.writePage(path, source);
    await whenSaved(store);
  } finally {
    store.close();
  }
}

/** The template in the address, `?template=@user/slug`, as its page's Add link gives it. */
const templateInAddress = () =>
  templateAddress(new URLSearchParams(window.location.search).get("template") ?? "") ??
  undefined;

/**
 * The account's study plans, and New study plan. With a template in the address, the student
 * chooses the study plan it goes to, or makes one.
 */
function Degrees({ account }: { account: Account }) {
  const [template] = useState(templateInAddress);
  const to = (id: string) =>
    ADDRESS.of(id) + (template ? `?${new URLSearchParams({ template })}` : "");
  const create: CreatePlan = async (name, files, next) => {
    const degree = await server.createProject(name, "online");
    await fill(degree.id, files);
    writeSetupNext(degree.id, next);
    go(to(degree.id));
  };

  return (
    <ProjectsPage
      appName={APP_NAME}
      kind="plan"
      client={server}
      userId={account.id}
      mark={<Mark className="size-9" />}
      corner={switcher}
      account={accountMenu(account)}
      notice={
        template && (
          <p className={NOTICE}>
            {t(
              "Choose the study plan to add the template {template} to, or make a new one.",
              { template },
            )}
          </p>
        )
      }
      hrefOf={to}
      onOpen={(id) => go(to(id))}
      start={<FirstDegree account={account} template={template} onCreate={create} />}
      dialog={(close) => (
        <Dialog title={t("New study plan")} onClose={close} className="new-plan">
          <div className="mt-4">
            <SetupForm
              onCreate={create}
              calendar={fetchCalendar}
              coursesLater={Boolean(template)}
            />
          </div>
        </Dialog>
      )}
    />
  );
}

const NOTICE =
  "mb-4 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2 text-[13px]";

/** The page of an account with no study plans yet: the form for the first one. */
function FirstDegree({
  account,
  template,
  onCreate,
}: {
  account: Account;
  template?: string;
  onCreate: CreatePlan;
}) {
  useEffect(() => {
    document.title = t("New study plan · Waypoint");
  }, []);
  return (
    <NewDegree
      guide="https://scholarkit.app/docs/waypoint/getting-started/"
      corner={switcher}
      account={accountMenu(account)}
      notice={
        template && (
          <p className={NOTICE}>
            {t("Make a study plan first. The template {template} comes in next.", {
              template,
            })}
          </p>
        )
      }
      onCreate={onCreate}
      calendar={fetchCalendar}
      coursesLater={Boolean(template)}
    />
  );
}

/**
 * A degree at its address. One just made on the Scholarkit home gets its first year first; only
 * its owner can write it, and only when the degree has no files.
 */
function DegreeAt({ id, account }: { id: string; account: Account }) {
  const start = useProjectStart(id, async ({ year }) => {
    if (!year || spanProblem(year.starts, year.ends)) return;
    const { role } = await server.project(id);
    if (role !== "owner") return;
    const split = SPLIT_OPTIONS().find(({ value }) => value === year.split)?.value;
    await fill(
      id,
      filesOf({ ...year, periods: splitPeriods(year.starts, year.ends, split) }),
    );
    // The home's form asks for the year only: the courses are next.
    writeSetupNext(id, "courses");
  });
  if (start === "ready") return <OpenDegreePage id={id} account={account} />;
  const problem = start === "filling" ? null : start.problem;
  return (
    <AppLoading
      mark={<Mark className="size-[22px]" />}
      failed={problem !== null}
      status={problem ?? t("Opening your study plan…")}
    >
      {problem !== null && (
        <button
          type="button"
          className={BUTTON}
          onClick={() => window.location.reload()}
        >
          {t("Try again")}
        </button>
      )}
    </AppLoading>
  );
}

// A store closes a moment after its screen goes, so a screen that
// comes straight back (as React does in development) keeps it.
const closing = new WeakMap<object, ReturnType<typeof setTimeout>>();

/** The year in the address, `?year=<folder>`, as the Scholarkit home links one. */
const yearInAddress = () =>
  new URLSearchParams(window.location.search).get("year") || undefined;

/** Takes the year and the template out of the address: the app keeps them from then on. */
function dropYearFromAddress() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("year") && !params.has("template")) return;
  params.delete("year");
  params.delete("template");
  const rest = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash,
  );
}

/** One degree of the account, open. */
function OpenDegreePage({ id, account }: { id: string; account: Account }) {
  const [year] = useState(yearInAddress);
  const [template] = useState(templateInAddress);
  useEffect(dropYearFromAddress, []);
  const store = useMemo(() => serverStore(id, connectToServer), [id]);
  const feed = useMemo(() => feedControl(server, id), [id]);
  const week = useMemo(() => weekEmailControl(server, id), [id]);
  const templates = useMemo(() => templateControl(server, id), [id]);
  const following = useMemo(() => templateSource(server), []);
  const place = useMemo(() => ({ project: id }), [id]);
  const [info, setInfo] = useState<ServerProject | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    clearTimeout(closing.get(store));
    return () => {
      closing.set(
        store,
        setTimeout(() => store.close(), 1_000),
      );
    };
  }, [store]);

  useEffect(() => {
    let current = true;
    const read = () =>
      server.project(id).then(
        (degree) => {
          if (!current) return;
          setInfo(degree);
          document.title = `${degree.name} · ${APP_NAME}`;
        },
        (error: unknown) => {
          if (!current) return;
          // Deleted, or not shared with this account: the account's page says so.
          if (error instanceof ServerError && error.status === 404)
            window.location.replace(unavailablePage("waypoint", id));
          else setProblem(messageOf(error));
        },
      );
    void read();
    // Renamed elsewhere.
    const stop = onAccountChange(["projects"], read);
    return () => {
      current = false;
      stop();
    };
  }, [id]);

  if (!info) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={problem ?? t("Opening your study plan…")}
      >
        {problem && (
          <a href={ADDRESS.list} className={BUTTON}>
            {t("Go to your study plans")}
          </a>
        )}
      </AppLoading>
    );
  }
  return (
    <App
      store={store}
      name={info.name}
      switcher={switcher}
      onActivated={reportActivation}
      account={accountMenu(account)}
      accountSettings={accountMenu(account, "settings")}
      ask={ask}
      practice={(course, topic) =>
        window.open(
          pageAddress(primerPractice(id, course, topic)),
          "_blank",
          "noopener",
        )
      }
      work={startTask}
      place={place}
      calendar={fetchCalendar}
      feed={feed}
      week={week}
      templates={templates}
      openCourse={(course) =>
        window.open(pageAddress(coursePath(course)), "_blank", "noopener")
      }
      project={id}
      plan={id}
      templateSource={following}
      openTemplate={template}
      memory={memory}
      onPlans={memory.onPlans}
      year={year}
    />
  );
}

/**
 * Waypoint in the browser, on the Scholarkit server: the account's degrees at /projects, one at
 * /projects/<id>. Signed out, it goes to the server's sign-in page and comes back.
 */
export function Web() {
  const path = useSyncExternalStore(subscribeToAddress, () => window.location.pathname);

  // One address for the list: anything else under /waypoint goes there.
  useEffect(() => {
    const better = ADDRESS.better(path);
    if (better === null) return;
    window.history.replaceState(
      null,
      "",
      better + window.location.search + window.location.hash,
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);
  const [account, setAccount] = useState<Account | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Readings linked to Binder items ask the account's binders how far each is.
  useEffect(() => {
    if (!account) return;
    setBinderSource(
      accountBinderSource(server, (page) =>
        window.open(pageAddress(page), "_blank", "noopener"),
      ),
    );
    setBinderWriter(serverBinderWriter(server));
    setDocumentSource(serverDocumentSource(server, openTab, holdTab));
    return () => {
      setBinderSource(null);
      setBinderWriter(null);
      setDocumentSource(null);
    };
  }, [account]);

  const signedIn = account !== null;
  useEffect(
    () => (signedIn ? connectTasks(server.tasks(true)) : undefined),
    [signedIn],
  );

  useEffect(() => {
    server.me().then(
      (me) => {
        if (me) setAccount(me);
        else {
          window.location.assign(signInPage(window.location.href));
        }
      },
      (error: unknown) => setProblem(messageOf(error)),
    );
  }, []);

  if (!account) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={problem ?? t("Opening Waypoint…")}
      >
        {problem && (
          <button
            type="button"
            className={BUTTON}
            onClick={() => window.location.reload()}
          >
            {t("Try again")}
          </button>
        )}
      </AppLoading>
    );
  }

  const id = ADDRESS.idIn(path);
  return (
    <UpgradeProvider
      onUpgrade={(page) => window.location.assign(accountPage(page))}
      plan={account.plan}
    >
      <SupportProvider
        app="waypoint"
        account={account}
        plan={account.plan}
        details={systemDetails(__APP_VERSION__, "web")}
        send={(message) => server.contactSupport(message)}
      >
        <FeedbackProvider
          app="waypoint"
          account={account}
          version={__APP_VERSION__}
          send={(feedback) => server.rateExperience(feedback)}
          shouldAsk={() => server.shouldAskRating("waypoint")}
        >
          {id ? (
            <DegreeAt key={id} id={id} account={account} />
          ) : (
            <>
              <Degrees account={account} />
              <TaskTray app="waypoint" />
            </>
          )}
        </FeedbackProvider>
      </SupportProvider>
    </UpgradeProvider>
  );
}
