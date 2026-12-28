import { invoke } from "@tauri-apps/api/core";
import {
  AccountServer,
  ServerError,
  type Answer,
  type Transport,
} from "@scholarkit/editor/lib/account";
import { toBase64 } from "@scholarkit/editor/lib/project-doc";
import { t } from "@scholarkit/i18n";
import type {
  CourseWork,
  CourseWorkResponse,
  BinderItemsStatusRequest,
  BinderItemsStatusResponse,
  MobileMinVersionResponse,
  WaypointCalendarResponse,
  WaypointWeekResponse,
  WaypointFeedResponse,
  WaypointImportRequest,
  WaypointImportResponse,
  WaypointDocumentRequest,
  WaypointDocumentResponse,
  WaypointReadingsRequest,
  WaypointNotesRequest,
  WaypointNotesResponse,
  WaypointReadingsResponse,
  WaypointTemplate,
  WaypointTemplateDeckRequest,
  WaypointTemplateDeckResponse,
  WaypointTemplatePublic,
  WaypointTemplatePublish,
  WaypointTemplatesResponse,
  WaypointTemplateVersionRequest,
  NotesPage,
  PrimerDecksResponse,
  ProjectProgress,
  ProjectsResponse,
  MobilePushRequest,
} from "@scholarkit/contracts";
import type { AccountDocument } from "./documents";
import type { NotesPageRef } from "./year";

export {
  browserTransport,
  ServerError,
  type Account,
  type ServerProject,
} from "@scholarkit/editor/lib/account";

/**
 * The server as the desktop app reaches it: through the app, which adds
 * the account's token. The window never sees the token.
 */
export const desktopTransport: Transport = async (method, path, body) => {
  try {
    return await invoke<Answer>("server_request", {
      method,
      path,
      json: body && "json" in body ? JSON.stringify(body.json) : null,
      bytes: body && "bytes" in body ? toBase64(body.bytes) : null,
    });
  } catch (error) {
    throw new ServerError(
      0,
      "offline",
      typeof error === "string" ? error : String(error),
    );
  }
};

/**
 * The Scholarkit server: the account and its degrees (projects of the app
 * "waypoint"), in the browser and in the desktop app.
 */
export class WaypointServer extends AccountServer {
  constructor(send: Transport) {
    super(send, "waypoint", t("Sign in to your Scholarkit account first."));
  }

  /** The oldest phone app version the server still works with: GET /api/mobile/min-version. */
  async mobileMinVersion(): Promise<string> {
    const answer = await this.call<MobileMinVersionResponse>(
      "GET",
      "/api/mobile/min-version?app=waypoint",
    );
    return answer.min;
  }

  /**
   * Reads a course guide, a PDF or a link, with our model (Plus and Pro), or fetches a
   * calendar a link points to. It may take a minute or two.
   */
  importSyllabus(request: WaypointImportRequest): Promise<WaypointImportResponse> {
    return this.callAsJob("/api/waypoint/import", request, "/api/waypoint/jobs");
  }

  /** Adds readings to a binder of the account, or to a new one; looks up those with a DOI or ISBN. */
  addReadings(request: WaypointReadingsRequest): Promise<WaypointReadingsResponse> {
    return this.call("POST", "/api/waypoint/readings", { json: request });
  }

  /** Sets how far the reader is with Binder items, as when a linked reading is done. */
  setBinderStatus(
    items: BinderItemsStatusRequest["items"],
  ): Promise<BinderItemsStatusResponse> {
    return this.call("POST", "/api/binders/items/status", { json: { items } });
  }

  /** Start writing: the deadline's document in Cursive or Polemic, made in the account. */
  startDocument(request: WaypointDocumentRequest): Promise<WaypointDocumentResponse> {
    return this.call("POST", "/api/waypoint/documents", { json: request });
  }

  /** The account's Cursive and Polemic projects you can write in, newest first, to link one. */
  async writingProjects(): Promise<AccountDocument[]> {
    const list = await this.call<ProjectsResponse>("GET", "/api/projects?app=all");
    return list.projects.flatMap((project) =>
      (project.app === "cursive" || project.app === "polemic") && project.writable
        ? [
            {
              app: project.app,
              id: project.id,
              name: project.name,
              owner: project.role === "owner" ? null : project.owner.name,
              updatedAt: project.updatedAt,
            },
          ]
        : [],
    );
  }

