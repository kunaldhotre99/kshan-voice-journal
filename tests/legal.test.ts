import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL, LEGAL_UPDATED, legalFor, legalPlainText } from "@/lib/legal";
import { PREFERRED_LANGUAGES } from "@/lib/language";

describe("terms and privacy copy", () => {
  it("covers all six languages with the facts the app actually follows", () => {
    for (const language of PREFERRED_LANGUAGES) {
      const copy = legalFor(language);
      const terms = legalPlainText(copy.terms);
      const privacy = legalPlainText(copy.privacy);
      expect(copy.terms.updated).toBeTruthy();
      expect(copy.privacy.updated).toBeTruthy();
      expect(terms).toMatch(/Kunal Dhotre|कुणाल धोत्रे|ಕುಣಾಲ್ ಧೋತ್ರೆ|કુણાલ ધોત્રે|குணால் தோத்ரே/);
      expect(privacy).toMatch(/Kunal Dhotre|कुणाल धोत्रे|ಕುಣಾಲ್ ಧೋತ್ರೆ|કુણાલ ધોત્રે|குணால் தோத்ரே/);
      expect(CONTACT_EMAIL).toBe("kshanjournal@gmail.com");
      expect(terms.split(CONTACT_EMAIL).length - 1).toBeGreaterThanOrEqual(2);
      expect(privacy.split(CONTACT_EMAIL).length - 1).toBeGreaterThanOrEqual(2);
      expect(terms).not.toContain("TODO");
      expect(privacy).not.toContain("TODO");
      expect(terms).not.toMatch(/not published yet|once it is published/);
      expect(privacy).not.toMatch(/not published yet|once it is published/);
      expect(privacy).toContain("AES-256-GCM");
      expect(privacy).toContain("OpenAI");
      expect(privacy).toContain("PostHog");
      expect(privacy).toContain("Stripe");
      expect(terms).toMatch(/1\.99|१\.९९|೧\.೯೯|૧\.૯૯|௧\.௯௯/);
      expect(terms).toMatch(/99|९९|೯೯|૯૯|௯௯/);
      expect(terms).not.toMatch(/[—–]/);
      expect(privacy).not.toMatch(/[—–]/);
      expect(copy.backHome).not.toMatch(/[—–]/);
    }
    expect(legalFor("en").terms.updated).toBe(LEGAL_UPDATED);
    expect(legalFor("en").terms.intro).toMatch(/not counselling|Use it at your own discretion/);
    expect(legalFor("en").privacy.intro).toMatch(/nobody reads your moments/);
  });
});
