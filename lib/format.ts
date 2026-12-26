import { copyFor, fillCopy, localeFor } from "./i18n";
import type { PreferredLanguage } from "./language";

export function greeting(date: Date, name?: string, language: PreferredLanguage = "en"): string {
  const copy = copyFor(language);
  const hour = date.getHours();
  const hello = hour < 12 ? copy.greetingMorning : hour < 17 ? copy.greetingAfternoon : copy.greetingEvening;
  const first = name?.trim();
  return first ? fillCopy(copy.greetingNamed, { hello, name: first }) : hello;
}

export function formatLongDate(date: Date, language: PreferredLanguage = "en"): string {
  return date.toLocaleDateString(localeFor(language), { weekday: "long", day: "numeric", month: "long" });
}

export function formatShort(iso: string, language: PreferredLanguage = "en"): string {
  return new Date(iso).toLocaleDateString(localeFor(language), { weekday: "short", day: "numeric", month: "short" });
}

export function formatTime(iso: string, language: PreferredLanguage = "en"): string {
  return new Date(iso).toLocaleTimeString(localeFor(language), { hour: "2-digit", minute: "2-digit" });
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function dayLabel(iso: string, now: Date, language: PreferredLanguage = "en"): string {
  const date = new Date(iso);
  const copy = copyFor(language);
  if (sameDay(date, now)) return copy.today;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(date, yesterday)) return copy.yesterday;
  return formatShort(iso, language);
}
