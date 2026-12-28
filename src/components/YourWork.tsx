import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  Link2,
  PenLine,
  Search,
  Unlink,
} from "lucide-react";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import {
  useDocumentSource,
  useDocumentState,
  wordTarget,
  type AccountDocument,
  type DocumentSource,
  type Opener,
} from "@/lib/documents";
import { editedLabel, longDay, wordsLabel } from "@/lib/labels";
import type { Course, Day, Deadline, DocumentRef } from "@/lib/year";
import { Bar } from "./ItemParts";

export type App = DocumentRef["app"];

export const APP_NAMES: Record<App, string> = {
  cursive: "Cursive",
  polemic: "Polemic",
};

/** Cursive's and Polemic's app icons, small. */
export function AppMark({ app, className }: { app: App; className?: string }) {
  return app === "cursive" ? (
    <svg viewBox="100 100 824 824" aria-hidden className={className}>
      <rect x="100" y="100" width="824" height="824" rx="185.4" fill="#9A4A1C" />
      <rect
        x="256.56"
        y="256.56"
        width="510.88"
        height="510.88"
        rx="85.828"
        fill="#FAFAFA"
      />
      <path
        d="M512 362 L512 662 M382 437 L642 587 M382 587 L642 437"
        stroke="#9A4A1C"
        strokeWidth="57.68"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <rect width="100" height="100" rx="22.5" fill="#623E64" />
      <rect x="19" y="19" width="62" height="62" rx="10.416" fill="#FAFAFA" />
      <path
        d="M40.1 33.5 L59.9 66.5"
        stroke="#623E64"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/** The binder most of the course's linked readings are in: the course's binder, if any. */
export function courseBinder(course: Course): string | undefined {
  const counts = new Map<string, number>();
  for (const item of course.items)
    if (item.binder)
      counts.set(item.binder.binder, (counts.get(item.binder.binder) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Your work, on a hand-in or presentation: Start writing makes its document in Cursive or
 * Polemic, with the brief, or links one you have. Once linked, it shows the document's words
 * against the length and when it was last edited, and opens it.
 */
export function YourWork({
  course,
  deadline,
  today,
  onLink,
}: {
  course: Course;
  deadline: Deadline;
  today: Day;
  /** Links the deadline to a document, or unlinks it with null. */
  onLink: (ref: DocumentRef | null) => void;
}) {
  const source = useDocumentSource();
  const state = useDocumentState(deadline);
  const [linking, setLinking] = useState(false);

  if (!source || deadline.kind === "exam") return null;
  const target = wordTarget(deadline.length);
  const binder = courseBinder(course);

  const start = async (app: App, opener: Opener) => {
    const made = await source.start({
      app,
      title: deadline.title,
      brief: {
        course: course.title,
        due: longDay(deadline.due, deadline.time),
        length: deadline.length,
        weight: deadline.weight,
        handIn: deadline.handIn,
        notes: deadline.notes,
      },
      binder,
    });
    const ref = { app, project: made.project.id };
    onLink(ref);
    opener.document(ref);
  };

  const linked = deadline.document;
  return (
    <section className="border-t px-5 pt-4 pb-5">
      <h3 className="text-[13px] font-semibold">{t("Your work")}</h3>
      {linked ? (
        <div className="mt-2 flex items-center gap-3 rounded-lg border px-3 py-2.5">
          <AppMark app={linked.app} className="size-7 flex-none" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">
              {state?.state === "found" ? state.name : deadline.title}
            </p>
            <p className="text-xs text-muted-foreground">
              {state?.state === "found"
                ? [
                    APP_NAMES[linked.app],
                    wordsLabel(state.words, target),
                    editedLabel(state.edited, today),
                  ].join(" · ")
                : state?.state === "missing"
                  ? t("Gone from your account, or no longer shared with you")
                  : APP_NAMES[linked.app]}
            </p>
            {state?.state === "found" && target !== null && (
              <Bar done={state.words} total={target} className="mt-1.5 w-full" />
            )}
          </div>
          {state?.state !== "missing" && (
            <IconButton
              label={t("Open in {app}", { app: APP_NAMES[linked.app] })}
              onClick={() => source.open(linked)}
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </IconButton>
          )}
          <IconButton label={t("Unlink document")} onClick={() => onLink(null)}>
            <Unlink className="size-3.5" aria-hidden />
          </IconButton>
        </div>
      ) : (
        <StartWriting
          title={deadline.title}
          source={source}
          about={(app) => aboutStart(app, Boolean(binder))}
          onStart={start}
          onLink={() => setLinking(true)}
          className="mt-2"
        />
      )}
      {linking && (
        <LinkDocumentDialog
          source={source}
          onPick={(ref) => {
            onLink(ref);
            setLinking(false);
          }}
          onClose={() => setLinking(false)}
        />
      )}
    </section>
  );
}

/** What Start writing makes in each app. */
const aboutStart = (app: App, binder: boolean) =>
  app === "cursive"
    ? t("A page with the brief. Cite from your binders with @ as you write.")
    : binder
      ? t(
          "A LaTeX article with the brief, and the course's binder as its bibliography.",
        )
      : t("A LaTeX article with the brief.");

/** Start writing: a button with the apps to write in, and linking a document you have. */
export function StartWriting({
  title,
  source,
  apps = ["cursive", "polemic"],
  about,
  onStart,
  onLink,
  plain = false,
  className,
}: {
  /** What will be written. */
  title: string;
  source: DocumentSource;
  apps?: App[];
  /** What it makes in an app. */
  about: (app: App) => string;
  /** Makes the document and opens it in the held tab. */
  onStart: (app: App, opener: Opener) => Promise<void>;
  onLink: () => void;
  /** A quieter button, where something else is the main thing to do. */
  plain?: boolean;
  className?: string;
}) {
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState<App | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const outside = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) setMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const start = async (app: App) => {
    setMenu(false);
    setBusy(app);
    setProblem(null);
    const opener = source.hold();
    try {
      await onStart(app, opener);
    } catch (error) {
      opener.cancel();
      setProblem(messageOf(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        className={cn(
          plain ? BUTTON : PRIMARY_BUTTON,
          "inline-flex w-full items-center justify-center gap-1.5",
        )}
        aria-haspopup="menu"
        aria-expanded={menu}
        disabled={busy !== null}
        onClick={() => setMenu((open) => !open)}
      >
        <PenLine className="size-3.5" aria-hidden />
        {busy ? t("Starting in {app}…", { app: APP_NAMES[busy] }) : t("Start writing")}
        <ChevronDown className="size-3.5" aria-hidden />
      </button>
      {menu && (
        <div
          role="menu"
          className="popover absolute inset-x-0 top-full z-20 mt-1 p-1"
          aria-label={t("Start writing")}
        >
          <p className="px-2.5 pt-1.5 pb-1 text-xs text-muted-foreground">
            {t("Start writing {deadline} in", { deadline: title })}
          </p>
          {apps.map((app) => (
            <button
              key={app}
              type="button"
              role="menuitem"
              onClick={() => void start(app)}
              className="flex w-full items-start gap-3 rounded-md px-2.5 py-2 text-left hover:bg-muted focus-visible:bg-muted"
            >
              <AppMark app={app} className="mt-0.5 size-6 flex-none" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{APP_NAMES[app]}</span>
                <span className="block text-xs text-muted-foreground">
                  {about(app)}
                </span>
              </span>
            </button>
          ))}
          <div role="separator" className="my-1 border-t" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              onLink();
            }}
            className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-muted focus-visible:bg-muted"
          >
            <span className="grid size-6 flex-none place-items-center rounded-md bg-muted">
              <Link2 className="size-3.5 text-muted-foreground" aria-hidden />
            </span>
            {t("Link a document you already have")}
          </button>
        </div>
      )}
      {problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Pick one of the account's documents in Cursive or Polemic. */
export function LinkDocumentDialog({
  source,
  onPick,
  onClose,
}: {
  source: DocumentSource;
  onPick: (ref: DocumentRef) => void;
  onClose: () => void;
}) {
  const [found, setFound] = useState<AccountDocument[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let current = true;
    source.list().then(
      (list) => current && setFound(list),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [source]);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return (found ?? []).filter(
      (one) => !words || one.name.toLowerCase().includes(words),
    );
  }, [found, query]);

  return (
    <Dialog title={t("Link a document")} onClose={onClose}>
      <div className="mt-3 w-[440px] max-w-full">
        <label className="flex h-8 items-center gap-2 rounded-md border bg-background px-2.5">
          <Search className="size-3.5 flex-none text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search your documents")}
            aria-label={t("Search your documents")}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          />
        </label>
        <ul className="mt-2 max-h-[50vh] overflow-y-auto rounded-lg border">
          {found === null && !problem && (
            <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              {t("Loading…")}
            </li>
          )}
          {problem && (
            <li
              className="px-3 py-4 text-center text-[13px] text-destructive"
              role="alert"
            >
              {problem}
            </li>
          )}
          {found !== null && shown.length === 0 && (
            <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              {found.length === 0
                ? t("You have no documents in Cursive or Polemic yet.")
                : t("No documents match.")}
            </li>
          )}
          {shown.map((one) => (
            <li key={one.id} className="border-b last:border-b-0">
              <button
                type="button"
                onClick={() => onPick({ app: one.app, project: one.id })}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
              >
                <AppMark app={one.app} className="size-6 flex-none" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{one.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {one.owner
                      ? t("{app}, shared by {name}", {
                          app: APP_NAMES[one.app],
                          name: one.owner,
                        })
                      : APP_NAMES[one.app]}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}
