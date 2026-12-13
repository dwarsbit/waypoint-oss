import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Info,
  Lock,
  Presentation,
} from "lucide-react";
import { encode } from "uqr";
import type {
  PrimerDeck,
  WaypointTemplate,
  WaypointTemplateChange,
  WaypointTemplatesResponse,
} from "@scholarkit/contracts";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { openExternal } from "@scholarkit/editor/lib/platform";
import { t, tn } from "@scholarkit/i18n";
import { SettingsRow } from "@scholarkit/settings";
import { courseColor, shortDay } from "@/lib/labels";
import { PrimerMark } from "./PrimerMark";
import type { TemplateControl } from "@/lib/server";
import {
  changesSince,
  courseCounts,
  handleOf,
  slugFits,
  slugFrom,
  templateFiles,
} from "@/lib/templates";
import { coursesOf, yearsOf, type Course } from "@/lib/year";
import { Field, INPUT, TEXTAREA } from "./Forms";

const SMALL = "h-7 px-2.5 text-xs";
const HEADING = "text-xs font-medium text-muted-foreground";

/** What a published template says about the address it is at. */
const addressLine = (url: string) => url.replace(/^https?:\/\//, "");

/** A QR code of the template's address, to put on a slide or a printed course guide. */
function qrOf(text: string): { path: string; size: number } {
  const { data, size } = encode(text, { border: 1, ecc: "M" });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { path, size };
}

function QrCode({ url, className }: { url: string; className?: string }) {
  const { path, size } = useMemo(() => qrOf(url), [url]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={t("QR code of the template's address")}
      className={cn("rounded-lg border bg-white p-1.5", className)}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="#090b0c" />
    </svg>
  );
}

/** Saves the QR code as an SVG file. */
function downloadQr(url: string, name: string) {
  const { path, size } = qrOf(url);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 16}" height="${size * 16}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#090b0c"/></svg>`;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  link.download = `${name}-qr.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1_000);
}

/** Copy link, with a moment of Copied after. */
function CopyLink({ url, className }: { url: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={cn(BUTTON, "inline-flex items-center gap-1.5", className)}
      onClick={() => {
        void navigator.clipboard.writeText(url).then(() => setCopied(true));
      }}
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied ? t("Copied") : t("Copy link")}
    </button>
  );
}

/** The address, its QR code and the buttons to share them. */
function Share({ template }: { template: WaypointTemplate }) {
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium break-all">{addressLine(template.url)}</p>
      <div className="flex items-start gap-3">
        <QrCode url={template.url} className="size-[88px] flex-none" />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <CopyLink url={template.url} className={SMALL} />
          <button
            type="button"
            className={cn(BUTTON, SMALL, "inline-flex items-center gap-1.5")}
            onClick={() => downloadQr(template.url, template.slug)}
          >
            <Download className="size-3.5" aria-hidden />
            {t("QR code")}
          </button>
          <button
            type="button"
            className={cn(BUTTON, SMALL, "inline-flex items-center gap-1.5")}
            onClick={() => openExternal(template.url)}
          >
            <ExternalLink className="size-3.5" aria-hidden />
            {t("Open the page")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={label}
      className="size-4 flex-none accent-[var(--primary)]"
    />
  );
}

