import { requirePaidAccess } from "@/lib/entitlement";
import {
  authenticateJournalRequest,
  deleteEncryptedJournal,
  readEncryptedJournal,
  writeEncryptedJournal,
} from "@/lib/journalServer";
import { canonicalEntry } from "@/lib/journalSync";
import type { Entry } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

function readEntries(value: unknown): Entry[] {
  if (!Array.isArray(value)) return [];
  const entries: Entry[] = [];
  for (const item of value) {
    const entry = canonicalEntry(item as Entry);
    if (entry) entries.push(entry);
  }
  return entries;
}

function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || ids.includes(id)) continue;
    ids.push(id);
  }
  return ids;
}

export async function GET(request: Request) {
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  try {
    const entries = await readEncryptedJournal(auth.client, auth.user.id);
    return Response.json({ entries });
  } catch {
    return jsonError("unavailable", 503);
  }
}

export async function POST(request: Request) {
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  const access = await requirePaidAccess(request);
  if (!access.ok) return jsonError(access.error, access.status);
  let body: { entries?: unknown };
  try {
    body = (await request.json()) as { entries?: unknown };
  } catch {
    return jsonError("bad_json", 400);
  }
  const entries = readEntries(body.entries);
  try {
    await writeEncryptedJournal(auth.client, auth.user.id, entries);
    return Response.json({ ok: true, count: entries.length });
  } catch {
    return jsonError("unavailable", 503);
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  let body: { ids?: unknown; all?: unknown } = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text) as { ids?: unknown; all?: unknown };
  } catch {
    return jsonError("bad_json", 400);
  }
  try {
    if (body.all === true) {
      await deleteEncryptedJournal(auth.client, auth.user.id, "all");
      return Response.json({ ok: true });
    }
    const ids = readIds(body.ids);
    if (ids.length === 0) return jsonError("bad_request", 400);
    await deleteEncryptedJournal(auth.client, auth.user.id, ids);
    return Response.json({ ok: true });
  } catch {
    return jsonError("unavailable", 503);
  }
}
