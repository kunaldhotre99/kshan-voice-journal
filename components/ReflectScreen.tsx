"use client";

import { trackVerseShared } from "@/components/analytics";
import { downloadShareCard } from "@/components/shareImage";
import { dayLabel, formatTime } from "@/lib/format";
import { RATE_LIMIT_NOTE, reflectionSourceLine } from "@/lib/reflect";
import { getShloka } from "@/lib/shlokas";
import { sharePlainText } from "@/lib/share";
import type { Entry, Mood } from "@/lib/types";
import { MOOD_COLOR, MOODS, THEME_LABEL } from "@/lib/types";

export function ReflectScreen({
  entry,
  now,
  onBack,
  onMood,
  onChoose,
  notify,
}: {
  entry: Entry;
  now: Date;
  onBack: () => void;
  onMood: (id: string, mood: Mood) => void;
  onChoose: (id: string, verseId: string) => void;
  notify: (message: string) => void;
}) {
  const verse = getShloka(entry.verseId);
  if (!verse) {
    return (
      <section className="screen" data-screen="reflect">
        <button type="button" className="back" onClick={onBack}>Today</button>
        <p>This verse is no longer in the library.</p>
      </section>
    );
  }

  async function share() {
    const text = sharePlainText(verse!, entry.takeaway);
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
    notify("Copied — ready for WhatsApp");
  }

  return (
    <section className="screen" data-screen="reflect">
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> Today
      </button>
      <p className="eyebrow">
        {dayLabel(entry.createdAt, now)} · {formatTime(entry.createdAt)}
        {entry.source === "voice" ? " · voice" : ""}
      </p>

      <div className="scroller" role="listbox" aria-label="Mood">
        {MOODS.map((mood) => (
          <button
            key={mood}
            type="button"
            role="option"
            aria-selected={entry.mood === mood}
            className={entry.mood === mood ? "pill on" : "pill"}
            style={{ ["--mood" as string]: MOOD_COLOR[mood] }}
            onClick={() => onMood(entry.id, mood)}
          >
            <i />
            {mood}
          </button>
        ))}
      </div>

      <article className="verse">
        <p className="kicker">
          Chapter {verse.chapter} · Verse {verse.verse}
          <span> · {verse.speaker}</span>
        </p>
        <h1 className="display verse-title">Today’s verse</h1>
        <p className="deva" lang="sa">
          {verse.devanagari}
        </p>
        <p className="reading">{verse.reading}</p>
        <p className="translation">{verse.translation}</p>
      </article>

      {entry.alternates && entry.alternates.length > 0 ? (
        <div className="more-verses">
          <p className="kicker">More verses for this moment</p>
          <div className="alt-row">
            {entry.alternates.slice(0, 2).map((alternate) => {
              const neighbour = getShloka(alternate.verseId);
              if (!neighbour) return null;
              const theme = THEME_LABEL[neighbour.themes[0]] ?? neighbour.themes[0];
              return (
                <button
                  key={alternate.verseId}
                  type="button"
                  className="alt-chip"
                  data-testid={`alternate-${alternate.verseId}`}
                  onClick={() => onChoose(entry.id, alternate.verseId)}
                >
                  <strong>{neighbour.chapter}.{neighbour.verse}</strong>
                  <span>{theme}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <blockquote className="carry">
        <p className="kicker">To carry</p>
        <p>{entry.takeaway}</p>
      </blockquote>

      <div className="explain">
        <p className="kicker">For this minute</p>
        <p>{entry.explanation}</p>
      </div>

      <p className="badge">{reflectionSourceLine(entry.reflectionSource, entry.retrievalEngine)}</p>
      {entry.rateLimited ? <p className="fine rate-note">{RATE_LIMIT_NOTE}</p> : null}

      <div className="row-actions">
        <button type="button" className="btn primary" onClick={() => void share()}>
          Share verse
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => void downloadShareCard(verse, entry.takeaway).then(() => {
            trackVerseShared("save_image", verse.id);
            notify("Card saved");
          })}
        >
          Save image
        </button>
      </div>
    </section>
  );
}
