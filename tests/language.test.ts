import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERRED_LANGUAGE,
  LANGUAGE_CHOSEN_KEY,
  PREFERRED_LANGUAGE_KEY,
  hasChosenLanguage,
  looksLikeEnglish,
  needsEnglishMatch,
  parsePreferredLanguage,
  preferredLanguageFromMetadata,
  readPreferredLanguage,
  savePreferredLanguage,
  type LanguageStore,
} from "@/lib/language";
import { classifyAudioMime, pickRecorderMimeType, validateAudioUpload } from "@/lib/audio";
import { detectBrowserFamily, detectInAppBrowser, detectOsFamily } from "@/lib/browser";

function memory(initial?: Record<string, string>): LanguageStore & { dump(): Record<string, string> } {
  const values = { ...initial };
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
    dump: () => ({ ...values }),
  };
}

describe("preferred language storage", () => {
  it("defaults to English and persists a supported choice", () => {
    const store = memory();
    expect(readPreferredLanguage(store)).toBe(DEFAULT_PREFERRED_LANGUAGE);
    expect(hasChosenLanguage(store)).toBe(false);
    expect(savePreferredLanguage("hi", store)).toBe("hi");
    expect(readPreferredLanguage(store)).toBe("hi");
    expect(hasChosenLanguage(store)).toBe(true);
    expect(store.dump()[PREFERRED_LANGUAGE_KEY]).toBe("hi");
    expect(store.dump()[LANGUAGE_CHOSEN_KEY]).toBe("1");
  });

  it("rejects unknown codes and reads language from account metadata", () => {
    expect(parsePreferredLanguage("fr")).toBeNull();
    expect(parsePreferredLanguage(" TA ")).toBe("ta");
    expect(preferredLanguageFromMetadata({ preferred_language: "mr" })).toBe("mr");
    expect(preferredLanguageFromMetadata({ preferred_language: "english" })).toBeNull();
    const poisoned = memory({ [PREFERRED_LANGUAGE_KEY]: "xx", [LANGUAGE_CHOSEN_KEY]: "1" });
    expect(readPreferredLanguage(poisoned)).toBe("en");
    expect(hasChosenLanguage(poisoned)).toBe(false);
  });

  it("treats Indic scripts and mixed language tags as needing an English match", () => {
    expect(needsEnglishMatch("आज परीक्षा है और मैं घबराया हुआ हूँ")).toBe(true);
    expect(needsEnglishMatch("I am anxious about the exam")).toBe(false);
    expect(needsEnglishMatch("aaj exam hai", ["hi", "en"])).toBe(true);
    expect(looksLikeEnglish("The evening walk was quiet.")).toBe(true);
  });
});

describe("audio mime handling", () => {
  it("accepts Chrome webm and Safari mp4, including codec suffixes", () => {
    expect(classifyAudioMime("audio/webm;codecs=opus")?.extension).toBe("webm");
    expect(classifyAudioMime("audio/mp4")?.openaiType).toBe("audio/mp4");
    expect(classifyAudioMime("audio/aac")?.openaiType).toBe("audio/mp4");
    expect(classifyAudioMime("audio/ogg;codecs=opus")?.extension).toBe("ogg");
    expect(classifyAudioMime("text/plain")).toBeNull();
    expect(validateAudioUpload({ mimeType: "audio/webm", byteLength: 1200 }).ok).toBe(true);
    expect(validateAudioUpload({ mimeType: "application/json", byteLength: 1200 })).toEqual({ ok: false, reason: "mime" });
    expect(validateAudioUpload({ mimeType: "audio/webm", byteLength: 12 })).toEqual({ ok: false, reason: "empty" });
  });

  it("picks the first MediaRecorder type the browser supports", () => {
    expect(pickRecorderMimeType((type) => type === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecorderMimeType((type) => type.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(pickRecorderMimeType(() => false)).toBe("");
  });
});

describe("in-app browser detection", () => {
  it("recognises WhatsApp, Instagram, and ordinary Chrome or Safari", () => {
    expect(detectInAppBrowser("Mozilla/5.0 WhatsApp/2.24")).toBe("whatsapp");
    expect(detectInAppBrowser("Mozilla/5.0 Instagram 300.0")).toBe("instagram");
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0")).toBeNull();
    expect(detectOsFamily("Mozilla/5.0 (Linux; Android 14; Pixel)")).toBe("android");
    expect(detectOsFamily("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("ios");
    expect(detectBrowserFamily("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1")).toBe("safari");
    expect(detectBrowserFamily("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36")).toBe("chrome");
  });
});
