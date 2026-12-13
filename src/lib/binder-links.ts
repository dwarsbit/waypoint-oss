import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  binderSource,
  useBinderSource,
  type BinderWork,
} from "@scholarkit/editor/references/binders";
import { msg, t } from "@scholarkit/i18n";
import type { BinderRef, Course } from "./year";

/**
 * Readings linked to Binder items: a reading keeps its item's binder, file id and path
 * (`Binder` in docs/format.md), and Waypoint asks the server how far the item is in Binder
 * (POST /api/binders/works/check), as Cursive and Polemic do for the works they cite.
 */

export type BinderStatus = NonNullable<BinderWork["status"]>;

/** How an item stands in Binder now: found with its work, or gone from its binder. */
export interface BinderState {
  state: "found" | "missing";
  work?: BinderWork;
}

export const refKey = (ref: Pick<BinderRef, "binder" | "item">) =>
  `${ref.binder}/${ref.item}`;

/** A Binder item as the reading links it. */
export const refOf = (work: BinderWork): BinderRef => ({
  binder: work.binder,
  item: work.item,
  path: work.path,
});

/** Binder's status names (apps/binder/docs/format.md, "Statuses"). */
const STATUS_LABELS: Record<BinderStatus, string> = {
  inbox: msg("Inbox"),
  "to-read": msg("To read"),
  reading: msg("Reading"),
  processed: msg("Processed"),
  "set-aside": msg("Set aside"),
};
export const binderStatusLabel = (status: BinderStatus) => t(STATUS_LABELS[status]);

/** Every Binder item the degree's readings link to, each once. */
export function linkedRefs(courses: Course[]): BinderRef[] {
  const found = new Map<string, BinderRef>();
  for (const course of courses)
    for (const item of course.items)
      if (item.binder) found.set(refKey(item.binder), item.binder);
  return [...found.values()];
}

/** How often the statuses are asked for again while the window is open. */
const RECHECK_MS = 5 * 60_000;

/**
 * How the linked items stand in Binder, by `refKey`: asked when the links change, when the
 * window comes back and every few minutes. Empty while nobody is signed in. `patch` shows a
 * status Waypoint just set until the next check confirms it.
 */
export function useBinderStates(courses: Course[]): {
  states: Map<string, BinderState>;
  patch: (ref: BinderRef, status: BinderStatus) => void;
} {
  const source = useBinderSource();
  const refs = linkedRefs(courses);
  const wanted = refs
    .map((ref) => `${refKey(ref)} ${ref.path}`)
    .sort()
    .join("\n");
  const [states, setStates] = useState<{ for: string; map: Map<string, BinderState> }>({
    for: "",
    map: new Map(),
  });

  useEffect(() => {
    if (!source || !wanted) return;
    let current = true;
    const asked = wanted.split("\n").map((line) => {
      const [key, ...path] = line.split(" ");
      const [binder, item] = key.split("/");
      return { binder, item, path: path.join(" ") };
    });
    const check = () =>
      source.check(asked).then(
        (found) => {
          if (!current) return;
          const map = new Map<string, BinderState>();
          for (const one of found)
            map.set(refKey(one), { state: one.state, work: one.work });
          setStates({ for: wanted, map });
        },
        () => {
          // Offline or signed out: the readings show no status until the next check.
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
  }, [source, wanted]);

  const patch = useCallback((ref: BinderRef, status: BinderStatus) => {
    setStates((current) => {
      const key = refKey(ref);
      const known = current.map.get(key);
      if (!known?.work) return current;
      const map = new Map(current.map);
      map.set(key, { ...known, work: { ...known.work, status } });
      return { ...current, map };
    });
  }, []);

  return { states: source && states.for === wanted ? states.map : EMPTY, patch };
}

const EMPTY = new Map<string, BinderState>();

/** The statuses, for the rows that show them. */
export const BinderStates = createContext<Map<string, BinderState>>(EMPTY);
export const useBinderState = (ref: BinderRef | null | undefined) => {
  const states = useContext(BinderStates);
  return ref ? (states.get(refKey(ref)) ?? null) : null;
};

/** Opens a linked item in Binder, in the browser. */
export function openInBinder(ref: BinderRef, work?: BinderWork) {
  binderSource()?.open({
    id: ref.binder,
    name: work?.binderName ?? "",
    item: ref.item,
    path: work?.path ?? ref.path,
    version: work?.version ?? "",
  });
}
