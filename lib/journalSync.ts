import { sortEntries } from "./entries";
import { entryMoods, normalizeMoodList } from "./mood";
import { parseCountryCode } from "./support";
import type { AlternateVerse, Entry, EntrySource, Mood, ReflectionSource, RetrievalEngine, Theme, WidgetClusterItem } from "./types";
import { MOODS, THEMES } from "./types";

const USER_PLACEHOLDER = "00000000-0000-4000-8000-000000000000";

export type JournalRow = {
  id: string;
  user_id: string;
  created_at: string;
  body: string;
  source: EntrySource;
  duration_sec: number | null;
  mood: Mood;
  mood_source: Entry["moodSource"];
  verse_id: string;
  explanation: string;
  takeaway: string;
  themes: Theme[];
  reflection_source: ReflectionSource;
  retrieval_engine: RetrievalEngine | null;
  rate_limited: boolean | null;
  alternates: AlternateVerse[];
  widget_cluster: WidgetClusterItem[];
};

type PackedClusterItem = WidgetClusterItem & {
  moods?: Mood[];
  match?: string;
  verseTranslation?: string;
  showSupportResources?: boolean;
  supportCountry?: string;
  verseLocked?: boolean;
};

/** Extra moods and the English matching copy ride on the first widget cluster item. */
export function packWidgetCluster(entry: Entry): PackedClusterItem[] {
  const cluster = [...(entry.widgetCluster ?? [])];
  const moods = entryMoods(entry);
  const match = entry.matchingText?.trim() ?? "";
  const verseTranslation = entry.verseTranslation?.trim() ?? "";
  const supportCountry = parseCountryCode(entry.supportCountry) ?? "";
  const extra = {
    ...(moods.length > 1 ? { moods } : {}),
    ...(match ? { match } : {}),
    ...(verseTranslation ? { verseTranslation } : {}),
    ...(entry.showSupportResources ? { showSupportResources: true } : {}),
    ...(supportCountry ? { supportCountry } : {}),
    ...(entry.verseLocked ? { verseLocked: true } : {}),
  };
  if (moods.length <= 1 && !match && !verseTranslation && !entry.showSupportResources && !supportCountry && !entry.verseLocked) return cluster;
  if (cluster.length === 0) {
    return [{ verseId: entry.verseId, meaning: "", takeaway: entry.takeaway, ...extra }];
  }
  return cluster.map((item, index) => (index === 0 ? { ...item, ...extra } : item));
}

export function moodsFromRow(record: Record<string, unknown>, primary: Mood): Mood[] {
  if (Array.isArray(record.moods)) return normalizeMoodList(primary, record.moods);
  const cluster = record.widget_cluster;
  if (Array.isArray(cluster) && cluster[0] && typeof cluster[0] === "object") {
    const packed = (cluster[0] as { moods?: unknown }).moods;
    if (Array.isArray(packed)) return normalizeMoodList(primary, packed);
  }
  return [primary];
}

export function verseTranslationFromRow(record: Record<string, unknown>): string | undefined {
  if (typeof record.verse_translation === "string" && record.verse_translation.trim()) return record.verse_translation.trim();
  const cluster = record.widget_cluster;
  if (Array.isArray(cluster) && cluster[0] && typeof cluster[0] === "object") {
    const packed = (cluster[0] as { verseTranslation?: unknown }).verseTranslation;
    if (typeof packed === "string" && packed.trim()) return packed.trim();
  }
  return undefined;
}

export function matchingTextFromRow(record: Record<string, unknown>): string | undefined {
  if (typeof record.matching_text === "string" && record.matching_text.trim()) return record.matching_text.trim();
  const cluster = record.widget_cluster;
  if (Array.isArray(cluster) && cluster[0] && typeof cluster[0] === "object") {
    const packed = (cluster[0] as { match?: unknown }).match;
    if (typeof packed === "string" && packed.trim()) return packed.trim();
  }
  return undefined;
}

export function supportFromRow(record: Record<string, unknown>): { showSupportResources?: true; supportCountry?: string } {
  const cluster = record.widget_cluster;
  const packed = Array.isArray(cluster) && cluster[0] && typeof cluster[0] === "object"
    ? cluster[0] as { showSupportResources?: unknown; supportCountry?: unknown }
    : null;
  const show = record.show_support_resources === true || packed?.showSupportResources === true;
  const country = parseCountryCode(record.support_country) ?? parseCountryCode(packed?.supportCountry);
  return {
    ...(show ? { showSupportResources: true as const } : {}),
    ...(country ? { supportCountry: country } : {}),
  };
}

