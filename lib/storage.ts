import type { Entry } from "./types";

export const ANONYMOUS_ENTRIES_KEY = "kshan.entries.v1";

export type EntryStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function userEntriesKey(userId: string): string {
  return `kshan.entries.v1.${safeUserId(userId)}`;
}

export function pendingSyncKey(userId: string): string {
  return `kshan.pending.v1.${safeUserId(userId)}`;
}

function safeUserId(userId: string): string {
  return userId.replace(/[^a-zA-Z0-9-]/g, "");
}

function browserStore(): EntryStore | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function readEntryList(raw: string | null): Entry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Entry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry && typeof entry.id === "string" && typeof entry.verseId === "string" && typeof entry.text === "string");
  } catch {
    return [];
  }
}

export function loadEntries(): Entry[] {
  const store = browserStore();
  if (!store) return [];
  return readEntryList(store.getItem(ANONYMOUS_ENTRIES_KEY));
}

export function loadUserEntries(userId: string): Entry[] {
  const store = browserStore();
  if (!store) return [];
  return readEntryList(store.getItem(userEntriesKey(userId)));
}

export function saveEntries(entries: Entry[]): void {
  browserStore()?.setItem(ANONYMOUS_ENTRIES_KEY, JSON.stringify(entries));
}

export function saveUserEntries(userId: string, entries: Entry[]): void {
  browserStore()?.setItem(userEntriesKey(userId), JSON.stringify(entries));
}

export function clearStoredEntries(): void {
  browserStore()?.removeItem(ANONYMOUS_ENTRIES_KEY);
}

export type PendingSync = "sync" | "clear";

export function readPendingSync(userId: string): PendingSync | null {
  const store = browserStore();
  if (!store) return null;
  return pendingFrom(store.getItem(pendingSyncKey(userId)));
}

export function markPendingSync(userId: string, kind: PendingSync): void {
  browserStore()?.setItem(pendingSyncKey(userId), kind);
}

export function clearPendingSync(userId: string): void {
  browserStore()?.removeItem(pendingSyncKey(userId));
}

export function pendingFrom(raw: string | null): PendingSync | null {
  if (raw === "sync" || raw === "clear") return raw;
  return null;
}

/** Removes this phone's copy of a person's journal. The account in Postgres is unchanged. */
export function forgetAccountCache(store: { removeItem(key: string): void }, userId: string): void {
  store.removeItem(ANONYMOUS_ENTRIES_KEY);
  store.removeItem(userEntriesKey(userId));
  store.removeItem(pendingSyncKey(userId));
}

export function clearAccountCache(userId: string): void {
  const store = browserStore();
  if (!store) return;
  forgetAccountCache(store, userId);
}
