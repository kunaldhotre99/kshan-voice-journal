export type BrowserFamily = "chrome" | "safari" | "firefox" | "samsung" | "edge" | "other";
export type OsFamily = "android" | "ios" | "windows" | "macos" | "linux" | "other";
export type InAppBrowser = "whatsapp" | "instagram" | "facebook" | "messenger" | "line" | "twitter" | "linkedin" | "snapchat" | "tiktok" | "other";

export function detectOsFamily(userAgent: string): OsFamily {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) return "android";
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/windows/.test(ua)) return "windows";
  if (/mac os x|macintosh/.test(ua)) return "macos";
  if (/linux/.test(ua)) return "linux";
  return "other";
}

export function detectBrowserFamily(userAgent: string): BrowserFamily {
  const ua = userAgent.toLowerCase();
  if (/edg\//.test(ua)) return "edge";
  if (/samsungbrowser/.test(ua)) return "samsung";
  if (/firefox|fxios/.test(ua)) return "firefox";
  if (/crios|chrome|chromium/.test(ua) && !/edg\//.test(ua)) return "chrome";
  if (/safari/.test(ua) && !/chrome|chromium|crios|android/.test(ua)) return "safari";
  return "other";
}

export function detectInAppBrowser(userAgent: string): InAppBrowser | null {
  const ua = userAgent.toLowerCase();
  if (/whatsapp/.test(ua)) return "whatsapp";
  if (/instagram/.test(ua)) return "instagram";
  if (/fban|fbav|fb_iab|facebook/.test(ua)) return "facebook";
  if (/messenger/.test(ua)) return "messenger";
  if (/\bline\//.test(ua)) return "line";
  if (/twitter|tweetbot/.test(ua)) return "twitter";
  if (/linkedin/.test(ua)) return "linkedin";
  if (/snapchat/.test(ua)) return "snapchat";
  if (/tiktok|musical_ly|bytedance/.test(ua)) return "tiktok";
  if (/; wv\)/.test(ua) && /android/.test(ua)) return "other";
  return null;
}

export function isMobileOs(os: OsFamily): boolean {
  return os === "android" || os === "ios";
}

export function mediaRecorderSupported(host: { MediaRecorder?: unknown } | null | undefined): boolean {
  return typeof host?.MediaRecorder === "function";
}
