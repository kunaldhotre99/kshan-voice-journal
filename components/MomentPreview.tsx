"use client";

import { useState } from "react";
import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { flattenMoment, nextPreviewOpen } from "@/lib/preview";

export function MomentPreview({ text, preferredLanguage }: { text: string; preferredLanguage: PreferredLanguage }) {
  const copy = copyFor(preferredLanguage);
  const [open, setOpen] = useState(false);
  const line = flattenMoment(text);
  if (!line) return null;

  return (
    <button
      type="button"
      className={open ? "moment-preview is-open" : "moment-preview"}
      data-testid="moment-preview"
      aria-expanded={open}
      onClick={() => setOpen((current) => nextPreviewOpen(current))}
    >
      <span className="moment-kicker">{copy.yourMoment}</span>
      <span className={open ? "moment-text" : "moment-text is-clip"}>{open ? text.trim() : line}</span>
      <span className="moment-affordance">
        {open ? copy.showLess : copy.readFullMoment}
        <span aria-hidden="true">{open ? "⌃" : "⌄"}</span>
      </span>
    </button>
  );
}