  /** How far documents are: their words, of each file too when asked, and when they were edited. */
  async projectsProgress(
    projects: string[],
    files = false,
  ): Promise<ProjectProgress[]> {
    const answer = await this.call<{ projects: ProjectProgress[] }>(
      "POST",
      "/api/projects/progress",
      { json: { projects, files } },
    );
    return answer.projects;
  }

  /** Take notes: a page for the lecture in the course's notes, made when there are none. */
  takeNotes(request: WaypointNotesRequest): Promise<WaypointNotesResponse> {
    return this.call("POST", "/api/waypoint/notes", { json: request });
  }

  /** Notes pages as they are now: title, words and the start of their text. */
  async readNotes(project: string, pages: NotesPageRef[]): Promise<NotesPage[]> {
    const answer = await this.call<{ pages: NotesPage[] }>(
      "POST",
      "/api/waypoint/notes/read",
      { json: { project, pages } },
    );
    return answer.pages;
  }

  /** A learning platform's calendar, fetched by the server from its link. */
  async fetchCalendar(url: string): Promise<string> {
    const answer = await this.call<WaypointCalendarResponse>(
      "POST",
      "/api/waypoint/calendar",
      {
        json: { url },
      },
    );
    return answer.text;
  }

  /** A degree's calendar feed for the signed-in person, and whether the plan has it. */
  feed(project: string): Promise<WaypointFeedResponse> {
    return this.call("GET", `/api/waypoint/feed?${new URLSearchParams({ project })}`);
  }

  /** Turns the feed on or changes it; `reset` makes a new link and ends the old one. */
  saveFeed(
    project: string,
    choices: FeedChoices,
    reset = false,
  ): Promise<WaypointFeedResponse> {
    return this.call("POST", "/api/waypoint/feed", {
      json: { project, ...choices, reset },
    });
  }

  /** Turns the feed off: its link stops working. */
  removeFeed(project: string): Promise<WaypointFeedResponse> {
    return this.call(
      "DELETE",
      `/api/waypoint/feed?${new URLSearchParams({ project })}`,
    );
  }

  /** The study plan templates the person published. */
  templates(): Promise<WaypointTemplatesResponse> {
    return this.call("GET", "/api/waypoint/templates");
  }

  /** Publishes a template's first version. */
  publishTemplate(request: WaypointTemplatePublish): Promise<WaypointTemplate> {
    return this.call("POST", "/api/waypoint/templates", { json: request });
  }

  /** Publishes changes to a template as its next version. */
  publishTemplateVersion(
    id: string,
    request: WaypointTemplateVersionRequest,
  ): Promise<WaypointTemplate> {
    return this.call(
      "POST",
      `/api/waypoint/templates/${encodeURIComponent(id)}/versions`,
      {
        json: request,
      },
    );
  }

  /** Unpublishes a template; students keep what they added. */
  async unpublishTemplate(id: string): Promise<void> {
    await this.call("DELETE", `/api/waypoint/templates/${encodeURIComponent(id)}`);
  }

  /** Any template, by its address ("@a-jansen/cog-neuro"), at a version or the newest. */
  template(
    address: string,
    version?: number,
    since?: number,
  ): Promise<WaypointTemplatePublic> {
    const [at = "", slug = ""] = address.split("/");
    const query = new URLSearchParams();
    if (version !== undefined) query.set("version", String(version));
    if (since !== undefined) query.set("since", String(since));
    const rest = query.toString();
    return this.call(
      "GET",
      `/api/waypoint/templates/${encodeURIComponent(at)}/${encodeURIComponent(slug)}${rest ? `?${rest}` : ""}`,
    );
  }

  /** What the teacher gave the classes of a template's course in Primer. */
  async courseWork(address: string, course: string): Promise<CourseWork[]> {
    const query = new URLSearchParams({ template: address, course });
    return (
      await this.call<CourseWorkResponse>(
        "GET",
        `/api/primer/course-work?${query.toString()}`,
      )
    ).work;
  }

  /** Counts one more add of a template. Who added it is never kept. */
  async templateAdded(address: string): Promise<void> {
    const [at = "", slug = ""] = address.split("/");
    await this.call(
      "POST",
      `/api/waypoint/templates/${encodeURIComponent(at)}/${encodeURIComponent(slug)}/added`,
    );
  }

  /** A copy of a template's Primer deck, as a new deck of one's own. */
  templateDeck(
    address: string,
    request: WaypointTemplateDeckRequest,
  ): Promise<WaypointTemplateDeckResponse> {
    const [at = "", slug = ""] = address.split("/");
    return this.call(
      "POST",
      `/api/waypoint/templates/${encodeURIComponent(at)}/${encodeURIComponent(slug)}/deck`,
      { json: request },
    );
  }

