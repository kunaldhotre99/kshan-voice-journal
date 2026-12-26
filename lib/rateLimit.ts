export const DEFAULT_DAILY_REFLECT_LIMIT = 20;
export const DEFAULT_DAILY_TRANSCRIBE_LIMIT = 20;
export const DEFAULT_DAILY_PRONOUNCE_LIMIT = 60;
export const DEFAULT_DAILY_TRANSLATE_LIMIT = 60;
export const REFLECT_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ReflectQuota = { count: number; resetAt: number };
export type ReflectQuotaStore = Map<string, ReflectQuota>;

const buckets: ReflectQuotaStore = new Map();
const transcribeBuckets: ReflectQuotaStore = new Map();
const pronounceBuckets: ReflectQuotaStore = new Map();
const translateBuckets: ReflectQuotaStore = new Map();

export function dailyReflectLimit(raw: string | undefined = process.env.DAILY_REFLECT_LIMIT): number {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return DEFAULT_DAILY_REFLECT_LIMIT;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000) return DEFAULT_DAILY_REFLECT_LIMIT;
  return parsed;
}

export function clientAddress(request: { headers: { get(name: string): string | null } }): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "unknown";
}

export function takeReflectSlot(
  store: ReflectQuotaStore,
  ip: string,
  now: number,
  limit: number,
  windowMs = REFLECT_WINDOW_MS,
): { allowed: boolean; limit: number; remaining: number } {
  if (store.size > 500) {
    for (const [key, bucket] of store) {
      if (now >= bucket.resetAt) store.delete(key);
    }
  }
  const current = store.get(ip);
  if (!current || now >= current.resetAt) {
    store.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, limit, remaining: Math.max(0, limit - 1) };
  }
  if (current.count >= limit) return { allowed: false, limit, remaining: 0 };
  current.count += 1;
  return { allowed: true, limit, remaining: Math.max(0, limit - current.count) };
}

/** Counts one live reflection for this server process. Past the cap, the caller should not call a model. */
export function consumeDailyReflect(ip: string, now = Date.now()): { allowed: boolean; limit: number; remaining: number } {
  return takeReflectSlot(buckets, ip, now, dailyReflectLimit());
}

export function dailyTranscribeLimit(raw: string | undefined = process.env.DAILY_TRANSCRIBE_LIMIT): number {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return DEFAULT_DAILY_TRANSCRIBE_LIMIT;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000) return DEFAULT_DAILY_TRANSCRIBE_LIMIT;
  return parsed;
}

/** Counts one transcription for this server process. Past the cap, the caller should not call a model. */
export function consumeDailyTranscribe(ip: string, now = Date.now()): { allowed: boolean; limit: number; remaining: number } {
  return takeReflectSlot(transcribeBuckets, ip, now, dailyTranscribeLimit());
}

export function resetDailyReflectQuota(): void {
  buckets.clear();
}

export function resetDailyTranscribeQuota(): void {
  transcribeBuckets.clear();
}

export function dailyPronounceLimit(raw: string | undefined = process.env.DAILY_PRONOUNCE_LIMIT): number {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return DEFAULT_DAILY_PRONOUNCE_LIMIT;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000) return DEFAULT_DAILY_PRONOUNCE_LIMIT;
  return parsed;
}

/** Counts one uncached pronunciation for this server process. */
export function consumeDailyPronounce(ip: string, now = Date.now()): { allowed: boolean; limit: number; remaining: number } {
  return takeReflectSlot(pronounceBuckets, ip, now, dailyPronounceLimit());
}

export function resetDailyPronounceQuota(): void {
  pronounceBuckets.clear();
}

export function dailyTranslateLimit(raw: string | undefined = process.env.DAILY_TRANSLATE_LIMIT): number {
  const value = raw?.trim();
  if (!value || !/^\d+$/.test(value)) return DEFAULT_DAILY_TRANSLATE_LIMIT;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000) return DEFAULT_DAILY_TRANSLATE_LIMIT;
  return parsed;
}

/** Counts one uncached verse translation for this server process. */
export function consumeDailyTranslate(ip: string, now = Date.now()): { allowed: boolean; limit: number; remaining: number } {
  return takeReflectSlot(translateBuckets, ip, now, dailyTranslateLimit());
}

export function resetDailyTranslateQuota(): void {
  translateBuckets.clear();
}