function CourseFacts({ course }: { course: Course }) {
  const counts = courseCounts(course);
  const facts: Array<[ReactNode, string]> = [
    [
      <CalendarClock key="d" className="size-3" aria-hidden />,
      counts.plans > 0
        ? tn(
            counts.deadlines,
            "{count} deadline with plans",
            "{count} deadlines with plans",
          )
        : tn(counts.deadlines, "{count} deadline", "{count} deadlines"),
    ],
    [
      <BookOpen key="r" className="size-3" aria-hidden />,
      tn(counts.readings, "{count} reading", "{count} readings"),
    ],
    [
      <Presentation key="l" className="size-3" aria-hidden />,
      tn(counts.lectures, "{count} lecture", "{count} lectures"),
    ],
    [
      <Crosshair key="t" className="size-3" aria-hidden />,
      tn(counts.topics, "{count} topic", "{count} topics"),
    ],
  ];
  // A course without readings, lectures or topics doesn't list them as none.
  const shown = facts.filter(
    (_, i) => i === 0 || [0, counts.readings, counts.lectures, counts.topics][i]! > 0,
  );
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      {shown.map(([icon, text]) => (
        <span key={text} className="inline-flex items-center gap-1">
          {icon}
          {text}
        </span>
      ))}
    </span>
  );
}

/**
 * Publish as a template: courses of this study plan, with their years, at an address of the
 * teacher's, for anyone with the link. Grades, statuses, checks and documents stay behind.
 */
