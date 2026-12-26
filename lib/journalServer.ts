import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { decryptJournalRow, encryptJournalRow, journalEncryptionState, rowLooksEncrypted } from "./crypto";
import { entryFromRow, entryToRow, type JournalRow } from "./journalSync";
import { readSupabasePublicConfig } from "./supabase";
import type { Entry } from "./types";

const TABLE = "journal_entries";

export function readBearerToken(request: { headers: { get(name: string): string | null } }): string | null {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? "";
  return token || null;
}

export function createUserScopedClient(accessToken: string): SupabaseClient | null {
  const config = readSupabasePublicConfig({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!config) return null;
  return createClient(config.url, config.anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function authenticateJournalRequest(request: Request): Promise<
  | { ok: true; user: User; client: SupabaseClient; token: string }
  | { ok: false; status: number; error: string }
> {
  const token = readBearerToken(request);
  if (!token) return { ok: false, status: 401, error: "unauthorized" };
  const client = createUserScopedClient(token);
  if (!client) return { ok: false, status: 503, error: "unconfigured" };
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { ok: false, status: 401, error: "unauthorized" };
  return { ok: true, user: data.user, client, token };
}

function asJournalRow(value: unknown): JournalRow | null {
  if (!value || typeof value !== "object") return null;
  return value as JournalRow;
}

export async function readEncryptedJournal(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const encryption = journalEncryptionState();
  if (encryption.invalid) throw new Error("invalid_encryption_key");
  const { data, error } = await client.from(TABLE).select("*").eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw new Error("Could not reach the journal");
  const rows = Array.isArray(data) ? data : [];
  const entries: Entry[] = [];
  for (const raw of rows) {
    const row = asJournalRow(raw);
    if (!row) continue;
    if (rowLooksEncrypted(row) && !encryption.key) throw new Error("missing_encryption_key");
    const plain = decryptJournalRow(row, encryption.key);
    const entry = entryFromRow(plain, userId);
    if (entry) entries.push(entry);
  }
  return entries;
}

export async function writeEncryptedJournal(client: SupabaseClient, userId: string, entries: Entry[]): Promise<void> {
  if (entries.length === 0) return;
  const encryption = journalEncryptionState();
  if (encryption.invalid) throw new Error("invalid_encryption_key");
  const rows = entries.map((entry) => encryptJournalRow(entryToRow(entry, userId), encryption.key));
  const { error } = await client.from(TABLE).upsert(rows, { onConflict: "user_id,id" });
  if (error) throw new Error("Could not save the journal");
}

export async function deleteEncryptedJournal(client: SupabaseClient, userId: string, ids: string[] | "all"): Promise<void> {
  const query = client.from(TABLE).delete().eq("user_id", userId);
  const { error } = ids === "all" ? await query : await query.in("id", ids);
  if (error) throw new Error("Could not update the journal");
}
