import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_BOOT_SCRIPT,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  parseThemePreference,
  resolveTheme,
  themeColorFor,
} from "@/lib/theme";

describe("theme preference", () => {
  it("defaults to system and accepts light, dark, and system", () => {
    expect(DEFAULT_THEME_PREFERENCE).toBe("system");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("LIGHT")).toBe("light");
    expect(parseThemePreference("nope")).toBeNull();
  });

  it("resolves system from prefers-color-scheme", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("uses warm theme-color values and a boot script without long dashes", () => {
    expect(themeColorFor("light")).toBe(THEME_COLOR_LIGHT);
    expect(themeColorFor("dark")).toBe(THEME_COLOR_DARK);
    expect(THEME_COLOR_DARK).not.toBe("#000000");
    expect(THEME_BOOT_SCRIPT).toContain("kshan.theme");
    expect(THEME_BOOT_SCRIPT).toContain("prefers-color-scheme");
    expect(THEME_BOOT_SCRIPT).not.toMatch(/[—–]/);
  });
});