export function entryToRow(entry: Entry, userId: string): JournalRow {
  return {
    id: entry.id,
    user_id: userId,
    created_at: entry.createdAt,
    body: entry.text,
    source: entry.source,
    duration_sec: typeof entry.durationSec === "number" && Number.isFinite(entry.durationSec) ? Math.round(entry.durationSec) : null,
    mood: entry.mood,
    mood_source: entry.moodSource,
    verse_id: entry.verseId,
    explanation: entry.explanation,
    takeaway: entry.takeaway,
    themes: entry.themes,
    reflection_source: entry.reflectionSource,
    retrieval_engine: entry.retrievalEngine ?? null,
    rate_limited: entry.rateLimited === true ? true : null,
    alternates: entry.alternates ?? [],
    widget_cluster: packWidgetCluster(entry),
  };
}

export function entryFromRow(row: unknown, userId?: string): Entry | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;
  if (userId && record.user_id !== userId) return null;
  const id = text(record.id);
  const createdAt = iso(record.created_at);
  const body = text(record.body);
  const verseId = text(record.verse_id);
  const explanation = text(record.explanation);
  const takeaway = text(record.takeaway);
  const mood = moodOf(record.mood);
  const source = sourceOf(record.source);
  if (!id || !createdAt || !body || !verseId || !explanation || !takeaway || !mood || !source) return null;
  const moodSource = record.mood_source === "user" ? "user" : record.mood_source === "auto" ? "auto" : null;
  if (!moodSource) return null;
  const reflectionSource: ReflectionSource = record.reflection_source === "model" ? "model" : "local";
  const retrieval = retrievalOf(record.retrieval_engine);
  const duration = durationOf(record.duration_sec);
  const alternates = readAlternates(record.alternates);
  const widgetCluster = readCluster(record.widget_cluster);
  const moods = moodsFromRow(record, mood);
  const matchingText = matchingTextFromRow(record);
  const verseTranslation = verseTranslationFromRow(record);
  const support = supportFromRow(record);
  const verseLocked = record.verse_locked === true
    || (Array.isArray(record.widget_cluster)
      && record.widget_cluster[0]
      && typeof record.widget_cluster[0] === "object"
      && (record.widget_cluster[0] as { verseLocked?: unknown }).verseLocked === true);
  return {
    id,
    createdAt,
    text: body,
    source,
    mood: moods[0] ?? mood,
    ...(moods.length > 1 ? { moods } : {}),
    moodSource,
    verseId,
    explanation,
    takeaway,
    themes: readThemes(record.themes),
    ...(verseTranslation ? { verseTranslation } : {}),
    ...(matchingText ? { matchingText } : {}),
    ...support,
    reflectionSource,
    ...(duration != null ? { durationSec: duration } : {}),
    ...(retrieval ? { retrievalEngine: retrieval } : {}),
    ...(record.rate_limited === true ? { rateLimited: true } : {}),
    ...(alternates.length ? { alternates } : {}),
    ...(widgetCluster.length ? { widgetCluster } : {}),
    ...(verseLocked ? { verseLocked: true } : {}),
  };
}

export function canonicalEntry(entry: Entry): Entry | null {
  return entryFromRow(entryToRow(entry, USER_PLACEHOLDER));
}

export function syncPlan(previous: Entry[], next: Entry[]): { upsert: Entry[]; clearAll: boolean; removeIds: string[] } {
  if (previous.length > 0 && next.length === 0) {
    return { upsert: [], clearAll: true, removeIds: previous.map((entry) => entry.id) };
  }
  const diff = diffEntries(previous, next);
  return { upsert: diff.upsert, clearAll: false, removeIds: diff.removeIds };
}

export function diffEntries(previous: Entry[], next: Entry[]): { upsert: Entry[]; removeIds: string[] } {
  const prev = new Map<string, string>();
  for (const entry of previous) {
    const canon = canonicalEntry(entry);
    if (canon) prev.set(canon.id, JSON.stringify(canon));
  }
  const upsert: Entry[] = [];
  const nextIds = new Set<string>();
  for (const entry of next) {
    const canon = canonicalEntry(entry);
    if (!canon) continue;
    nextIds.add(canon.id);
    if (prev.get(canon.id) !== JSON.stringify(canon)) upsert.push(canon);
  }
  const removeIds = [...prev.keys()].filter((id) => !nextIds.has(id));
  return { upsert, removeIds };
}

