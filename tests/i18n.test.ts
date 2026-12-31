import { describe, expect, it } from "vitest";
import { COPY_KEYS, LATIN_OK_KEYS, MESSAGES, copyFor } from "@/lib/i18n";
import { PREFERRED_LANGUAGES } from "@/lib/language";
import { textUsesNativeScript } from "@/lib/guard";

const ALLOWED_LATIN = /\b(Kshan|KSHAN|Safari|Chrome|WhatsApp|Google|Pro|Plus|iOS|Android)\b/g;

function leftoverLatin(text: string): string {
  return text
    .replace(ALLOWED_LATIN, " ")
    .replace(/you@example.com/g, " ")
    .replace(/\$1\.99/g, " ")
    .replace(/₹99/g, " ")
    .replace(/\{[a-z]+\}/gi, " ")
    .replace(/[0-9$:/.,·…'"!?()\-]/g, " ");
}

describe("app localization dictionary", () => {
  it("covers every key in all six languages", () => {
    const englishKeys = Object.keys(MESSAGES.en).sort();
    expect([...COPY_KEYS].sort()).toEqual(englishKeys);
    for (const language of PREFERRED_LANGUAGES) {
      const copy = copyFor(language);
      expect(Object.keys(copy).sort()).toEqual(englishKeys);
      for (const key of COPY_KEYS) {
        expect(copy[key].trim().length, `${language}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("includes the new trust and safety notes in every language", () => {
    for (const language of PREFERRED_LANGUAGES) {
      const copy = copyFor(language);
      expect(copy.boundaryNote.length).toBeGreaterThan(20);
      expect(copy.boundaryFooter.length).toBeGreaterThan(12);
      expect(copy.privacyBody.length).toBeGreaterThan(20);
      expect(copy.supportTitle.length).toBeGreaterThan(8);
      expect(copy.supportBody.length).toBeGreaterThan(20);
      expect(copy.supportDirectory.length).toBeGreaterThan(8);
      expect(copy.supportEmergency).toContain("{number}");
      expect(copy.supportEmergencyFallback.length).toBeGreaterThan(12);
      expect(copy.termsLink.length).toBeGreaterThan(4);
      expect(copy.privacyLink.length).toBeGreaterThan(4);
      expect(copy.previousVerse.length).toBeGreaterThan(4);
      expect(copy.followingVerse.length).toBeGreaterThan(4);
      expect(copy.theme.length).toBeGreaterThan(2);
      expect(copy.themeLight.length).toBeGreaterThan(2);
      expect(copy.themeDark.length).toBeGreaterThan(2);
      expect(copy.themeSystem.length).toBeGreaterThan(2);
      expect(copy.themeCardBody.length).toBeGreaterThan(8);
      expect(copy.boundaryNote).not.toMatch(/[—–]/);
      expect(copy.privacyBody).not.toMatch(/[—–]/);
      expect(copy.supportBody).not.toMatch(/[—–]/);
    }
  });

  it("keeps non-English copy in native script and free of long dashes", () => {
    for (const language of PREFERRED_LANGUAGES) {
      const copy = copyFor(language);
      for (const key of COPY_KEYS) {
        const value = copy[key];
        expect(value, `${language}.${key}`).not.toMatch(/[—–]/);
        if (language === "en" || LATIN_OK_KEYS.has(key)) continue;
        const stripped = leftoverLatin(value);
        if (!/\p{L}/u.test(stripped)) continue;
        expect(textUsesNativeScript(stripped, language), `${language}.${key}: ${value}`).toBe(true);
        expect(stripped, `${language}.${key}`).not.toMatch(/[A-Za-z]{3,}/);
      }
    }
  });

  it("keeps bottom tab labels as everyday phonetic English in each script", () => {
    expect(copyFor("en").tabToday).toBe("Today");
    expect(copyFor("en").tabTrends).toBe("Trends");
    expect(copyFor("en").tabGita).toBe("Gita");
    expect(copyFor("en").tabWidget).toBe("Widget");
    expect(copyFor("en").tabProfile).toBe("Profile");
    for (const language of ["hi", "mr"] as const) {
      const copy = copyFor(language);
      expect(copy.tabToday).toBe("टुडे");
      expect(copy.tabTrends).toBe("ट्रेंड्स");
      expect(copy.tabGita).toBe("गीता");
      expect(copy.tabWidget).toBe("विजेट");
      expect(copy.tabProfile).toBe("प्रोफाइल");
    }
    expect(copyFor("kn").tabToday).toBe("ಟುಡೇ");
    expect(copyFor("kn").tabTrends).toBe("ಟ್ರೆಂಡ್ಸ್");
    expect(copyFor("kn").tabProfile).toBe("ಪ್ರೊಫೈಲ್");
    expect(copyFor("gu").tabToday).toBe("ટુડે");
    expect(copyFor("gu").tabProfile).toBe("પ્રોફાઇલ");
    expect(copyFor("ta").tabToday).toBe("டுடே");
    expect(copyFor("ta").tabProfile).toBe("புரொஃபைல்");
  });
});
