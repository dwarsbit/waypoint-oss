import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  NotesPage,
  WaypointDocumentRequest,
  WaypointDocumentResponse,
  WaypointNotesRequest,
  WaypointNotesResponse,
  ProjectProgress,
} from "@scholarkit/contracts";
import type { ChapterDocument } from "@scholarkit/degree/thesis";
import type { Course, Deadline, DocumentRef, NotesPageRef } from "./year";
import { pageAddress } from "@scholarkit/account-menu/addresses";

/**
 * Start writing: a deadline's work as a document in Cursive or Polemic, in the account. A
 * deadline keeps its document (`Document` in docs/format.md), and Waypoint asks the server
 * how far it is (POST /api/projects/progress), as it asks Binder how far a reading is. The
 * browser and the desktop app hand over their server once someone is signed in; without
 * it, Waypoint doesn't offer Start writing.
 */
export interface DocumentSource {
  /** Makes the deadline's document in the account. */
  start(request: WaypointDocumentRequest): Promise<WaypointDocumentResponse>;
  /** The account's documents in Cursive and Polemic, to link one. */
  list(): Promise<AccountDocument[]>;
  /** How far projects are; with `files`, also the words of each file. */
  progress(projects: string[], files?: boolean): Promise<ProjectProgress[]>;
  /** Opens a document in its app, in the browser. */
  open(ref: DocumentRef): void;
  /** Take notes: adds a lecture's page to the course's notes in Cursive. */
  takeNotes(request: WaypointNotesRequest): Promise<WaypointNotesResponse>;
  /** Notes pages as they are now. */
  readNotes(project: string, pages: NotesPageRef[]): Promise<NotesPage[]>;
  /** Opens one page of a Cursive project, in the browser. */
  openPage(project: string, path: string): void;
  /**
   * Holds a tab for what a click opens once the server answers: a browser opens a tab only
   * while it counts the click, and Safari stops counting at the first wait.
   */
  hold(): Opener;
}

/** A held tab: it opens a document or a page, or closes when there is nothing to open. */
export interface Opener {
  document(ref: DocumentRef): void;
  page(project: string, path: string): void;
  cancel(): void;
}

/** A document of the account, to link. */
export interface AccountDocument {
  app: DocumentRef["app"];
  id: string;
  name: string;
  /** Whose it is, when someone shared it. */
  owner: string | null;
  updatedAt: string;
}

let source: DocumentSource | null = null;
const listeners = new Set<() => void>();

