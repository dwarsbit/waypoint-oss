import * as Y from "yjs";
import {
  LAYOUT,
  readPages,
  removeFromDoc,
  writeDocPage,
} from "@scholarkit/editor/lib/project-doc";
import type { Connect, Connection } from "@scholarkit/editor/lib/sync";
import { t } from "@scholarkit/i18n";

/**
 * A project of the account on the phone: its document (Yjs), with a copy on the phone. The
 * project opens from the copy, without a connection, and every change lands in the copy first.
 * While the phone is online the document is kept in step with the server, which merges what the
 * phone changed offline with what changed elsewhere. Waypoint keeps its degrees this way; Cursive
 * and Binder will keep their projects the same way.
 */

/** A project's pages, as the apps' stores give them (Waypoint's `DegreeStore` is one). */
export interface PageStore {
  place: "account";
  load(): Promise<Record<string, string>>;
  subscribe(listener: (pages: Record<string, string>) => void): () => void;
  writePage(path: string, source: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** Whether every change is in the phone's copy. */
  saved(): boolean;
  onSaved(listener: () => void): () => void;
  close(): void;
}

/** Where the phone keeps its copies: one document's state per degree. Tests keep them in memory. */
export interface DocCache {
  get(id: string): Promise<Uint8Array | null>;
  set(id: string, state: Uint8Array): Promise<void>;
}

/** A project on the phone, and whether the server can be reached for it. */
export interface OfflineStore extends PageStore {
  /** Whether the live connection to the server is up. */
  online(): boolean;
  /** Called when the connection comes up or goes down. Returns a function that stops it. */
  onOnline(listener: () => void): () => void;
  /** Connects now if it isn't: after a push said the project changed elsewhere. */
  wake(): void;
}

const LOCAL = "phone";
const CACHE = "cache";

export function offlineStore(
  id: string,
  connect: Connect,
  cache: DocCache,
  {
    retryMs = 15_000,
    saveMs = 300,
    firstOpen = t("Connect to the internet to open this for the first time."),
  }: {
    /** How long after a failed connection it tries again. */
    retryMs?: number;
    /** How long after a change the copy is written. */
    saveMs?: number;
    /** Why a project never opened on this phone doesn't open offline, in the app's words. */
    firstOpen?: string;
  } = {},
): OfflineStore {
  const doc = new Y.Doc();
  const listeners = new Set<(pages: Record<string, string>) => void>();
  const savedListeners = new Set<() => void>();
  const onlineListeners = new Set<() => void>();
  let connection: Connection | null = null;
  let connecting = false;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<void> = Promise.resolve();
  let unwritten = false;

  const tellSaved = () => savedListeners.forEach((listener) => listener());
  const tellOnline = () => onlineListeners.forEach((listener) => listener());

  /** Writes the copy now: the whole document, so one read brings it back. */
  const write = () => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    const state = Y.encodeStateAsUpdate(doc);
    writing = writing
      .then(() => cache.set(id, state))
      .catch(() => {})
      .then(() => {
        if (saveTimer === undefined) {
          unwritten = false;
          tellSaved();
        }
      });
    return writing;
  };

  doc.on("update", (_update: Uint8Array, origin: unknown) => {
    if (origin === CACHE) return;
    unwritten = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void write(), saveMs);
    tellSaved();
    if (origin === LOCAL || listeners.size === 0) return;
    const pages = readPages(doc);
    listeners.forEach((listener) => listener(pages));
  });

  const online = () =>
    connection !== null && (connection.presence?.connected?.() ?? true);

  /** Opens the live connection; until it is up, tries again now and then. */
  const goOnline = async (): Promise<void> => {
    if (closed || connection || connecting) return;
    connecting = true;
    clearTimeout(retry);
    try {
      const opened = await connect(id, doc);
      if (closed) {
        opened.close();
        return;
      }
      connection = opened;
      opened.presence?.onChange(tellOnline);
      opened.onUnsynced(tellSaved);
      tellOnline();
    } catch (error) {
      if (!closed) retry = setTimeout(() => void goOnline(), retryMs);
      throw error;
    } finally {
      connecting = false;
    }
  };

  const whenOnline = () => void goOnline().catch(() => {});

  const change = (work: () => void) => {
    doc.transact(work, LOCAL);
    return Promise.resolve();
  };

  return {
    place: "account",
    wake: whenOnline,
    load: async () => {
      const kept = await cache.get(id);
      if (closed) throw new Error(t("It was closed before it opened."));
      if (typeof window !== "undefined") window.addEventListener("online", whenOnline);
      if (kept) {
        Y.applyUpdate(doc, kept, CACHE);
        whenOnline();
      } else {
        // Never opened on this phone: the first time needs the server.
        try {
          await goOnline();
        } catch {
          throw new Error(firstOpen);
        }
        await write();
      }
      if (doc.getMap("meta").get("layout") === undefined)
        doc.transact(() => doc.getMap("meta").set("layout", LAYOUT), LOCAL);
      return readPages(doc);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    writePage: (path, source) => change(() => writeDocPage(doc, path, source)),
    remove: (path) => change(() => removeFromDoc(doc, path)),
    // Saved once the copy on the phone has it: the server gets it when it can.
    saved: () => !unwritten,
    onSaved: (listener) => {
      savedListeners.add(listener);
      return () => savedListeners.delete(listener);
    },
    online,
    onOnline: (listener) => {
      onlineListeners.add(listener);
      return () => onlineListeners.delete(listener);
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      if (typeof window !== "undefined")
        window.removeEventListener("online", whenOnline);
      if (unwritten) void write();
      void writing.finally(() => {
        connection?.close();
        connection = null;
      });
    },
  };
}

/** The phone's copies, in the web view's IndexedDB. */
export function indexedDbCache(name: string, store = "projects"): DocCache {
  const STORE = store;
  let opened: Promise<IDBDatabase> | null = null;
  const db = () =>
    (opened ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
    }));
  const run = <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> =>
    db().then(
      (database) =>
        new Promise<T>((resolve, reject) => {
          const request = work(database.transaction(STORE, mode).objectStore(STORE));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
        }),
    );
  return {
    get: async (id) => {
      const value = await run<unknown>("readonly", (store) => store.get(id));
      return value instanceof Uint8Array ? value : null;
    },
    set: async (id, state) => {
      await run("readwrite", (store) => store.put(state, id));
    },
  };
}
