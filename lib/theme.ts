export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "light" | "dark";

export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
export const THEME_STORAGE_KEY = "kshan.theme";
export const THEME_COLOR_LIGHT = "#f4efe6";
export const THEME_COLOR_DARK = "#1c1612";

export type ThemeStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

export function parseThemePreference(value: unknown): ThemePreference | null {
  if (typeof value !== "string") return null;
  const next = value.trim().toLowerCase();
  return isThemePreference(next) ? next : null;
}

function browserStore(): ThemeStore | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function readThemePreference(store: ThemeStore | null = browserStore()): ThemePreference {
  if (!store) return DEFAULT_THEME_PREFERENCE;
  return parseThemePreference(store.getItem(THEME_STORAGE_KEY)) ?? DEFAULT_THEME_PREFERENCE;
}

export function saveThemePreference(
  preference: ThemePreference,
  store: ThemeStore | null = browserStore(),
): ThemePreference {
  const next = parseThemePreference(preference) ?? DEFAULT_THEME_PREFERENCE;
  store?.setItem(THEME_STORAGE_KEY, next);
  return next;
}

export function systemPrefersDark(
  media: { matches: boolean } | null = typeof window === "undefined"
    ? null
    : window.matchMedia("(prefers-color-scheme: dark)"),
): boolean {
  return media?.matches === true;
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === "light" || preference === "dark") return preference;
  return prefersDark ? "dark" : "light";
}

export function themeColorFor(resolved: ResolvedTheme): string {
  return resolved === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
}

export function applyResolvedTheme(resolved: ResolvedTheme, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", themeColorFor(resolved));
}

export function applyThemePreference(preference: ThemePreference = readThemePreference()): ResolvedTheme {
  const resolved = resolveTheme(preference, systemPrefersDark());
  if (typeof document !== "undefined") applyResolvedTheme(resolved);
  return resolved;
}

/** Inline boot script. Runs before paint so the first frame already matches the saved theme. */
export const THEME_BOOT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var t=localStorage.getItem(k);if(t!=="light"&&t!=="dark"&&t!=="system")t="system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?${JSON.stringify(THEME_COLOR_DARK)}:${JSON.stringify(THEME_COLOR_LIGHT)});}catch(e){}})();`;