export function setDocumentSource(next: DocumentSource | null) {
  source = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Where documents are made and read, while someone is signed in. */
export const useDocumentSource = () =>
  useSyncExternalStore(
    subscribe,
    () => source,
    () => source,
  );

/** A document's page, by its place in Scholarkit (pageAddress puts it on its app's host). */
export const documentAddress = (ref: DocumentRef) =>
  `/${ref.app}/projects/${encodeURIComponent(ref.project)}`;

/** The server's projects, made into the documents Waypoint can link. */
interface ServerLike {
  startDocument(request: WaypointDocumentRequest): Promise<WaypointDocumentResponse>;
  writingProjects(): Promise<AccountDocument[]>;
  projectsProgress(projects: string[], files?: boolean): Promise<ProjectProgress[]>;
  takeNotes(request: WaypointNotesRequest): Promise<WaypointNotesResponse>;
  readNotes(project: string, pages: NotesPageRef[]): Promise<NotesPage[]>;
}

/**
 * Documents through the app's server; `openPage` opens one of its pages in the browser, and
 * `holdPage` holds a tab for one, as a browser needs (the desktop app opens them itself).
 */
export const serverDocumentSource = (
  server: ServerLike,
  openPage: (path: string) => void,
  holdPage: () => (path: string | null) => void = () => (path) =>
    path && openPage(path),
): DocumentSource => ({
  start: (request) => server.startDocument(request),
  list: () => server.writingProjects(),
  progress: (projects, files) => server.projectsProgress(projects, files),
  open: (ref) => openPage(documentAddress(ref)),
  takeNotes: (request) => server.takeNotes(request),
  readNotes: (project, pages) => server.readNotes(project, pages),
  openPage: (project, path) => openPage(notesAddress(project, path)),
  hold: () => {
    const go = holdPage();
    return {
      document: (ref) => go(documentAddress(ref)),
      page: (project, path) => go(notesAddress(project, path)),
      cancel: () => go(null),
    };
  },
});

/** Opens a page of Scholarkit (/cursive/projects/<id> is on cursive.<domain>) in a new tab. */
export const openTab = (path: string) =>
  void window.open(pageAddress(path), "_blank", "noopener");

/** Holds a new tab, empty until the server answers, and closes it when nothing opens. */
export const holdTab = () => {
  const tab = window.open("", "_blank");
  return (path: string | null) => {
    if (!tab || tab.closed) {
      if (path) openTab(path);
      return;
    }
    if (!path) return tab.close();
    tab.opener = null;
    tab.location.href = pageAddress(path);
  };
};

/** One page of a Cursive project: Cursive opens the page `page` names. */
export const notesAddress = (project: string, path: string) =>
  `${documentAddress({ app: "cursive", project })}?${new URLSearchParams({ page: path })}`;

/**
 * The most words a deadline's length asks for: "2,500 to 3,000 words" is 3,000, "max 1500
 * words" 1,500. Null when it names no words, as "10 slides".
 */
export function wordTarget(length: string): number | null {
  if (!/\bwords?\b/i.test(length)) return null;
  const numbers = [...length.matchAll(/\d{1,3}(?:[,.\s]\d{3})+|\d+/g)]
    .map((found) => Number(found[0].replace(/[,.\s]/g, "")))
    .filter((n) => n >= 50 && n <= 200_000);
  return numbers.length ? Math.max(...numbers) : null;
}

/** Every document the degree's deadlines and chapters link to, each once. */
export function linkedDocuments(courses: Course[]): string[] {
  const found = new Set<string>();
  for (const course of courses) {
    for (const { document } of [
      ...course.deadlines,
      ...(course.thesis?.chapters ?? []),
    ])
      if (document) found.add(document.project);
  }
  return [...found].sort();
}

/** A chapter's page or file as it is now: its words, and its path, which may have changed. */
export function writtenIn(
  document: ChapterDocument,
  state: ProjectProgress | null | undefined,
): { words: number; path: string } | null {
  if (state?.state !== "found") return null;
  if (!document.file) return { words: state.words, path: "" };
  // A server from before chapters doesn't say what each file has.
  const file = state.files?.find((one) => one.id === document.file);
  return file ? { words: file.words, path: file.path } : null;
}

/** The words the linked chapters have now, by course and chapter, where the file says otherwise. */
export const newWords = (courses: Course[], states: Map<string, ProjectProgress>) =>
  courses.flatMap((course) => {
    const words = new Map<string, number>();
    for (const { id, document, written } of course.thesis?.chapters ?? []) {
      const now = document && writtenIn(document, states.get(document.project));
      if (now && now.words !== written) words.set(id, now.words);
    }
    return words.size > 0 ? [{ path: course.path, words }] : [];
  });

/** How often progress is asked for again while the window is open. */
const RECHECK_MS = 5 * 60_000;

/**
 * How far the linked documents are, by project id: asked when the links change, when the
 * window comes back and every few minutes. Empty while nobody is signed in.
 */
export function useDocumentStates(courses: Course[]): Map<string, ProjectProgress> {
  const source = useDocumentSource();
  const wanted = linkedDocuments(courses).join(" ");
  const files = courses.some((course) =>
    course.thesis?.chapters.some((one) => one.document?.file),
  );
  const [states, setStates] = useState<{
    for: string;
    map: Map<string, ProjectProgress>;
  }>({ for: "", map: new Map() });

  useEffect(() => {
    if (!source || !wanted) return;
    let current = true;
    const asked = wanted.split(" ");
    const check = () =>
      // 50 at a time, as the server takes them.
      Promise.all(
        Array.from({ length: Math.ceil(asked.length / 50) }, (_, n) =>
          source.progress(asked.slice(n * 50, n * 50 + 50), files),
        ),
      ).then(
        (found) => {
          if (!current) return;
          setStates({
            for: wanted,
            map: new Map(found.flat().map((one) => [one.id, one])),
          });
        },
        () => {
          // Offline or signed out: the documents show no progress until the next check.
        },
      );
    void check();
    const timer = setInterval(check, RECHECK_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [source, wanted, files]);

  return source && states.for === wanted ? states.map : EMPTY;
}

const EMPTY = new Map<string, ProjectProgress>();

/** The progress, for the rows that show it. */
export const DocumentStates = createContext<Map<string, ProjectProgress>>(EMPTY);

/** How far a project is: null without one, or before the server answered. */
export function useProjectState(project?: string): ProjectProgress | null {
  const states = useContext(DocumentStates);
  return project ? (states.get(project) ?? null) : null;
}

/** How far a deadline's document is. */
export const useDocumentState = (deadline: Deadline) =>
  useProjectState(deadline.document?.project);
