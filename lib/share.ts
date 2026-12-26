import { copyFor } from "./i18n";
import type { PreferredLanguage } from "./language";
import type { Shloka } from "./types";

export function sharePlainText(
  verse: Shloka,
  takeaway: string,
  translation = verse.translation,
  language: PreferredLanguage = "en",
): string {
  const copy = copyFor(language);
  return [
    verse.devanagari,
    "",
    verse.reading,
    "",
    `${copy.tabGita} ${verse.chapter}.${verse.verse}`,
    "",
    translation,
    "",
    `“${takeaway}”`,
    "",
    `${copy.brandName} · ${copy.tagline}`,
  ].join("\n");
}
