import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { GraduationCap } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import App from "@/App";
import type { Account } from "@scholarkit/editor/lib/account";
import { connectTo, type Connect } from "@scholarkit/editor/lib/sync";
import {
  connectTasks,
  refreshNotifications,
  startTask,
} from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";
import {
  WaypointServer,
  templateSource,
  desktopTransport,
  feedControl,
  weekEmailControl,
} from "@/lib/server";
import {
  answerAsk,
  forgetPhone,
  phonePushControl,
  registerPhone,
  shouldAsk,
} from "@/lib/phone-push";
import {
  AccountButton,
  AccountSide,
  PhoneApp,
  indexedDbCache,
  offlineStore,
  onNoticePress,
  onPush,
  PushAskSheet,
  replaceNotices,
  setNoticeButtons,
  StoreServer,
  loadPhoneStore,
  withAiConsent,
  type OfflineStore,
  type KeptCopies,
  type OpenAccount,
  type PhoneAccount,
  type PhoneStore,
} from "@scholarkit/mobile";
import { AssistantError } from "@scholarkit/assistant";
import type { Scheduler } from "@/lib/use-reminders";
import { assistantTurn } from "@/lib/ask";
import { notAllowedText } from "@/lib/plan";
import { primerPractice } from "@/lib/primer";
import { AccountMenu } from "./AccountMenu";
import { Mark } from "./Mark";
import { NewPhoneDegree } from "./phone/NewPhoneDegree";
import { PhoneSettings } from "./phone/PhoneSettings";
import { fromPhone, pageAddress } from "@scholarkit/account-menu/addresses";

/**
 * Waypoint on the phone (the spike): signed in to the Scholarkit account, the account's degrees,
 * each kept on the phone so it opens and changes without a connection. Reminders are handed
 * to the system, so they come while Waypoint is closed. Plans and AI credits are sold through the
 * App Store or Google Play, as the stores require (@scholarkit/mobile, usePurchases).
 */

const server = new WaypointServer(desktopTransport);
const reportActivation = () => void server.reportActivation();
const templates = templateSource(server);
/** Reads a learning platform's calendar link through our server. */
const fetchCalendar = (url: string) => server.fetchCalendar(url);
/** Why a guide wasn't read or a plan not drafted: the person didn't allow it. */
const notAllowed = () =>
  new AssistantError("not_allowed", "Sending to Mistral isn't allowed.");
// Nothing goes to the model before the person allows it, once.
const ask = withAiConsent(assistantTurn(), notAllowed);
const work = withAiConsent(startTask, () => new Error(notAllowedText()));
// The spike's name for the phone's copies, so degrees opened then still open offline.
const cache = indexedDbCache("waypoint-offline", "degrees");
const LAST = "waypoint.phone.degree";
/** The app's name, which no language translates. */
const APP_NAME = "Waypoint";

/** The sync service on the account's server: wss: for https:. */
const syncAddress = async () =>
  `${(await invoke<string>("account_server")).replace(/^http/, "ws")}/api/sync`;

/** A live connection, signed in with a short ticket the account's token buys, anew on each reconnect. */
const connectPhone: Connect = async (id, doc) =>
  connectTo(await syncAddress(), async () => (await server.syncTicket(id)).ticket)(
    id,
    doc,
  );

/** The coming reminders, handed to the system in place of those handed before. */
const schedule: Scheduler = (reminders) =>
  replaceNotices(reminders.map((one) => ({ ...one, kind: one.buttons })));

/** The buttons on reminders, in the app's language: set once the app starts. */
const buttons = () =>
  setNoticeButtons([
    {
      id: "deadline",
      buttons: [
        { id: "done", title: t("Mark done"), open: true },
        { id: "later", title: t("Remind me in 1 hour") },
      ],
    },
    { id: "later", buttons: [{ id: "later", title: t("Remind me in 1 hour") }] },
  ]).catch(() => {
    // An older phone without buttons: the reminders still come.
  });

