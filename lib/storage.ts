import { entryMoods, withMoods } from "./mood";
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

export function pendingDeletesKey(userId: string): string {
  return `kshan.pendingDeletes.v1.${safeUserId(userId)}`;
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
    return parsed
      .filter((entry) => entry && typeof entry.id === "string" && typeof entry.verseId === "string" && typeof entry.text === "string")
      .map((entry) => {
        const next = withMoods(entry, entryMoods(entry));
        const matchingText = typeof entry.matchingText === "string" ? entry.matchingText.trim() : "";
        if (!matchingText) {
          const { matchingText: _dropped, ...rest } = next;
          return rest;
        }
        return { ...next, matchingText };
      });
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

export function readIdList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const ids: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const id = item.trim();
      if (!id || ids.includes(id)) continue;
      ids.push(id);
    }
    return ids;
  } catch {
    return [];
  }
}

export function readPendingDeletes(userId: string): string[] {
  const store = browserStore();
  if (!store) return [];
  return readIdList(store.getItem(pendingDeletesKey(userId)));
}

export function writePendingDeletes(store: EntryStore, userId: string, ids: readonly string[]): void {
  const unique = readIdList(JSON.stringify(ids));
  if (unique.length === 0) store.removeItem(pendingDeletesKey(userId));
  else store.setItem(pendingDeletesKey(userId), JSON.stringify(unique));
}

export function addPendingDeletes(userId: string, ids: readonly string[]): void {
  const store = browserStore();
  if (!store || ids.length === 0) return;
  writePendingDeletes(store, userId, [...readPendingDeletes(userId), ...ids]);
}

export function clearPendingDeletes(userId: string, ids?: readonly string[]): void {
  const store = browserStore();
  if (!store) return;
  if (!ids) {
    store.removeItem(pendingDeletesKey(userId));
    return;
  }
  const drop = new Set(ids);
  writePendingDeletes(store, userId, readPendingDeletes(userId).filter((id) => !drop.has(id)));
}

export function removeEntriesByIds(entries: readonly Entry[], ids: readonly string[]): Entry[] {
  if (ids.length === 0) return [...entries];
  const drop = new Set(ids);
  return entries.filter((entry) => !drop.has(entry.id));
}

export function deleteEntriesFromStore(store: EntryStore, key: string, ids: readonly string[]): Entry[] {
  const next = removeEntriesByIds(readEntryList(store.getItem(key)), ids);
  store.setItem(key, JSON.stringify(next));
  return next;
}

/** Removes this phone's copy of a person's journal. The account in Postgres is unchanged. */
export function forgetAccountCache(store: { removeItem(key: string): void }, userId: string): void {
  store.removeItem(ANONYMOUS_ENTRIES_KEY);
  store.removeItem(userEntriesKey(userId));
  store.removeItem(pendingSyncKey(userId));
  store.removeItem(pendingDeletesKey(userId));
}

export function clearAccountCache(userId: string): void {
  const store = browserStore();
  if (!store) return;
  forgetAccountCache(store, userId);
}
