import { invoke } from "@tauri-apps/api/core";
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
 * Where a degree is kept: the Scholarkit account, in the browser and in the
 * desktop app, or this browser's own storage for the demo. A degree is a few
 * Markdown files (see docs/format.md), by path.
 */
export interface DegreeStore {
  place: "account" | "disk" | "browser";
  load(): Promise<Record<string, string>>;
  /** Tells of files changed outside this window, with every file as it is now. */
  subscribe(listener: (pages: Record<string, string>) => void): () => void;
  writePage(path: string, source: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** Whether everything written has reached where the degree is kept. */
  saved(): boolean;
  onSaved(listener: () => void): () => void;
  close(): void;
  /** How the degree's sync with the account stands, for a folder that syncs. */
  syncLine?(): SyncLine;
  onSyncLine?(listener: () => void): () => void;
}

/** "Saved and synced" and the like, in place of "Saved on this computer". */
export interface SyncLine {
  text: string;
  warn?: boolean;
  /** All saved and synced: the line fades after a moment. */
  done?: boolean;
}

/**
 * A degree in the Scholarkit account: the project's document, kept in step
 * with the server while the window is open. Changes made in another window
 * arrive as they are made.
 */
export function serverStore(id: string, connect: Connect): DegreeStore {
  const doc = new Y.Doc();
  const LOCAL = "waypoint";
  const listeners = new Set<(pages: Record<string, string>) => void>();
  const savedListeners = new Set<() => void>();
  let connection: Connection | null = null;
  let closed = false;

  doc.on("update", (_update: Uint8Array, origin: unknown) => {
    if (origin === LOCAL || listeners.size === 0) return;
    const pages = readPages(doc);
    listeners.forEach((listener) => listener(pages));
  });

  const change = (work: () => void) => {
    doc.transact(work, LOCAL);
    return Promise.resolve();
  };

  return {
    place: "account",
    load: async () => {
      const opened = await connect(id, doc);
      if (closed) {
        opened.close();
        throw new Error(t("The study plan was closed."));
      }
      connection = opened;
      opened.onUnsynced(() => savedListeners.forEach((listener) => listener()));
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
    saved: () => (connection?.unsynced() ?? 0) === 0,
    onSaved: (listener) => {
      savedListeners.add(listener);
      return () => savedListeners.delete(listener);
    },
    close: () => {
      closed = true;
      connection?.close();
      doc.destroy();
    },
  };
}

/**
 * A degree in a folder on this computer, in the desktop app: every Markdown
 * file read when it opens, and each change written to its file.
 */
export function desktopStore(dir: string): DegreeStore {
  const savedListeners = new Set<() => void>();
  let pending = 0;
  // One write at a time, in order, so a file never ends up with an older version.
  let queue: Promise<unknown> = Promise.resolve();
  const run = (work: () => Promise<unknown>): Promise<void> => {
    pending++;
    const done = queue.then(work);
    queue = done.catch(() => {});
    return done.then(
      () => {
        pending--;
        savedListeners.forEach((listener) => listener());
      },
      (error: unknown) => {
        pending--;
        savedListeners.forEach((listener) => listener());
        throw new Error(typeof error === "string" ? error : String(error));
      },
    );
  };
  return {
    place: "disk",
    load: async () => {
      try {
        return await invoke<Record<string, string>>("degree_load", { dir });
      } catch (error) {
        throw new Error(typeof error === "string" ? error : String(error), {
          cause: error,
        });
      }
    },
    subscribe: () => () => {},
    writePage: (path, source) =>
      run(() => invoke("degree_write_page", { dir, path, source })),
    remove: (path) => run(() => invoke("degree_remove", { dir, path })),
    saved: () => pending === 0,
    onSaved: (listener) => {
      savedListeners.add(listener);
      return () => savedListeners.delete(listener);
    },
    close: () => {},
  };
}

/** Waits until everything written to a store has reached it, for at most `ms`. */
export function whenSaved(store: DegreeStore, ms = 15_000): Promise<void> {
  if (store.saved()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error(t("The study plan couldn't be saved. Try again.")));
    }, ms);
    const stop = store.onSaved(() => {
      if (!store.saved()) return;
      clearTimeout(timer);
      stop();
      resolve();
    });
  });
}

/**
 * A degree kept in this browser's storage: the demo that `pnpm dev` opens.
 * It starts as a copy of `seed`, and other tabs see its changes.
 */
export function browserStore(
  seed: Record<string, string>,
  key = "waypoint.demo.v5",
): DegreeStore {
  const listeners = new Set<(pages: Record<string, string>) => void>();
  let pages: Record<string, string> | null = null;

  const read = (): Record<string, string> => {
    if (pages) return pages;
    try {
      const raw = localStorage.getItem(key);
      const value: unknown = raw ? JSON.parse(raw) : null;
      if (value && typeof value === "object") {
        pages = value as Record<string, string>;
        return pages;
      }
    } catch {
      // Storage is off or holds something else: start from the seed.
    }
    pages = { ...seed };
    return pages;
  };
  const write = (next: Record<string, string>) => {
    pages = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      throw new Error(t("This browser's storage is full or turned off."));
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key || event.newValue === null) return;
    try {
      pages = JSON.parse(event.newValue) as Record<string, string>;
      listeners.forEach((listener) => listener(pages!));
    } catch {
      // Not ours to read.
    }
  };

  return {
    place: "browser",
    load: async () => ({ ...read() }),
    subscribe: (listener) => {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener("storage", onStorage);
      };
    },
    writePage: async (path, source) => write({ ...read(), [path]: source }),
    remove: async (path) => {
      const next = { ...read() };
      delete next[path];
      write(next);
    },
    saved: () => true,
    onSaved: () => () => {},
    close: () => {},
  };
}