/** Where an older app gets its update: Waypoint's page, which links the stores. */
const openStore = () =>
  void invoke("open_in_browser", { url: "https://scholarkit.app/waypoint" }).catch(
    () => {},
  );

const openLink = (url: string) =>
  void invoke("open_in_browser", { url }).catch(() => {});

/** The server's side of store purchases, and the phone's store, loaded once. */
const storeServer = new StoreServer(desktopTransport, "waypoint");
const BUNDLE_ID = "com.dwarsbit.waypoint";
let phoneStore: Promise<PhoneStore | null> | null = null;
const loadStore = () =>
  (phoneStore ??= loadPhoneStore(
    /Android/.test(navigator.userAgent) ? "android" : "ios",
  ).catch(() => null));

/** Opens a page of the account in the browser, without the plans and credits it sells there. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: pageAddress(fromPhone(path), url) }),
  );

const loadUsage = () => server.usage();

/** The account's menu and settings, on the list of study plans and in an open one. */
function Side({
  account,
  onSignOut,
  onPlan,
  children,
}: OpenAccount & Pick<ComponentProps<typeof AccountSide>, "children">) {
  return (
    <AccountSide
      account={account}
      server={storeServer}
      loadStore={loadStore}
      bundleId={BUNDLE_ID}
      openLink={openLink}
      openAccountPage={openAccountPage}
      onPlan={onPlan}
      use="course"
      menu={(place, upgrade) => (
        <AccountMenu
          place={place}
          signedIn
          account={account}
          loadUsage={loadUsage}
          onManage={() => openAccountPage("/account")}
          onUpgrade={upgrade}
          sellsInApp
          openLink={openLink}
          onSignOut={onSignOut}
        />
      )}
    >
      {children}
    </AccountSide>
  );
}

/** The avatar on the list of study plans: the account, before one is open. */
function ListAccount(props: OpenAccount) {
  const [open, setOpen] = useState(false);
  return (
    <Side {...props}>
      {({ settings }) => (
        <>
          <AccountButton account={props.account} onClick={() => setOpen(true)} />
          {open && (
            <PhoneSettings
              account={settings}
              version={__APP_VERSION__}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Side>
  );
}

/** A study plan of the account, from the phone's copy and in step with the server. */
const degreeStore = (id: string) =>
  offlineStore(id, connectPhone, cache, {
    firstOpen: t("Connect to the internet to open this study plan for the first time."),
  });

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

/** The "You're offline" line while the phone can't reach the server (mock 4). */
function useOnline(store: OfflineStore) {
  return useSyncExternalStore(store.onOnline, store.online);
}

function OpenDegree({
  id,
  name,
  account,
  onHome,
  onSignOut,
  onPlan,
}: {
  id: string;
  name: string;
  account: Account;
  onHome: () => void;
  onSignOut: () => Promise<void>;
  onPlan: (plan: string) => void;
}) {
  const store = useMemo(() => degreeStore(id), [id]);
  // Closed a moment after unmount: React runs effects twice in development, and the second run
  // keeps the same store, which must still be open.
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(closing.current);
    return () => {
      closing.current = setTimeout(() => store.close());
    };
  }, [store]);
  return (
    <DegreeView
      store={store}
      id={id}
      name={name}
      account={account}
      onHome={onHome}
      onSignOut={onSignOut}
      onPlan={onPlan}
    />
  );
}

function DegreeView({
  store,
  id,
  name,
  account,
  onHome,
  onSignOut,
  onPlan,
}: {
  store: OfflineStore;
  id: string;
  name: string;
  account: Account;
  onHome: () => void;
  onSignOut: () => Promise<void>;
  onPlan: (plan: string) => void;
}) {
  const feed = useMemo(() => feedControl(server, id), [id]);
  const week = useMemo(() => weekEmailControl(server, id), [id]);
  const push = useMemo(() => phonePushControl(server, id), [id]);
  const online = useOnline(store);
  const place = useMemo(() => ({ project: id }), [id]);
  useEffect(() => connectTasks(server.tasks(false)), []);
  // Pushes: the token for this study plan, the question before the phone's own (once), and a
  // quiet push when the plan changed elsewhere, which connects now.
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    void registerPhone(server, id).catch(() => {});
    void shouldAsk().then(setAsking);
    return onPush((data) => {
      if (data.kind === "refresh" && data.project === id) store.wake();
      // Something new in the account's notifications: the bell shows it at once.
      if (data.kind === "notification") void refreshNotifications();
    });
  }, [id, store]);
  return (
    <>
      <Side account={account} onSignOut={onSignOut} onPlan={onPlan}>
        {({ menu, settings }) => (
          <App
            store={store}
            name={name}
            onActivated={reportActivation}
            account={menu}
            accountSettings={settings}
            ask={ask}
            practice={(course, topic) =>
              openAccountPage(primerPractice(id, course, topic))
            }
            work={work}
            place={place}
            openPage={openAccountPage}
            calendar={fetchCalendar}
            plan={id}
            feed={feed}
            week={week}
            phonePush={push}
            templateSource={templates}
            schedule={schedule}
            phone={{ onDegrees: onHome, offline: !online, presses: onNoticePress }}
          />
        )}
      </Side>
      {asking && (
        <PushAskSheet
          app="Waypoint"
          kinds={[
            { label: t("The evening before a deadline") },
            { label: t("Before a lecture") },
            { label: t("Weak spots before an exam") },
            {
              label: t("Your week, every Monday at 07:00"),
              badge:
                account.plan === "plus" || account.plan === "pro"
                  ? undefined
                  : t("Plus"),
            },
          ]}
          onAllow={() => {
            setAsking(false);
            void answerAsk(true).then(() => registerPhone(server, id).catch(() => {}));
          }}
          onClose={() => {
            setAsking(false);
            void answerAsk(false);
          }}
        />
      )}
    </>
  );
}