/** Cloud is the account. Extras are minutes on this phone that the account does not have yet. */
export function adoptCloud(cloud: Entry[], extras: Entry[]): { entries: Entry[]; upload: Entry[] } {
  const merged = new Map<string, Entry>();
  for (const entry of cloud) {
    const canon = canonicalEntry(entry);
    if (canon) merged.set(canon.id, canon);
  }
  const upload: Entry[] = [];
  for (const entry of extras) {
    const canon = canonicalEntry(entry);
    if (!canon || merged.has(canon.id)) continue;
    merged.set(canon.id, canon);
    upload.push(canon);
  }
  return { entries: sortEntries([...merged.values()]), upload };
}

/**
 * Local edits win where the same minute exists in both places.
 * Minutes that exist only in the cloud stay, so another phone is not erased.
 */
export function reconcileEntries(cloud: Entry[], local: Entry[]): { entries: Entry[]; upload: Entry[] } {
  const merged = new Map<string, Entry>();
  for (const entry of cloud) {
    const canon = canonicalEntry(entry);
    if (canon) merged.set(canon.id, canon);
  }
  const upload: Entry[] = [];
  for (const entry of local) {
    const canon = canonicalEntry(entry);
    if (!canon) continue;
    const remote = merged.get(canon.id);
    if (!remote || JSON.stringify(remote) !== JSON.stringify(canon)) {
      merged.set(canon.id, canon);
      upload.push(canon);
    }
  }
  return { entries: sortEntries([...merged.values()]), upload };
}

export function mergeAccountEntries(primary: Entry[], extra: Entry[]): Entry[] {
  const map = new Map<string, Entry>();
  for (const entry of primary) map.set(entry.id, entry);
  for (const entry of extra) if (!map.has(entry.id)) map.set(entry.id, entry);
  return sortEntries([...map.values()]);
}

/**
 * `loaded` is the account after a cloud read. `baseline` is what this phone showed
 * when that read started. `current` is what it shows now. Edits made during the
 * read are kept. An unchanged cached copy does not overwrite the account.
 */
export function applyLoadedJournal(loaded: Entry[], baseline: Entry[], current: Entry[]): { entries: Entry[]; upload: Entry[] } {
  const base = new Map<string, string>();
  for (const entry of baseline) {
    const canon = canonicalEntry(entry);
    if (canon) base.set(canon.id, JSON.stringify(canon));
  }
  const changes: Entry[] = [];
  for (const entry of current) {
    const canon = canonicalEntry(entry);
    if (!canon) continue;
    if (base.get(canon.id) !== JSON.stringify(canon)) changes.push(canon);
  }
  return reconcileEntries(loaded, changes);
}

/** A signed-out phone shows nobody's journal. */
export function journalAfterSignOut(): Entry[] {
  return [];
}

function text(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function iso(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString();
}

function moodOf(value: unknown): Mood | null {
  if (typeof value !== "string") return null;
  return MOODS.find((mood) => mood === value) ?? null;
}

function sourceOf(value: unknown): EntrySource | null {
  if (value === "voice" || value === "text" || value === "sample") return value;
  return null;
}

function retrievalOf(value: unknown): RetrievalEngine | null {
  if (value === "openai-embeddings" || value === "tfidf") return value;
  return null;
}

function durationOf(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

function readThemes(value: unknown): Theme[] {
  if (!Array.isArray(value)) return [];
  const themes: Theme[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const theme = THEMES.find((candidate) => candidate === item);
    if (!theme || themes.includes(theme)) continue;
    themes.push(theme);
  }
  return themes;
}

function readAlternates(value: unknown): AlternateVerse[] {
  if (!Array.isArray(value)) return [];
  const notes: AlternateVerse[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const verseId = text(record.verseId);
    const explanation = text(record.explanation);
    const takeaway = text(record.takeaway);
    if (!verseId || !explanation || !takeaway) continue;
    const verseTranslation = typeof record.verseTranslation === "string" ? record.verseTranslation.trim() : "";
    notes.push({
      verseId,
      explanation,
      takeaway,
      themes: readThemes(record.themes),
      ...(verseTranslation ? { verseTranslation } : {}),
    });
    if (notes.length === 2) break;
  }
  return notes;
}

function readCluster(value: unknown): WidgetClusterItem[] {
  if (!Array.isArray(value)) return [];
  const items: WidgetClusterItem[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const verseId = text(record.verseId);
    const takeaway = text(record.takeaway);
    if (!verseId || !takeaway) continue;
    items.push({
      verseId,
      meaning: typeof record.meaning === "string" ? record.meaning : "",
      takeaway,
    });
    if (items.length === 6) break;
  }
  return items;
}
