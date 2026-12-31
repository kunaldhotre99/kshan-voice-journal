"use client";

import { useEffect, useState } from "react";
import { currentHistoryState, overlayState, pushNav, registerOverlay, todayState } from "@/lib/appNav";
import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { flattenMoment, nextPreviewOpen } from "@/lib/preview";

export function MomentPreview({ text, preferredLanguage }: { text: string; preferredLanguage: PreferredLanguage }) {
  const copy = copyFor(preferredLanguage);
  const [open, setOpen] = useState(false);
  const line = flattenMoment(text);

  useEffect(() => {
    if (!open) return;
    const current = currentHistoryState() ?? todayState();
    if (current.overlay !== "moment") pushNav(overlayState(current, "moment"));
    return registerOverlay("moment", () => setOpen(false));
  }, [open]);

  if (!line) return null;

  return (
    <button
      type="button"
      className={open ? "moment-preview is-open" : "moment-preview"}
      data-testid="moment-preview"
      aria-expanded={open}
      onClick={() => {
        if (open && currentHistoryState()?.overlay === "moment") {
          window.history.back();
          return;
        }
        setOpen((current) => nextPreviewOpen(current));
      }}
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
