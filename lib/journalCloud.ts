import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adoptCloud,
  entryFromRow,
  entryToRow,
  mergeAccountEntries,
  reconcileEntries,
  type JournalRow,
} from "./journalSync";
import {
  clearPendingDeletes,
  clearPendingSync,
  clearStoredEntries,
  loadEntries,
  loadUserEntries,
  markPendingSync,
  readPendingDeletes,
  readPendingSync,
  removeEntriesByIds,
  saveUserEntries,
  type PendingSync,
} from "./storage";
import type { Entry } from "./types";

const TABLE = "journal_entries";

export async function fetchCloudEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const { data, error } = await client.from(TABLE).select("*").eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw new Error("Could not reach the journal");
  const rows = Array.isArray(data) ? data : [];
  const entries: Entry[] = [];
  for (const row of rows) {
    const entry = entryFromRow(row, userId);
    if (entry) entries.push(entry);
  }
  return entries;
}

export async function upsertCloudEntries(client: SupabaseClient, userId: string, entries: Entry[]): Promise<void> {
  if (entries.length === 0) return;
  const rows: JournalRow[] = entries.map((entry) => entryToRow(entry, userId));
  const { error } = await client.from(TABLE).upsert(rows, { onConflict: "user_id,id" });
  if (error) throw new Error("Could not save the journal");
}

export async function deleteCloudEntries(client: SupabaseClient, userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await client.from(TABLE).delete().eq("user_id", userId).in("id", ids);
  if (error) throw new Error("Could not update the journal");
}

export async function deleteAllCloudEntries(client: SupabaseClient, userId: string): Promise<void> {
  const { error } = await client.from(TABLE).delete().eq("user_id", userId);
  if (error) throw new Error("Could not clear the journal");
}

async function flushPendingDeletes(client: SupabaseClient, userId: string): Promise<string[]> {
  const ids = readPendingDeletes(userId);
  if (ids.length === 0) return [];
  await deleteCloudEntries(client, userId, ids);
  clearPendingDeletes(userId);
  return ids;
}

export async function openAccountJournal(client: SupabaseClient, userId: string): Promise<{ entries: Entry[]; offline: boolean }> {
  const doomed = readPendingDeletes(userId);
  const anonymous = removeEntriesByIds(loadEntries(), doomed);
  const cached = removeEntriesByIds(loadUserEntries(userId), doomed);
  const pending = readPendingSync(userId);
  try {
    if (pending === "clear") {
      await withTimeout(deleteAllCloudEntries(client, userId), 8000);
      clearPendingSync(userId);
      clearPendingDeletes(userId);
      clearStoredEntries();
      saveUserEntries(userId, []);
      return { entries: [], offline: false };
    }
    await withTimeout(flushPendingDeletes(client, userId), 8000);
    const cloud = removeEntriesByIds(await withTimeout(fetchCloudEntries(client, userId), 8000), doomed);
    const plan = pending === "sync"
      ? reconcileEntries(cloud, mergeAccountEntries(cached, anonymous))
      : adoptCloud(cloud, anonymous);
    if (plan.upload.length > 0) await withTimeout(upsertCloudEntries(client, userId, plan.upload), 8000);
    clearPendingSync(userId);
    if (anonymous.length > 0) clearStoredEntries();
    saveUserEntries(userId, plan.entries);
    return { entries: plan.entries, offline: false };
  } catch {
    const local = mergeAccountEntries(cached, anonymous);
    if (local.length > 0) saveUserEntries(userId, local);
    return { entries: local, offline: true };
  }
}

export async function pushPendingJournal(client: SupabaseClient, userId: string, entries: Entry[], pending: PendingSync): Promise<void> {
  if (pending === "clear") {
    await deleteAllCloudEntries(client, userId);
    clearPendingDeletes(userId);
    return;
  }
  const doomed = await flushPendingDeletes(client, userId);
  const kept = removeEntriesByIds(entries, doomed);
  const cloud = removeEntriesByIds(await fetchCloudEntries(client, userId), doomed);
  const plan = reconcileEntries(cloud, kept);
  if (plan.upload.length > 0) await upsertCloudEntries(client, userId, plan.upload);
}

export async function refreshAccountJournal(client: SupabaseClient, userId: string, visible: Entry[]): Promise<Entry[]> {
  const pending = readPendingSync(userId);
  if (pending === "clear") {
    await deleteAllCloudEntries(client, userId);
    clearPendingSync(userId);
    clearPendingDeletes(userId);
    saveUserEntries(userId, []);
    return [];
  }
  const doomed = readPendingDeletes(userId);
  await flushPendingDeletes(client, userId);
  const cloud = removeEntriesByIds(await fetchCloudEntries(client, userId), doomed);
  const localVisible = removeEntriesByIds(visible, doomed);
  const local = pending === "sync" ? mergeAccountEntries(removeEntriesByIds(loadUserEntries(userId), doomed), localVisible) : localVisible;
  const plan = pending === "sync" ? reconcileEntries(cloud, local) : adoptCloud(cloud, local);
  if (plan.upload.length > 0) await upsertCloudEntries(client, userId, plan.upload);
  if (pending === "sync") clearPendingSync(userId);
  saveUserEntries(userId, plan.entries);
  return plan.entries;
}

export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("cloud request failed"));
      },
    );
  });
}

export function markOfflineEdit(userId: string, clearAll: boolean): void {
  markPendingSync(userId, clearAll ? "clear" : "sync");
}
