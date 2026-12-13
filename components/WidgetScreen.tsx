"use client";

import { useEffect, useState } from "react";
import { trackVerseShared, trackWidgetCycled } from "@/components/analytics";
import { downloadShareCard } from "@/components/shareImage";
import { formatLongDate } from "@/lib/format";
import { getShloka } from "@/lib/shlokas";
import { sharePlainText } from "@/lib/share";
import type { Entry } from "@/lib/types";

export function WidgetScreen({
  entries,
  now,
  notify,
  onRecord,
}: {
  entries: Entry[];
  now: Date;
  notify: (message: string) => void;
  onRecord: () => void;
}) {
  const [platform, setPlatform] = useState<"ios" | "android">("ios");
  const [cursor, setCursor] = useState(0);
  const latest = entries[0];
  const cluster = latest?.widgetCluster?.length
    ? latest.widgetCluster
    : latest
      ? [{ verseId: latest.verseId, meaning: "", takeaway: latest.takeaway }]
      : [];
  const shown = cluster.length > 0 ? cluster[cursor % cluster.length] : null;
  const verse = getShloka(shown?.verseId ?? latest?.verseId ?? "2.47");
  const takeaway = shown?.takeaway ?? latest?.takeaway ?? "One quiet moment is enough to begin.";
  const personal = Boolean(latest && verse);

  useEffect(() => {
    setCursor(0);
  }, [latest?.id, latest?.verseId]);

  if (!verse) return null;

  async function share() {
    const text = sharePlainText(verse!, takeaway);
    try {
      if (navigator.share) {
        await navigator.share({ title: "Kshan", text });
        trackVerseShared("share", verse!.id);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    await navigator.clipboard.writeText(text);
    trackVerseShared("share", verse!.id);
    notify("Copied. Ready for WhatsApp.");
  }

  const firstLine = verse.devanagari.split("\n")[0] ?? verse.devanagari;
  const cycle = cluster.length > 1 ? (
    <button
      type="button"
      className="cycle"
      data-testid="next-relatable-verse"
      onClick={() => {
        const next = (cursor + 1) % cluster.length;
        const item = cluster[next];
        setCursor(next);
        if (item) trackWidgetCycled(item.verseId, next);
      }}
    >
      Next verse · {(cursor % cluster.length) + 1} of {cluster.length}
    </button>
  ) : null;

  return (
    <section className="screen" data-screen="widget">
      <div className="widget-head">
        <p className="eyebrow">Home screen</p>
        <p className="soon-pill" data-testid="widget-coming-soon">
          <i aria-hidden="true" />
          Coming soon
        </p>
      </div>
      <h1 className="display">Today’s line, on the glass.</h1>
      <p className="lede widget-note">
        This is a live preview of how today’s verse will look on a phone’s home screen. Real home-screen widgets will be available soon in the iOS and Android apps.
      </p>
      {!personal && <p className="fine">Save a moment, and today’s line will be waiting here.</p>}
      <div className="seg" role="tablist">
        <button type="button" className={platform === "ios" ? "on" : ""} onClick={() => setPlatform("ios")}>iOS</button>
        <button type="button" className={platform === "android" ? "on" : ""} onClick={() => setPlatform("android")}>Android</button>
      </div>

      <div className={`bezel ${platform}`}>
        <div className={`glass ${platform}`}>
          <div className="status">
            <strong>9:41</strong>
            <span>
              {platform === "ios"
                ? formatLongDate(now)
                : now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
            </span>
          </div>
          {platform === "android" && <div className="search-pill">Search</div>}
          {platform === "ios" ? (
            <div className="widget-stack">
              <div className="ios-row">
                <article className="w-sm">
                  <header>
                    <span>KSHAN</span>
                    <em>{verse.chapter}.{verse.verse}</em>
                  </header>
                  <p>{takeaway}</p>
                  <footer>Gita · today</footer>
                </article>
                <div className="fake-icons" aria-hidden="true">
                  <i /><i /><i /><i />
                </div>
              </div>
              <article className="w-md">
                <header>
                  <span>KSHAN</span>
                  <em>Bhagavad Gita {verse.chapter}.{verse.verse}</em>
                </header>
                <p className="deva clamp" lang="sa">{firstLine}</p>
                <p className="take">{takeaway}</p>
                {cycle}
              </article>
            </div>
          ) : (
            <article className="w-and">
              <header>
                <i aria-hidden="true" />
                <div>
                  <strong>Kshan</strong>
                  <span>Today’s shloka · {verse.chapter}.{verse.verse}</span>
                </div>
              </header>
              <p className="deva clamp" lang="sa">{firstLine}</p>
              <p className="take">{takeaway}</p>
              {cycle}
            </article>
          )}
          <div className="dock" aria-hidden="true">
            <i /><i /><i /><i />
          </div>
        </div>
      </div>

      {!personal && (
        <button type="button" className="btn ghost wide" onClick={onRecord}>
          Record today’s moment
        </button>
      )}

      <div className="row-actions">
        <button type="button" className="btn primary" onClick={() => void share()}>
          Copy for WhatsApp
        </button>
        <button type="button" className="btn ghost" onClick={() => void downloadShareCard(verse, takeaway).then(() => {
          trackVerseShared("save_image", verse.id);
          notify("Card saved");
        })}>
          Save image
        </button>
      </div>
    </section>
  );
}
