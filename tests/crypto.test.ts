import { describe, expect, it } from "vitest";
import {
  decryptJournalRow,
  decryptJournalText,
  encryptJournalRow,
  encryptJournalText,
  isEncryptedValue,
  parseJournalEncryptionKey,
} from "@/lib/crypto";
import { entryFromRow, entryToRow } from "@/lib/journalSync";
import type { Entry } from "@/lib/types";

const KEY_HEX = "11".repeat(32);
const KEY = parseJournalEncryptionKey(KEY_HEX)!;
const USER = "11111111-1111-4111-8111-111111111111";

function entry(): Entry {
  return {
    id: "m-1",
    createdAt: "2026-12-01T10:00:00.000Z",
    text: "The evening walk was quiet and good.",
    source: "text",
    mood: "Grateful",
    moodSource: "auto",
    verseId: "2.47",
    explanation: "A short note for the walk.",
    takeaway: "Keep the walk.",
    themes: ["gratitude"],
    matchingText: "The evening walk was quiet and good.",
    verseTranslation: "You have a right to the work.",
    reflectionSource: "local",
    alternates: [{
      verseId: "2.48",
      explanation: "Another note.",
      takeaway: "Stay even.",
      themes: ["equanimity"],
      verseTranslation: "Stay even in success and failure.",
    }],
    widgetCluster: [{ verseId: "2.47", meaning: "You may work.", takeaway: "Keep the walk." }],
  };
}

describe("journal encryption", () => {
  it("accepts a 32-byte key as hex or base64", () => {
    expect(parseJournalEncryptionKey(KEY_HEX)?.length).toBe(32);
    expect(parseJournalEncryptionKey(KEY.toString("base64"))?.equals(KEY)).toBe(true);
    expect(parseJournalEncryptionKey("short")).toBeNull();
    expect(parseJournalEncryptionKey("")).toBeNull();
  });

  it("round-trips AES-256-GCM text and rejects tampering", () => {
    const cipher = encryptJournalText("a private minute", KEY);
    expect(cipher.startsWith("enc:v1:")).toBe(true);
    expect(decryptJournalText(cipher, KEY)).toBe("a private minute");
    const tampered = `${cipher.slice(0, -2)}aa`;
    expect(() => decryptJournalText(tampered, KEY)).toThrow();
  });

  it("passes legacy plaintext through and encrypts sensitive journal fields", () => {
    expect(decryptJournalText("plain older row", KEY)).toBe("plain older row");
    const row = entryToRow(entry(), USER);
    const encrypted = encryptJournalRow(row, KEY);
    expect(isEncryptedValue(encrypted.body)).toBe(true);
    expect(isEncryptedValue(encrypted.explanation)).toBe(true);
    expect(isEncryptedValue(encrypted.takeaway)).toBe(true);
    expect(encrypted.verse_id).toBe("2.47");
    expect(encrypted.mood).toBe("Grateful");
    expect(encrypted.id).toBe("m-1");
    expect(JSON.stringify(encrypted)).not.toContain("evening walk");
    const decrypted = decryptJournalRow(encrypted, KEY);
    expect(entryFromRow(decrypted, USER)?.text).toBe(entry().text);
    expect(entryFromRow(decryptJournalRow(row, KEY), USER)?.explanation).toBe(entry().explanation);
    expect(encryptJournalRow(row, null).body).toBe(row.body);
  });
});
