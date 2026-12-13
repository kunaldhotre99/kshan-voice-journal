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
  clearPendingSync,
  clearStoredEntries,
  loadEntries,
  loadUserEntries,
  markPendingSync,
  readPendingSync,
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

export async function openAccountJournal(client: SupabaseClient, userId: string): Promise<{ entries: Entry[]; offline: boolean }> {
  const anonymous = loadEntries();
  const cached = loadUserEntries(userId);
  const pending = readPendingSync(userId);
  try {
    if (pending === "clear") {
      await withTimeout(deleteAllCloudEntries(client, userId), 8000);
      clearPendingSync(userId);
      clearStoredEntries();
      saveUserEntries(userId, []);
      return { entries: [], offline: false };
    }
    const cloud = await withTimeout(fetchCloudEntries(client, userId), 8000);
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
    return;
  }
  const cloud = await fetchCloudEntries(client, userId);
  const plan = reconcileEntries(cloud, entries);
  if (plan.upload.length > 0) await upsertCloudEntries(client, userId, plan.upload);
}

export async function refreshAccountJournal(client: SupabaseClient, userId: string, visible: Entry[]): Promise<Entry[]> {
  const pending = readPendingSync(userId);
  if (pending === "clear") {
    await deleteAllCloudEntries(client, userId);
    clearPendingSync(userId);
    saveUserEntries(userId, []);
    return [];
  }
  const cloud = await fetchCloudEntries(client, userId);
  const local = pending === "sync" ? mergeAccountEntries(loadUserEntries(userId), visible) : visible;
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
