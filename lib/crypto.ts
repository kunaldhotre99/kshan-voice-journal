import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { AlternateVerse, WidgetClusterItem } from "./types";
import type { JournalRow } from "./journalSync";

export const ENCRYPTION_PREFIX = "enc:v1:";

export function parseJournalEncryptionKey(raw: string | undefined | null): Buffer | null {
  const value = raw?.trim() ?? "";
  if (!value) return null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, "hex");
  try {
    const decoded = Buffer.from(value, "base64");
    if (decoded.length === 32) return decoded;
  } catch {
    return null;
  }
  return null;
}

export function journalEncryptionState(env: Record<string, string | undefined> = process.env): {
  key: Buffer | null;
  configured: boolean;
  invalid: boolean;
} {
  const raw = env.JOURNAL_ENCRYPTION_KEY?.trim() ?? "";
  if (!raw) return { key: null, configured: false, invalid: false };
  const key = parseJournalEncryptionKey(raw);
  if (!key) return { key: null, configured: true, invalid: true };
  return { key, configured: true, invalid: false };
}

export function isEncryptedValue(value: string): boolean {
  return value.startsWith(ENCRYPTION_PREFIX);
}

export function encryptJournalText(plain: string, key: Buffer): string {
  if (isEncryptedValue(plain)) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTION_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptJournalText(value: string, key: Buffer | null): string {
  if (!isEncryptedValue(value)) return value;
  if (!key) throw new Error("missing_encryption_key");
  const payload = value.slice(ENCRYPTION_PREFIX.length);
  const parts = payload.split(":");
  if (parts.length !== 3) throw new Error("bad_ciphertext");
  const iv = Buffer.from(parts[0] ?? "", "base64");
  const tag = Buffer.from(parts[1] ?? "", "base64");
  const data = Buffer.from(parts[2] ?? "", "base64");
  if (iv.length !== 12 || tag.length !== 16 || data.length === 0) throw new Error("bad_ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

function mapText(value: unknown, map: (text: string) => string): unknown {
  if (typeof value !== "string" || !value) return value;
  return map(value);
}

function mapAlternate(value: unknown, map: (text: string) => string): unknown {
  if (!value || typeof value !== "object") return value;
  const record = { ...(value as Record<string, unknown>) };
  record.explanation = mapText(record.explanation, map);
  record.takeaway = mapText(record.takeaway, map);
  if (typeof record.verseTranslation === "string") record.verseTranslation = map(record.verseTranslation);
  return record;
}

function mapClusterItem(value: unknown, map: (text: string) => string): unknown {
  if (!value || typeof value !== "object") return value;
  const record = { ...(value as Record<string, unknown>) };
  record.meaning = mapText(record.meaning, map);
  record.takeaway = mapText(record.takeaway, map);
  if (typeof record.match === "string") record.match = map(record.match);
  if (typeof record.verseTranslation === "string") record.verseTranslation = map(record.verseTranslation);
  return record;
}

function mapRowText(row: JournalRow, map: (text: string) => string): JournalRow {
  return {
    ...row,
    body: map(row.body),
    explanation: map(row.explanation),
    takeaway: map(row.takeaway),
    alternates: (Array.isArray(row.alternates) ? row.alternates : []).map((item) => mapAlternate(item, map) as AlternateVerse),
    widget_cluster: (Array.isArray(row.widget_cluster) ? row.widget_cluster : []).map(
      (item) => mapClusterItem(item, map) as WidgetClusterItem,
    ),
  };
}

export function encryptJournalRow(row: JournalRow, key: Buffer | null): JournalRow {
  if (!key) return row;
  return mapRowText(row, (text) => encryptJournalText(text, key));
}

export function decryptJournalRow(row: JournalRow, key: Buffer | null): JournalRow {
  return mapRowText(row, (text) => decryptJournalText(text, key));
}

export function rowLooksEncrypted(row: { body?: unknown; explanation?: unknown; takeaway?: unknown }): boolean {
  return [row.body, row.explanation, row.takeaway].some((value) => typeof value === "string" && isEncryptedValue(value));
}
