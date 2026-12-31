"use client";

import { useEffect } from "react";
import { applyThemePreference, readThemePreference } from "@/lib/theme";

export function ThemeSync() {
  useEffect(() => {
    applyThemePreference();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => {
      if (readThemePreference() === "system") applyThemePreference("system");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "kshan.theme") applyThemePreference();
    };
    media.addEventListener("change", onMedia);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMedia);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}
