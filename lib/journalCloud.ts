import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adoptCloud,
  canonicalEntry,
  mergeAccountEntries,
  reconcileEntries,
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

async function journalAuthHeaders(client: SupabaseClient): Promise<HeadersInit> {
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token?.trim() ?? "";
  if (!token) throw new Error("Could not reach the journal");
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function journalRequest(client: SupabaseClient, init: RequestInit): Promise<Response> {
  const headers = await journalAuthHeaders(client);
  const response = await fetch("/api/journal", { ...init, headers });
  if (!response.ok) throw new Error("Could not reach the journal");
  return response;
}

export async function fetchCloudEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const response = await journalRequest(client, { method: "GET" });
  const payload = (await response.json()) as { entries?: unknown };
  const rows = Array.isArray(payload.entries) ? payload.entries : [];
  const entries: Entry[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const entry = canonicalEntry(row as Entry);
    if (entry) entries.push(entry);
  }
  void userId;
  return entries;
}

export async function upsertCloudEntries(client: SupabaseClient, userId: string, entries: Entry[]): Promise<void> {
  if (entries.length === 0) return;
  void userId;
  await journalRequest(client, { method: "POST", body: JSON.stringify({ entries }) });
}

export async function deleteCloudEntries(client: SupabaseClient, userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  void userId;
  await journalRequest(client, { method: "DELETE", body: JSON.stringify({ ids }) });
}

export async function deleteAllCloudEntries(client: SupabaseClient, userId: string): Promise<void> {
  void userId;
  await journalRequest(client, { method: "DELETE", body: JSON.stringify({ all: true }) });
}

async function flushPendingDeletes(client: SupabaseClient, userId: string): Promise<string[]> {
  const ids = readPendingDeletes(userId);
  if (ids.length === 0) return [];
  await deleteCloudEntries(client, userId, ids);
  clearPendingDeletes(userId);
  return ids;
}

export async function openAccountJournal(
  client: SupabaseClient,
  userId: string,
  options: { syncWrites?: boolean } = {},
): Promise<{ entries: Entry[]; offline: boolean }> {
  const syncWrites = options.syncWrites !== false;
  const doomed = readPendingDeletes(userId);
  const anonymous = removeEntriesByIds(loadEntries(), doomed);
  const cached = removeEntriesByIds(loadUserEntries(userId), doomed);
  const pending = readPendingSync(userId);
  try {
    if (pending === "clear" && syncWrites) {
      await withTimeout(deleteAllCloudEntries(client, userId), 8000);
      clearPendingSync(userId);
      clearPendingDeletes(userId);
      clearStoredEntries();
      saveUserEntries(userId, []);
      return { entries: [], offline: false };
    }
    if (syncWrites) await withTimeout(flushPendingDeletes(client, userId), 8000);
    const cloud = removeEntriesByIds(await withTimeout(fetchCloudEntries(client, userId), 8000), doomed);
    const plan = pending === "sync"
      ? reconcileEntries(cloud, mergeAccountEntries(cached, anonymous))
      : adoptCloud(cloud, anonymous);
    if (syncWrites && plan.upload.length > 0) await withTimeout(upsertCloudEntries(client, userId, plan.upload), 8000);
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

export async function refreshAccountJournal(
  client: SupabaseClient,
  userId: string,
  visible: Entry[],
  options: { syncWrites?: boolean } = {},
): Promise<Entry[]> {
  const syncWrites = options.syncWrites !== false;
  const pending = readPendingSync(userId);
  if (pending === "clear" && syncWrites) {
    await deleteAllCloudEntries(client, userId);
    clearPendingSync(userId);
    clearPendingDeletes(userId);
    saveUserEntries(userId, []);
    return [];
  }
  const doomed = readPendingDeletes(userId);
  if (syncWrites) await flushPendingDeletes(client, userId);
  const cloud = removeEntriesByIds(await fetchCloudEntries(client, userId), doomed);
  const localVisible = removeEntriesByIds(visible, doomed);
  const local = pending === "sync" ? mergeAccountEntries(removeEntriesByIds(loadUserEntries(userId), doomed), localVisible) : localVisible;
  const plan = pending === "sync" ? reconcileEntries(cloud, local) : adoptCloud(cloud, local);
  if (syncWrites && plan.upload.length > 0) await upsertCloudEntries(client, userId, plan.upload);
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
