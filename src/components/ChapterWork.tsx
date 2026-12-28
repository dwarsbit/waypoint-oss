import { useEffect, useState } from "react";
import type { ProjectProgress } from "@scholarkit/contracts";
import { BUTTON, Dialog, messageOf } from "@scholarkit/editor/components/Dialog";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import { useDocumentSource, type DocumentSource, type Opener } from "@/lib/documents";
import { shortDay } from "@/lib/labels";
import {
  handInOf,
  wordsOf,
  type Chapter,
  type ChapterDocument,
  type ThesisCourse,
} from "@/lib/thesis";
import type { DocumentRef } from "@/lib/year";
import type { ChangeThesis } from "./ThesisPanel";
import { AppMark, LinkDocumentDialog, StartWriting, type App } from "./YourWork";

const wordCount = (words: number) =>
  tn(words, "{count} word", "{count} words", { count: formatNumber(words) });

/** The document most chapters are in: where the next one goes too. */
function thesisDocument(course: ThesisCourse): ChapterDocument | null {
  const all = course.thesis.chapters.flatMap(({ document }) =>
    document?.file ? [document] : [],
  );
  const count = (project: string) =>
    all.filter((one) => one.project === project).length;
  return [...all].sort((a, b) => count(b.project) - count(a.project))[0] ?? null;
}

/**
 * Start writing on a chapter: makes the thesis's document, with a page or file for every
 * chapter that has none, or adds them to the one the other chapters are in.
 */
export function StartChapters({
  course,
  chapter,
  source,
  binder,
  onChange,
  onLink,
}: {
  course: ThesisCourse;
  chapter: Chapter;
  source: DocumentSource;
  binder?: string;
  onChange: ChangeThesis;
  onLink: () => void;
}) {
  const into = thesisDocument(course);
  const start = async (app: App, opener: Opener) => {
    // One that is finished without a document needs none.
    const waiting = course.thesis.chapters.filter(
      (one) => !one.document && (one === chapter || (!one.done && one.written === 0)),
    );
    const handIn = handInOf(course);
    const made = await source.start({
      app,
      title: course.title,
      brief: {
        course: course.title,
        due: handIn ? shortDay(handIn.due) : "",
        length: wordCount(wordsOf(course.thesis).words),
        weight: "",
        handIn: handIn?.handIn ?? "",
        notes: "",
      },
      binder,
      chapters: waiting.map(({ title, words }) => ({
        title,
        length: words > 0 ? wordCount(words) : "",
      })),
      project: into?.project,
    });
    const project = made.project.id;
    const documents = new Map<string, ChapterDocument>(
      made.chapters
        ? made.chapters.map(({ id, path }, n) => [
            waiting[n].id,
            { app, project, file: id, path },
          ])
        : [[chapter.id, { app, project, file: "", path: "" }]],
    );
    onChange((now) => ({
      ...now,
      thesis: {
        ...now.thesis,
        chapters: now.thesis.chapters.map((one) => ({
          ...one,
          document: one.document ?? documents.get(one.id) ?? null,
        })),
      },
    }));
    const mine = documents.get(chapter.id);
    if (app === "cursive" && mine?.path) opener.page(project, mine.path);
    else opener.document({ app, project });
  };
  return (
    <StartWriting
      title={chapter.title}
      source={source}
      apps={into ? [into.app] : undefined}
      about={(app) =>
        into
          ? t("Goes in the document your other chapters are in.")
          : app === "cursive"
            ? t("One project, with a page for each chapter.")
            : t("One LaTeX document, with a file for each chapter.")
      }
      onStart={start}
      onLink={onLink}
      plain
      className="mt-3.5"
    />
  );
}

/** Pick the page or file a chapter is written in: first the document, then what is in it. */
export function LinkChapterDialog({
  course,
  onPick,
  onClose,
}: {
  course: ThesisCourse;
  onPick: (document: ChapterDocument) => void;
  onClose: () => void;
}) {
  const source = useDocumentSource();
  const [document, setDocument] = useState<DocumentRef | null>(() => {
    const into = thesisDocument(course);
    return into && { app: into.app, project: into.project };
  });
  const [found, setFound] = useState<ProjectProgress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!source || !document) return;
    let current = true;
    source.progress([document.project], true).then(
      ([one]) => current && setFound(one ?? null),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [source, document]);

  if (!source) return null;
  if (!document)
    return (
      <LinkDocumentDialog source={source} onPick={setDocument} onClose={onClose} />
    );

  const files =
    found?.state === "found"
      ? [...(found.files ?? [])].sort((a, b) => a.path.localeCompare(b.path))
      : [];
  const row = (file: string, path: string, name: string, words: number) => (
    <li key={file} className="border-b last:border-b-0">
      <button
        type="button"
        onClick={() => onPick({ ...document, file, path })}
        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
      >
        <AppMark app={document.app} className="size-6 flex-none" />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="flex-none text-xs text-muted-foreground">
          {wordCount(words)}
        </span>
      </button>
    </li>
  );
  return (
    <Dialog title={t("Choose where the chapter is")} onClose={onClose}>
      <div className="mt-3 w-[440px] max-w-full text-[13px]">
        <ul className="max-h-[50vh] overflow-y-auto rounded-lg border">
          {(problem || found?.state !== "found") && (
            <li
              className={
                problem
                  ? "px-3 py-4 text-center text-destructive"
                  : "px-3 py-4 text-center text-muted-foreground"
              }
              role={problem ? "alert" : undefined}
            >
              {problem ??
                (found ? t("This document is gone from your account.") : t("Loading…"))}
            </li>
          )}
          {found?.state === "found" && (
            <>
              {files.map(({ id, path, words }) => row(id, path, path, words))}
              {row("", "", t("The whole document"), found.words)}
            </>
          )}
        </ul>
        <div className="mt-4 flex justify-between gap-2">
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setFound(null);
              setProblem(null);
              setDocument(null);
            }}
          >
            {t("Another document")}
          </button>
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
