import { createContext, useContext, useEffect, useState } from "react";
import { LoaderCircle, NotebookPen } from "lucide-react";
import type { NotesPage } from "@scholarkit/contracts";
import { BUTTON, messageOf } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { lectureOf, topicsOfLecture } from "@/lib/audit";
import { useDocumentSource, type DocumentSource } from "@/lib/documents";
import { wordsLabel } from "@/lib/labels";
import type { Course, Day, NotesPageRef, Topic, TrackerItem } from "@/lib/year";
import { AppMark } from "./YourWork";

/** Keeps what Take notes made: the course's notes project and the lecture's page in it. */
export const LinkNotes = createContext<
  (course: string, item: string, project: string, page: NotesPageRef) => void
>(() => {});

/** What a page of notes is about: a lecture, or a meeting of a thesis. */
export interface NotesFor {
  title: string;
  day: Day;
  page: NotesPageRef | null;
  /** The headings a new page starts with. */
  headings: string[];
  /** Keeps the notes project and the page. */
  link: (project: string, page: NotesPageRef) => void;
}

/** Take notes on a lecture. */
function useLectureNotes(course: Course, item: TrackerItem) {
  const link = useContext(LinkNotes);
  return useTakeNotes(course, {
    title: item.title,
    day: item.on,
    page: item.page ?? null,
    headings: topicsOfLecture(course, item).map((topic) => topic.title),
    link: (project, page) => link(course.path, item.id, project, page),
  });
}

/**
 * Take notes: opens the page in the course's notes in Cursive, making the page (and the
 * notes, the first time) when there is none, or when it is gone.
 */
export function useTakeNotes(
  course: Course,
  { title, day, page, headings, link }: NotesFor,
) {
  const source = useDocumentSource();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const go = async (source: DocumentSource) => {
    setBusy(true);
    setProblem(null);
    const opener = source.hold();
    try {
      // A linked page opens where it is now: it may have moved.
      if (course.notes && page) {
        const [found] = await source.readNotes(course.notes, [page]);
        if (found?.state === "found") {
          if (found.path !== page.path)
            link(course.notes, { id: page.id, path: found.path });
          opener.page(course.notes, found.path);
          return;
        }
      }
      const made = await source.takeNotes({
        project: course.notes ?? undefined,
        course: course.title,
        lecture: { title, day, topics: headings },
      });
      link(made.project.id, made.page);
      opener.page(made.project.id, made.page.path);
    } catch (error) {
      opener.cancel();
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return {
    source,
    busy,
    problem,
    linked: !!(course.notes && page),
    take: () => source && void go(source),
  };
}

/** A lecture row's Take notes: a small chip, which says Notes once there are some. */
export function NotesButton({ course, item }: { course: Course; item: TrackerItem }) {
  const notes = useLectureNotes(course, item);
  if (!notes.source || item.kind !== "lecture") return null;
  const label = notes.linked ? t("Notes") : t("Take notes");
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        notes.take();
      }}
      disabled={notes.busy}
      aria-label={notes.linked ? t("Open notes") : label}
      title={notes.problem ?? (notes.linked ? t("Open notes in Cursive") : label)}
      className={cn(
        "inline-flex h-5 flex-none items-center gap-1 rounded-[5px] px-1.5 text-2xs font-semibold whitespace-nowrap hover:underline",
        notes.problem
          ? "bg-destructive/10 text-destructive"
          : notes.linked
            ? "bg-[var(--cursive-soft)] text-[var(--cursive)]"
            : "border text-muted-foreground hover:text-foreground",
      )}
    >
      {notes.busy ? (
        <LoaderCircle className="size-3 animate-spin" aria-hidden />
      ) : (
        <NotebookPen className="size-3" aria-hidden />
      )}
      {label}
    </button>
  );
}

/** The text a topic's notes show: its section of the lecture's page, else the page's start. */
export function topicExcerpt(page: NotesPage & { state: "found" }, topic: Topic) {
  const wanted = topic.title.trim().toLowerCase();
  const section = page.sections.find(
    (one) => one.heading.trim().toLowerCase() === wanted,
  );
  return section ? section.excerpt : page.excerpt;
}

/**
 * Your notes, on a topic: what you wrote under the topic in its lecture's page, and the
 * page to open, or Take notes when the lecture has none yet.
 */
export function TopicNotes({ course, topic }: { course: Course; topic: Topic }) {
  const lecture = lectureOf(course, topic)?.item ?? null;
  if (!lecture) return null;
  return <LectureNotesCard course={course} lecture={lecture} topic={topic} />;
}

function LectureNotesCard({
  course,
  lecture,
  topic,
}: {
  course: Course;
  lecture: TrackerItem;
  topic: Topic;
}) {
  const notes = useLectureNotes(course, lecture);
  const [page, setPage] = useState<NotesPage | null>(null);
  const source = notes.source;
  const project = course.notes;
  const pageId = lecture.page?.id;
  const pagePath = lecture.page?.path ?? "";

  useEffect(() => {
    if (!source || !project || !pageId) return;
    let current = true;
    source.readNotes(project, [{ id: pageId, path: pagePath }]).then(
      ([found]) => current && setPage(found ?? null),
      () => {
        // Offline: the card shows the lecture without its notes.
      },
    );
    return () => {
      current = false;
    };
  }, [source, project, pageId, pagePath]);

  if (!source) return null;
  const found = page?.state === "found" && notes.linked ? page : null;
  const excerpt = found ? topicExcerpt(found, topic) : "";

  return (
    <section className="border-b px-5 pt-4 pb-4">
      <h3 className="text-[13px] font-semibold">{t("Your notes")}</h3>
      {found ? (
        <div className="mt-2 rounded-lg border px-3 py-2.5">
          <div className="flex items-center gap-3">
            <AppMark app="cursive" className="size-7 flex-none" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{found.title}</p>
              <p className="text-xs text-muted-foreground">
                {["Cursive", wordsLabel(found.words, null)].join(" · ")}
              </p>
            </div>
            <button
              type="button"
              className={cn(BUTTON, "flex-none")}
              disabled={notes.busy}
              onClick={notes.take}
            >
              {t("Open notes")}
            </button>
          </div>
          <p
            className={cn(
              "mt-2.5 line-clamp-4 text-[13px]",
              excerpt ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {excerpt || t("Nothing under this topic yet.")}
          </p>
        </div>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            {notes.linked && page?.state !== "missing"
              ? t("Loading…")
              : t("A page for {lecture} in Cursive, with its topics as headings.", {
                  lecture: lecture.title,
                })}
          </p>
          {!(notes.linked && page?.state !== "missing") && (
            <button
              type="button"
              className={cn(BUTTON, "mt-2.5 inline-flex items-center gap-1.5")}
              disabled={notes.busy}
              onClick={notes.take}
            >
              <NotebookPen className="size-3.5" aria-hidden />
              {notes.busy ? t("Opening Cursive…") : t("Take notes")}
            </button>
          )}
        </>
      )}
      {notes.problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {notes.problem}
        </p>
      )}
    </section>
  );
}
