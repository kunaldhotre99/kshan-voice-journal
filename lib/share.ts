import type { Shloka } from "./types";

export function sharePlainText(verse: Shloka, takeaway: string): string {
  return [
    verse.devanagari,
    "",
    verse.reading,
    "",
    `— Bhagavad Gita ${verse.chapter}.${verse.verse}`,
    "",
    verse.translation,
    "",
    `“${takeaway}”`,
    "",
    "Kshan · a minute with the Gita",
  ].join("\n");
}