/** Waypoint's side of the phone shell: its Rust sign-in and its server. */
const account: PhoneAccount = {
  signedIn: () => invoke<boolean>("account_signed_in"),
  me: () => server.me(),
  signIn: (create) => invoke<Account>("account_sign_in", { create }).catch(fail),
  cancelSignIn: () => void invoke("account_cancel_sign_in"),
  signOut: async () => {
    // While still signed in: the server forgets this phone's pushes.
    await forgetPhone(server);
    await invoke<void>("account_sign_out").catch(fail);
  },
  projects: () => server.projects(),
  minVersion: () => server.mobileMinVersion(),
};

/** What signing out sends to the account and then clears from the phone. */
const kept: KeptCopies = {
  docs: cache,
  server,
  // The reminders handed to the phone name deadlines and courses.
  clear: () => replaceNotices([]),
};

export function Mobile() {
  return (
    <PhoneApp
      name={APP_NAME}
      icon={<Mark className="size-7" />}
      loadingIcon={<Mark className="size-[22px]" />}
      version={__APP_VERSION__}
      account={account}
      kept={kept}
      openStore={openStore}
      rememberKey={LAST}
      onStart={() => void buttons()}
      words={{
        tagline: t("Deadlines, readings and what to review, for all your studies."),
        accountLine: t("One Scholarkit account for Waypoint, Binder and Cursive."),
        opening: t("Opening Waypoint…"),
        openingList: t("Opening your study plans…"),
        title: t("Study plans"),
        listTitle: t("Your study plans"),
        empty: t("No study plans yet"),
        offline: t(
          "The study plans you opened on this phone still open. Connect to make a new one.",
        ),
        create: t("New study plan"),
      }}
      tile={<GraduationCap />}
      menu={(open) => <ListAccount {...open} />}
      newProject={(sheet) => (
        <NewPhoneDegree
          server={server}
          openStore={degreeStore}
          calendar={fetchCalendar}
          {...sheet}
        />
      )}
    >
      {({ project, account: signedIn, onHome, onSignOut, onPlan }) => (
        <OpenDegree
          id={project.id}
          name={project.name}
          account={signedIn}
          onHome={onHome}
          onSignOut={onSignOut}
          onPlan={onPlan}
        />
      )}
    </PhoneApp>
  );
}