export function PublishTemplateDialog({
  pages,
  course: startCourse,
  control,
  onPublished,
  onClose,
}: {
  pages: Record<string, string>;
  /** The course it was opened from: picked to start with. */
  course: string;
  control: TemplateControl;
  /** The teacher's courses that got template ids, to write back. */
  onPublished: (own: Course[]) => void;
  onClose: () => void;
}) {
  const years = useMemo(() => yearsOf(pages), [pages]);
  const all = useMemo(
    () => years.map((year) => ({ year, courses: coursesOf(pages, year.folder) })),
    [pages, years],
  );
  const first = all
    .flatMap((one) => one.courses)
    .find((one) => one.path === startCourse);
  const [name, setName] = useState(first?.title ?? "");
  const [forText, setForText] = useState("");
  const [slug, setSlug] = useState(slugFrom(first?.title ?? ""));
  const [slugEdited, setSlugEdited] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set([startCourse]));
  const [includeNotes, setIncludeNotes] = useState(false);
  const [decks, setDecks] = useState<PrimerDeck[]>([]);
  const [deck, setDeck] = useState<string | null>(null);
  const [list, setList] = useState<WaypointTemplatesResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [published, setPublished] = useState<WaypointTemplate | null>(null);

  useEffect(() => {
    let current = true;
    control.list().then(
      (loaded) => current && setList(loaded),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    // The teacher's decks in Primer; none to offer when Primer can't be reached.
    control.decks().then(
      (loaded) => current && setDecks(loaded.decks.filter((one) => one.cards > 0)),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [control]);

  const chosen = all
    .flatMap((one) => one.courses)
    .filter((one) => picked.has(one.path));
  const counts = chosen.map(courseCounts);
  const readings = counts.reduce((sum, one) => sum + one.readings, 0);
  const found = counts.reduce((sum, one) => sum + one.found, 0);
  const taken = list?.templates.some((one) => one.slug === slug) ?? false;
  const slugProblem = !slug
    ? null
    : !slugFits(slug)
      ? t("Use 3 to 40 lowercase letters, digits and hyphens.")
      : taken
        ? t("You have a template with this address. Choose another one.")
        : null;
  const ready =
    Boolean(list) &&
    name.trim() !== "" &&
    slugFits(slug) &&
    !taken &&
    chosen.length > 0;
  const period = first?.periods?.from;

  async function publish() {
    if (!list || !ready) return;
    setBusy(true);
    setProblem(null);
    try {
      const paths = chosen.map((one) => one.path);
      const made = templateFiles(pages, paths, {
        name: name.trim(),
        for: forText.trim(),
        by: handleOf(list.baseUrl),
        version: 1,
        includeNotes,
      });
      const template = await control.publish({
        courses: paths,
        slug,
        name: name.trim(),
        for: forText.trim(),
        includeNotes,
        primerDeck: deck,
        files: made.files,
      });
      onPublished(made.own);
      setPublished(template);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  if (published)
    return (
      <Dialog title={t("Your template is published")} onClose={onClose}>
        <div className="mt-3 w-[460px] max-w-full space-y-3 text-[13px]">
          <p className="text-muted-foreground">
            {t(
              "Share the link or the QR code with your students: on the course page, in an email or on a slide. They see the page before they add anything.",
            )}
          </p>
          <Share template={published} />
          <p className="text-xs text-muted-foreground">
            {t(
              "When you change the course later, open Edit course and choose Publish changes. Students who added it get them, marked as changed.",
            )}
          </p>
          <div className="flex justify-end pt-1">
            <button type="button" className={PRIMARY_BUTTON} onClick={onClose}>
              {t("Done")}
            </button>
          </div>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title={t("Publish as a template")}
      onClose={onClose}
      className="template-dialog"
    >
      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          void publish();
        }}
      >
        <div className="grid gap-5 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <Field label={t("Name")}>
              <input
                className={INPUT}
                value={name}
                autoFocus
                maxLength={120}
                onChange={(event) => {
                  setName(event.target.value);
                  if (!slugEdited) setSlug(slugFrom(event.target.value));
                }}
              />
            </Field>
            <Field label={t("For students who")}>
              <textarea
                className={TEXTAREA}
                rows={3}
                maxLength={300}
                value={forText}
                placeholder={t("Take this course in the second semester of year 2")}
                onChange={(event) => setForText(event.target.value)}
              />
            </Field>
            <Field label={t("Address")}>
              <span
                className={cn(
                  INPUT,
                  "flex items-center gap-1.5 bg-muted/50 focus-within:border-ring",
                  slugProblem && "border-destructive",
                )}
              >
                <Globe
                  className="size-3.5 flex-none text-muted-foreground"
                  aria-hidden
                />
                <span className="flex-none truncate text-muted-foreground">
                  {list ? addressLine(list.baseUrl) : "…/"}
                </span>
                <input
                  className="min-w-0 flex-1 bg-transparent font-medium outline-none"
                  value={slug}
                  maxLength={40}
                  aria-label={t("Address")}
                  onChange={(event) => {
                    setSlugEdited(true);
                    setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
                  }}
                />
              </span>
              {slugProblem && (
                <span className="mt-1 block text-xs text-destructive">
                  {slugProblem}
                </span>
              )}
            </Field>
            <div>
              <p className={HEADING}>{t("Who can find it")}</p>
              <p className="mt-1 text-[13px]">{t("Anyone with the link")}</p>
            </div>
            <p className="flex gap-2 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 size-3.5 flex-none" aria-hidden />
              <span>
                {period
                  ? t(
                      "Dates are kept as the week and day of {period}. They move with each student's own period: lecture 1 stays on the Monday of week 1.",
                      { period },
                    )
                  : t(
                      "Dates are kept as the week and day of the year. They move with each student's own year: lecture 1 stays on the Monday of week 1.",
                    )}
              </span>
            </p>
            <p className="mt-auto flex gap-2 text-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 flex-none" aria-hidden />
              <span>
                {t(
                  "Your grades, statuses, checks and documents are never in a template.",
                )}
              </span>
            </p>
          </div>

          <div className="min-w-0 space-y-4">
            <section>
              <div className="flex items-baseline justify-between">
                <h3 className={HEADING}>{t("What's in it")}</h3>
                <span className="text-xs text-muted-foreground">
                  {tn(chosen.length, "{count} course", "{count} courses")}
                </span>
              </div>
              <div className="mt-1.5 max-h-72 overflow-y-auto rounded-lg border">
                {all.map(({ year, courses }) => {
                  if (courses.length === 0) return null;
                  const inYear = courses.filter((one) => picked.has(one.path)).length;
                  return (
                    <div key={year.folder} className="border-b last:border-b-0">
                      <label className="flex h-8 items-center gap-2.5 bg-muted/50 px-3 text-[13px] font-medium">
                        <Checkbox
                          checked={inYear === courses.length}
                          label={year.name}
                          onChange={(on) =>
                            setPicked((current) => {
                              const next = new Set(current);
                              for (const one of courses)
                                if (on) next.add(one.path);
                                else next.delete(one.path);
                              return next;
                            })
                          }
                        />
                        <span className="flex-1 truncate">{year.name}</span>
                        <span className="text-xs font-normal text-muted-foreground">
                          {t("{count} of {total}", {
                            count: inYear,
                            total: courses.length,
                          })}
                        </span>
                      </label>
                      <ul>
                        {courses.map((course) => (
                          <li key={course.path}>
                            <label
                              className={cn(
                                "flex items-start gap-2.5 px-3 py-2 pl-8",
                                !picked.has(course.path) && "text-muted-foreground",
                              )}
                            >
                              <span className="mt-0.5">
                                <Checkbox
                                  checked={picked.has(course.path)}
                                  label={course.title}
                                  onChange={(on) =>
                                    setPicked((current) => {
                                      const next = new Set(current);
                                      if (on) next.add(course.path);
                                      else next.delete(course.path);
                                      return next;
                                    })
                                  }
                                />
                              </span>
                              <span
                                className="mt-1.5 size-2 flex-none rounded-full"
                                style={{ background: courseColor(course.color) }}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px]">
                                  {course.title}
                                  {course.periods && (
                                    <span className="text-muted-foreground">
                                      {" · "}
                                      {course.periods.from === course.periods.to
                                        ? course.periods.from
                                        : t("{from} to {to}", { ...course.periods })}
                                    </span>
                                  )}
                                </span>
                                <CourseFacts course={course} />
                              </span>
                              {course.credits !== null && (
                                <span className="flex-none text-xs text-muted-foreground">
                                  {t("{count} credits", { count: course.credits })}
                                </span>
                              )}
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className={HEADING}>{t("Also add")}</h3>
              <div className="mt-1.5 divide-y rounded-lg border">
                <label className="flex items-start gap-2.5 px-3 py-2">
                  <span className="mt-0.5">
                    <Checkbox
                      checked={includeNotes}
                      onChange={setIncludeNotes}
                      label={t("Your notes on each entry")}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px]">
                      {t("Your notes on each entry")}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(
                        "What you wrote under a deadline, reading or topic, such as how to prepare. Leave it off for notes that are only for you.",
                      )}
                    </span>
                  </span>
                </label>
                {readings > 0 && (
                  <div className="flex items-start gap-2.5 px-3 py-2">
                    <BookOpen
                      className="mt-0.5 size-4 flex-none text-muted-foreground"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px]">
                        {t("Readings to Binder")}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {found === readings
                          ? tn(
                              readings,
                              "The reading has a DOI or ISBN, so students can add it to Binder in one go.",
                              "All {count} readings have a DOI or ISBN, so students can add them to Binder in one go.",
                            )
                          : t(
                              "{found} of the {count} readings have a DOI or ISBN. Students can add them all to Binder in one go.",
                              { found, count: readings },
                            )}
                      </span>
                    </span>
                  </div>
                )}
                {decks.length > 0 && (
                  <div className="flex items-start gap-2.5 px-3 py-2">
                    <PrimerMark className="mt-0.5 size-4 flex-none" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px]">{t("A Primer deck")}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t(
                          "Students get their own copy of its cards. Changes you make later don't reach copies made before.",
                        )}
                      </span>
                    </span>
                    <Select
                      value={deck ?? ""}
                      onChange={(next) => setDeck(next || null)}
                      aria-label={t("A Primer deck")}
                      className="w-48 flex-none"
                      options={[
                        { value: "", label: t("None") },
                        ...decks.map((one) => ({
                          value: one.id,
                          label: tn(
                            one.cards,
                            "{name}, {count} card",
                            "{name}, {count} cards",
                            {
                              name: one.name,
                            },
                          ),
                        })),
                      ]}
                    />
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className={HEADING}>{t("Left out")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  "Grades, statuses and done days · Checks and confidence · Linked documents and notes pages · Your learning platform link",
                )}
              </p>
            </section>
          </div>
        </div>

        {problem && <p className="mt-3 text-xs text-destructive">{problem}</p>}
        <div className="mt-4 flex items-center gap-2 border-t pt-3">
          <p className="flex flex-1 items-center gap-1.5 text-xs text-muted-foreground">
            <Eye className="size-3.5" aria-hidden />
            {t("Students see the page before they add anything.")}
          </p>
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={!ready || busy}>
            {busy ? t("Publishing…") : t("Publish")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const FIELD_NAMES: Record<string, () => string> = {
  title: () => t("name"),
  kind: () => t("kind"),
  weight: () => t("weight"),
  length: () => t("length"),
  handIn: () => t("hand-in"),
  notes: () => t("notes"),
  takes: () => t("time it takes"),
  where: () => t("place"),
  recording: () => t("recording"),
  for: () => t("deadline it is for"),
  doi: () => t("DOI"),
  isbn: () => t("ISBN"),
  progress: () => t("pages or questions"),
  lecture: () => t("lecture"),
  covers: () => t("what it covers"),
  plan: () => t("plan"),
};

const when = (at: { day: string; time: string | null }) =>
  at.time ? `${shortDay(at.day)} ${at.time}` : shortDay(at.day);

function changeLine(change: WaypointTemplateChange): string {
  if (change.kind === null)
    return change.change === "new" ? t("A new course") : t("The course is gone");
  if (change.change === "moved" && change.from && change.to)
    return t("Moved from {from} to {to}", {
      from: when(change.from),
      to: when(change.to),
    });
  if (change.change === "new")
    return change.to ? t("Added on {day}", { day: when(change.to) }) : t("Added");
  if (change.change === "removed")
    return change.from
      ? t("Removed from {day}", { day: when(change.from) })
      : t("Removed");
  const fields = (change.fields ?? []).map((field) => FIELD_NAMES[field]?.() ?? field);
  return fields.length > 0
    ? t("Changed: {fields}", { fields: fields.join(", ") })
    : t("Changed");
}

const CHANGE_ICON = {
  deadline: CalendarClock,
  item: BookOpen,
  topic: Crosshair,
} as const;

function ChangeBadge({ change }: { change: WaypointTemplateChange["change"] }) {
  const label =
    change === "new"
      ? t("New")
      : change === "moved"
        ? t("Moved")
        : change === "removed"
          ? t("Removed")
          : t("Changed");
  return (
    <span
      className={cn(
        "flex-none rounded-md px-1.5 py-0.5 text-xs font-medium",
        change === "removed"
          ? "bg-destructive/10 text-destructive"
          : change === "changed"
            ? "bg-muted text-muted-foreground"
            : "bg-[var(--tint-soft)] text-[var(--tint-foreground)]",
      )}
    >
      {label}
    </span>
  );
}

const dayOfIso = (iso: string) => shortDay(iso.slice(0, 10));

/**
 * Publish changes: what changed in the template's courses since the version students have,
 * with a note to them, as the next version. Also the template's link, QR code and versions.
 */
export function PublishChangesDialog({
  template,
  pages,
  control,
  onPublished,
  onClose,
}: {
  template: WaypointTemplate;
  pages: Record<string, string>;
  control: TemplateControl;
  onPublished: (own: Course[]) => void;
  onClose: () => void;
}) {
  const [before, setBefore] = useState<Record<string, string> | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<WaypointTemplate | null>(null);

  useEffect(() => {
    let current = true;
    control.get(template.address, template.version).then(
      (got) => current && setBefore(got.files),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [control, template.address, template.version]);

  const courses = template.courses.filter((path) => pages[path] !== undefined);
  const made = useMemo(
    () =>
      templateFiles(pages, courses, {
        name: template.name,
        for: template.for,
        by: template.address.split("/")[0] ?? "",
        version: template.version + 1,
        includeNotes: template.includeNotes,
      }),
    // The paths are the template's; a new array each render is the same list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages, template],
  );
  const changes = useMemo(
    () => (before ? changesSince(before, made.files) : []),
    [before, made.files],
  );

  async function publish() {
    setBusy(true);
    setProblem(null);
    try {
      const next = await control.publishVersion(template.id, {
        after: template.version,
        courses,
        name: template.name,
        for: template.for,
        includeNotes: template.includeNotes,
        primerDeck: template.primerDeck,
        files: made.files,
        changes,
        note: note.trim(),
      });
      onPublished(made.own);
      setDone(next);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Dialog
        title={t("Version {version} is published", { version: done.version })}
        onClose={onClose}
      >
        <div className="mt-3 w-[420px] max-w-full space-y-3 text-[13px]">
          <p className="text-muted-foreground">
            {t(
              "Students who added the template get the changes the next time they open Waypoint, marked as changed.",
            )}
          </p>
          <div className="flex justify-end">
            <button type="button" className={PRIMARY_BUTTON} onClick={onClose}>
              {t("Done")}
            </button>
          </div>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title={t("Publish changes to {name}", { name: template.name })}
      onClose={onClose}
      className="template-dialog"
    >
      <div className="mt-3 grid gap-5 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between">
            <h3 className={HEADING}>
              {before
                ? tn(
                    changes.length,
                    "{count} change since version {version}",
                    "{count} changes since version {version}",
                    { version: template.version },
                  )
                : t("Looking for changes…")}
            </h3>
            <span className="text-xs text-muted-foreground">
              {t("Published {day}", { day: dayOfIso(template.publishedAt) })}
            </span>
          </div>
          {before && changes.length === 0 ? (
            <p className="mt-2 rounded-lg border px-3 py-4 text-[13px] text-muted-foreground">
              {t(
                "Nothing changed since version {version}. Change a date, a reading or a topic in the course first.",
                { version: template.version },
              )}
            </p>
          ) : (
            <ul className="mt-1.5 max-h-72 divide-y overflow-y-auto rounded-lg border">
              {changes.map((change) => {
                const Icon = change.kind ? CHANGE_ICON[change.kind] : FileText;
                return (
                  <li
                    key={`${change.course}:${change.kind}:${change.id}`}
                    className="flex items-center gap-3 px-3 py-2"
                  >
                    <span className="grid size-7 flex-none place-items-center rounded-md bg-muted">
                      <Icon className="size-3.5 text-muted-foreground" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px]">{change.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {courses.length > 1 && change.kind !== null
                          ? `${change.courseTitle} · ${changeLine(change)}`
                          : changeLine(change)}
                      </span>
                    </span>
                    <ChangeBadge change={change.change} />
                  </li>
                );
              })}
            </ul>
          )}
          <Field label={t("A note for your students (optional)")} className="mt-4">
            <textarea
              className={TEXTAREA}
              rows={2}
              maxLength={1000}
              value={note}
              placeholder={t(
                "The literature review moves a week, so it doesn't clash with a midterm.",
              )}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <p className="mt-2 flex gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 flex-none" aria-hidden />
            <span>
              {t(
                "Students who added the template get these changes the next time they open Waypoint, marked as changed. Removed entries stay in their plans, marked as removed. Their own work isn't touched.",
              )}
            </span>
          </p>
        </div>

        <aside className="min-w-0 space-y-3 border-t pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5">
          <h3 className={HEADING}>{t("The template")}</h3>
          <Share template={template} />
          <div className="grid grid-cols-2 rounded-lg border">
            <div className="px-3 py-2">
              <b className="block text-lg font-semibold">{template.adds}</b>
              <span className="text-xs text-muted-foreground">
                {tn(template.adds, "student added it", "students added it")}
              </span>
            </div>
            <div className="border-l px-3 py-2">
              <b className="block text-lg font-semibold">{template.version}</b>
              <span className="text-xs text-muted-foreground">
                {tn(template.version, "version", "versions")}
              </span>
            </div>
          </div>
          <div>
            <h3 className={HEADING}>{t("Versions")}</h3>
            <ol className="mt-1 max-h-40 divide-y overflow-y-auto">
              {template.versions.map((one) => (
                <li key={one.version} className="flex gap-3 py-1.5 text-[13px]">
                  <span className="w-4 flex-none font-medium">{one.version}</span>
                  <span className="min-w-0">
                    <span className="block">{dayOfIso(one.publishedAt)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {one.note ||
                        (one.version === 1
                          ? t("First published")
                          : tn(one.changes, "{count} change", "{count} changes"))}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>

      {problem && <p className="mt-3 text-xs text-destructive">{problem}</p>}
      <div className="mt-4 flex items-center gap-2 border-t pt-3">
        <p className="flex flex-1 items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5" aria-hidden />
          {t("You see how many students added it, never who.")}
        </p>
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!before || changes.length === 0 || busy}
          onClick={() => void publish()}
        >
          {busy
            ? t("Publishing…")
            : t("Publish version {version}", { version: template.version + 1 })}
        </button>
      </div>
    </Dialog>
  );
}

/** Settings: the templates published from this study plan, to share or unpublish. */
export function TemplateSettings({
  control,
  project,
}: {
  control: TemplateControl;
  /** This study plan; templates from others are listed after. */
  project?: string;
}) {
  const [templates, setTemplates] = useState<WaypointTemplate[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState<WaypointTemplate | null>(null);

  useEffect(() => {
    let current = true;
    control.list().then(
      (loaded) => current && setTemplates(loaded.templates),
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [control]);

  const sorted = templates
    ? [
        ...templates.filter((one) => one.project === project),
        ...templates.filter((one) => one.project !== project),
      ]
    : [];

  return (
    <>
      <SettingsRow
        label={t("Your templates")}
        description={t(
          "Courses you published for your students. Publish a course from its menu: Edit course, then Publish as a template.",
        )}
        control={
          !templates ? (
            <span className="text-xs text-muted-foreground">
              {problem ? null : t("Loading…")}
            </span>
          ) : null
        }
      />
      {problem && <p className="px-4 pb-3 text-xs text-destructive">{problem}</p>}
      {templates && templates.length === 0 && (
        <p className="px-4 pb-3 text-xs text-muted-foreground">
          {t("You haven't published a template yet.")}
        </p>
      )}
      {sorted.length > 0 && (
        <ul className="divide-y border-t">
          {sorted.map((one) => (
            <li key={one.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {one.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[
                    addressLine(one.url),
                    t("Version {version}", { version: one.version }),
                    tn(one.adds, "Added {count} time", "Added {count} times"),
                    ...(one.project === project ? [] : [t("From another study plan")]),
                  ].join(" · ")}
                </span>
              </span>
              <CopyLink url={one.url} className={SMALL} />
              <button
                type="button"
                className={cn(
                  QUIET_BUTTON,
                  SMALL,
                  "text-destructive hover:text-destructive",
                )}
                onClick={() => setRemoving(one)}
              >
                {t("Unpublish")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmDialog
          title={t("Unpublish {name}?", { name: removing.name })}
          body={t(
            "Its page and link stop working. Students who added it keep what they have, but get no more changes.",
          )}
          confirmLabel={t("Unpublish")}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const gone = removing;
            setRemoving(null);
            control.unpublish(gone.id).then(
              () =>
                setTemplates((current) =>
                  (current ?? []).filter((one) => one.id !== gone.id),
                ),
              (error: unknown) => setProblem(messageOf(error)),
            );
          }}
        />
      )}
    </>
  );
}
