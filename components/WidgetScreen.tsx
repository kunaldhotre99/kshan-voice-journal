"use client";

import { useEffect, useState } from "react";
import { trackVerseShared, trackWidgetCycled } from "@/components/analytics";
import { downloadShareCard } from "@/components/shareImage";
import { formatLongDate, formatShort } from "@/lib/format";
import { copyFor, fillCopy, speakerCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { getShloka } from "@/lib/shlokas";
import { sharePlainText } from "@/lib/share";
import type { Entry } from "@/lib/types";
import { displayedVerseTranslation } from "@/lib/verseTranslationCache";
import { LockedPlusCard } from "./LockedPlusCard";

export function WidgetScreen({
  entries,
  now,
  notify,
  onRecord,
  preferredLanguage,
  entitled = true,
  onUnlock,
}: {
  entries: Entry[];
  now: Date;
  notify: (message: string) => void;
  onRecord: () => void;
  preferredLanguage: PreferredLanguage;
  entitled?: boolean;
  onUnlock?: () => void;
}) {
  const copy = copyFor(preferredLanguage);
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
  const takeaway = shown?.takeaway ?? latest?.takeaway ?? copy.widgetDefaultTakeaway;
  const personal = Boolean(latest && verse);

  useEffect(() => {
    setCursor(0);
  }, [latest?.id, latest?.verseId]);

  if (!entitled) {
    return (
      <section className="screen" data-screen="widget">
        <p className="eyebrow">{copy.widgetEyebrow}</p>
        <h1 className="display">{copy.widgetTitle}</h1>
        <LockedPlusCard
          preferredLanguage={preferredLanguage}
          onUnlock={() => onUnlock?.()}
          title={copy.widgetTitle}
          body={copy.lockedFeatureBody}
        />
      </section>
    );
  }

  if (!verse) return null;

  const translation = displayedVerseTranslation(
    verse.translation,
    preferredLanguage,
    shown?.verseId === latest?.verseId ? latest?.verseTranslation : latest?.alternates?.find((item) => item.verseId === verse.id)?.verseTranslation,
  );

  async function share() {
    const text = sharePlainText(verse!, takeaway, translation, preferredLanguage);
    try {
      if (navigator.share) {
        await navigator.share({ title: copy.brandName, text });
        trackVerseShared("share", verse!.id);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    await navigator.clipboard.writeText(text);
    trackVerseShared("share", verse!.id);
    notify(copy.copiedWhatsApp);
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
      {fillCopy(copy.nextVerse, { current: (cursor % cluster.length) + 1, total: cluster.length })}
    </button>
  ) : null;

  return (
    <section className="screen" data-screen="widget">
      <div className="widget-head">
        <p className="eyebrow">{copy.widgetEyebrow}</p>
        <p className="soon-pill" data-testid="widget-coming-soon">
          <i aria-hidden="true" />
          {copy.comingSoon}
        </p>
      </div>
      <h1 className="display">{copy.widgetTitle}</h1>
      <p className="lede widget-note">{copy.widgetLede}</p>
      {!personal && <p className="fine">{copy.widgetEmpty}</p>}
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
                ? formatLongDate(now, preferredLanguage)
                : formatShort(now.toISOString(), preferredLanguage)}
            </span>
          </div>
          {platform === "android" && <div className="search-pill">{copy.searchPill}</div>}
          {platform === "ios" ? (
            <div className="widget-stack">
              <div className="ios-row">
                <article className="w-sm">
                  <header>
                    <span>KSHAN</span>
                    <em>{verse.chapter}.{verse.verse}</em>
                  </header>
                  <p>{takeaway}</p>
                  <footer>{copy.gitaToday}</footer>
                </article>
                <div className="fake-icons" aria-hidden="true">
                  <i /><i /><i /><i />
                </div>
              </div>
              <article className="w-md">
                <header>
                  <span>KSHAN</span>
                  <em>{copy.tabGita} {verse.chapter}.{verse.verse}</em>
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
                  <strong>{copy.brandName}</strong>
                  <span>{fillCopy(copy.todaysShloka, { id: `${verse.chapter}.${verse.verse}` })}</span>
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
          {copy.recordToday}
        </button>
      )}

      <div className="row-actions">
        <button type="button" className="btn primary" onClick={() => void share()}>
          {copy.copyWhatsApp}
        </button>
        <button type="button" className="btn ghost" onClick={() => void downloadShareCard(verse, takeaway, {
          translation,
          tagline: copy.tagline,
          speaker: speakerCopy(preferredLanguage, verse.speaker),
        }).then(() => {
          trackVerseShared("save_image", verse.id);
          notify(copy.cardSaved);
        })}>
          {copy.saveImage}
        </button>
      </div>
    </section>
  );
}
