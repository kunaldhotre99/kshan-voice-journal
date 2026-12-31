import { gitaVerseHref, readGitaVerseId } from "./gitaNav";

export const KSHAN_NAV = "kshan";

export type AppView = "today" | "reflect" | "trends" | "gita" | "widget" | "pro";
export type OverlayId = "compose" | "moment" | "journal-select";

export type KshanHistoryState = {
  kshan: true;
  view: AppView;
  verseId: string | null;
  overlay: OverlayId | null;
  entryId: string | null;
  from: AppView | null;
};

export function isKshanHistoryState(value: unknown): value is KshanHistoryState {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.kshan === true && typeof record.view === "string";
}

export function navState(partial: Partial<KshanHistoryState> & Pick<KshanHistoryState, "view">): KshanHistoryState {
  return {
    kshan: true,
    view: partial.view,
    verseId: partial.verseId ?? null,
    overlay: partial.overlay ?? null,
    entryId: partial.entryId ?? null,
    from: partial.from ?? null,
  };
}

export function todayState(): KshanHistoryState {
  return navState({ view: "today" });
}

export function hrefForState(state: KshanHistoryState, href: string): string {
  if (state.view === "gita" && state.verseId) return gitaVerseHref(state.verseId, href);
  return gitaVerseHref(null, href);
}

export function seedHistoryPlan(search: string): KshanHistoryState[] {
  const verseId = readGitaVerseId(search);
  if (!verseId) return [todayState()];
  return [
    todayState(),
    navState({ view: "gita" }),
    navState({ view: "gita", verseId }),
  ];
}

export function tabChangeState(current: KshanHistoryState, nextView: AppView): {
  mode: "push" | "replace" | "none";
  state: KshanHistoryState;
} {
  if (nextView === current.view && !current.verseId && !current.overlay) {
    return { mode: "none", state: current };
  }
  const next = navState({ view: nextView === "reflect" ? "today" : nextView });
  if (current.view === "today" && !current.overlay && nextView !== "today") {
    return { mode: "push", state: next };
  }
  if (nextView === "today") return { mode: "replace", state: todayState() };
  return { mode: "replace", state: next };
}

export function openReflectState(from: AppView, entryId: string): KshanHistoryState {
  return navState({ view: "reflect", entryId, from: from === "reflect" ? "today" : from });
}

export function openVerseState(verseId: string): KshanHistoryState {
  return navState({ view: "gita", verseId });
}

export function overlayState(current: KshanHistoryState, overlay: OverlayId): KshanHistoryState {
  return { ...current, overlay };
}

type OverlayCloser = () => void;

const overlayClosers = new Map<OverlayId, OverlayCloser>();

export function registerOverlay(id: OverlayId, close: OverlayCloser): () => void {
  overlayClosers.set(id, close);
  return () => {
    if (overlayClosers.get(id) === close) overlayClosers.delete(id);
  };
}

export function closeRegisteredOverlay(id: OverlayId | null | undefined): boolean {
  if (!id) return false;
  const close = overlayClosers.get(id);
  if (!close) return false;
  close();
  return true;
}

export function currentHistoryState(): KshanHistoryState | null {
  if (typeof window === "undefined") return null;
  return isKshanHistoryState(window.history.state) ? window.history.state : null;
}

function writeHistory(mode: "push" | "replace", state: KshanHistoryState): void {
  if (typeof window === "undefined") return;
  const href = hrefForState(state, window.location.href);
  if (mode === "push") window.history.pushState(state, "", href);
  else window.history.replaceState(state, "", href);
}

export function replaceNav(state: KshanHistoryState): void {
  writeHistory("replace", state);
}

export function pushNav(state: KshanHistoryState): void {
  writeHistory("push", state);
}

export function seedAppHistory(search: string): KshanHistoryState {
  const plan = seedHistoryPlan(search);
  const first = plan[0] ?? todayState();
  replaceNav(first);
  for (const step of plan.slice(1)) pushNav(step);
  return plan[plan.length - 1] ?? first;
}

export function goBackOr(fallback: () => void): void {
  if (typeof window === "undefined") {
    fallback();
    return;
  }
  const state = currentHistoryState();
  if (state && (state.view !== "today" || state.overlay || state.verseId)) {
    window.history.back();
    return;
  }
  fallback();
}
