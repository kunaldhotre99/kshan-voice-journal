"use client";

import { useState } from "react";
import { flattenMoment, nextPreviewOpen } from "@/lib/preview";

export function MomentPreview({ text }: { text: string }) {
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
      <span className="moment-kicker">Your moment</span>
      <span className={open ? "moment-text" : "moment-text is-clip"}>{open ? text.trim() : line}</span>
      <span className="moment-affordance">
        {open ? "Show less" : "Read full moment"}
        <span aria-hidden="true">{open ? "⌃" : "⌄"}</span>
      </span>
    </button>
  );
}