  /** One's Primer decks, to offer one with a template. */
  primerDecks(): Promise<PrimerDecksResponse> {
    return this.call("GET", "/api/primer/decks");
  }

  /** Hands the server this phone's push token and what it gets: POST /api/mobile/push. */
  registerPush(request: MobilePushRequest): Promise<void> {
    return this.call("POST", "/api/mobile/push", { json: request });
  }

  /** Forgets this phone's push token, after signing out there. */
  forgetPush(token: string): Promise<void> {
    return this.call("DELETE", "/api/mobile/push", { json: { token } });
  }

  /** Whether the degree's Monday email is on, and the address it goes to. */
  weekEmail(project: string): Promise<WaypointWeekResponse> {
    return this.call("GET", `/api/waypoint/week?${new URLSearchParams({ project })}`);
  }

  /** Switches the Monday email on, at 07:00 in this browser's time zone, or off. */
  saveWeekEmail(project: string, on: boolean): Promise<WaypointWeekResponse> {
    let timeZone = "UTC";
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      // Left as UTC.
    }
    return this.call("POST", "/api/waypoint/week", { json: { project, on, timeZone } });
  }
}

/** Study plan templates the teacher publishes from this study plan, and any template's files. */
export interface TemplateControl {
  /** The teacher's templates, and where a new one's address starts. */
  list(): Promise<WaypointTemplatesResponse>;
  publish(request: Omit<WaypointTemplatePublish, "project">): Promise<WaypointTemplate>;
  publishVersion(
    id: string,
    request: WaypointTemplateVersionRequest,
  ): Promise<WaypointTemplate>;
  unpublish(id: string): Promise<void>;
  /** The teacher's Primer decks, to offer one with the template. */
  decks(): Promise<PrimerDecksResponse>;
  /** A template by its address, "@a-jansen/cog-neuro", at a version or the newest. */
  get(address: string, version?: number): Promise<WaypointTemplatePublic>;
}

/** Templates students add: any template by its address, and counting an add. */
export interface TemplateSource {
  /** A template at a version, or the newest; with `since`, every later version's changes. */
  get(
    address: string,
    version?: number,
    since?: number,
  ): Promise<WaypointTemplatePublic>;
  added(address: string): Promise<void>;
  /** The quizzes a course of the template got in Primer. It needs an account. */
  work(address: string, course: string): Promise<CourseWork[]>;
  /** Copies the template's Primer deck to the student: for the study plan, when it is in the account. */
  deck(address: string, degree: string | null): Promise<WaypointTemplateDeckResponse>;
}

export const templateSource = (server: WaypointServer): TemplateSource => ({
  get: (address, version, since) => server.template(address, version, since),
  added: (address) => server.templateAdded(address),
  work: (address, course) => server.courseWork(address, course),
  deck: (address, degree) => server.templateDeck(address, { degree }),
});

/** The templates of one study plan on the server. */
export const templateControl = (
  server: WaypointServer,
  project: string,
): TemplateControl => ({
  list: () => server.templates(),
  publish: (request) => server.publishTemplate({ ...request, project }),
  publishVersion: (id, request) => server.publishTemplateVersion(id, request),
  unpublish: (id) => server.unpublishTemplate(id),
  decks: () => server.primerDecks(),
  get: (address, version) => server.template(address, version),
});

/** What the feed has besides the deadlines. */
export interface FeedChoices {
  lectures: boolean;
  /** What Plan my week planned. */
  planned: boolean;
}

/** A degree's calendar feed, for Settings. */
export interface FeedControl {
  load(): Promise<WaypointFeedResponse>;
  save(choices: FeedChoices, reset?: boolean): Promise<WaypointFeedResponse>;
  remove(): Promise<WaypointFeedResponse>;
}

/** A degree's Monday email, for Settings. */
export interface WeekEmailControl {
  load(): Promise<WaypointWeekResponse>;
  save(on: boolean): Promise<WaypointWeekResponse>;
}

/** The Monday email of one degree on the server. */
export const weekEmailControl = (
  server: WaypointServer,
  project: string,
): WeekEmailControl => ({
  load: () => server.weekEmail(project),
  save: (on) => server.saveWeekEmail(project, on),
});

/** The feed of one degree on the server. */
export const feedControl = (server: WaypointServer, project: string): FeedControl => ({
  load: () => server.feed(project),
  save: (choices, reset) => server.saveFeed(project, choices, reset),
  remove: () => server.removeFeed(project),
});
