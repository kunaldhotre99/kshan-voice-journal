"use client";

import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { THEME_PREFERENCES, type ThemePreference } from "@/lib/theme";

export function ThemePicker({
  value,
  onChange,
  preferredLanguage,
  labelledBy,
}: {
  value: ThemePreference;
  onChange: (theme: ThemePreference) => void;
  preferredLanguage: PreferredLanguage;
  labelledBy?: string;
}) {
  const copy = copyFor(preferredLanguage);
  const labels: Record<ThemePreference, string> = {
    light: copy.themeLight,
    dark: copy.themeDark,
    system: copy.themeSystem,
  };
  return (
    <div className="seg three theme-seg" role="listbox" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : copy.theme}>
      {THEME_PREFERENCES.map((preference) => (
        <button
          key={preference}
          type="button"
          role="option"
          aria-selected={value === preference}
          className={value === preference ? "on" : ""}
          data-testid={`theme-${preference}`}
          onClick={() => onChange(preference)}
        >
          {labels[preference]}
        </button>
      ))}
    </div>
  );
}
