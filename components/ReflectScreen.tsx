"use client";

import { useState } from "react";
import { downloadShareCard } from "@/components/shareImage";
import { dayLabel, formatTime } from "@/lib/format";
import { getShloka } from "@/lib/shlokas";
import { sharePlainText } from "@/lib/share";
import type { Entry, Mood } from "@/lib/types";
import { MOOD_COLOR, MOODS } from "@/lib/types";

export function ReflectScreen({
  entry,
  now,
  onBack,
  onMood,
  notify,
}: {
  entry: Entry;
  now: Date;
  onBack: () => void;
  onMood: (id: string, mood: Mood) => void;
  notify: (message: string) => void;
}) {
  const verse = getShloka(entry.verseId);
  const [sourceSpelling, setSourceSpelling] = useState(false);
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
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    await navigator.clipboard.writeText(text);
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
        <p className="reading">{sourceSpelling ? verse.transliteration : verse.reading}</p>
        <button type="button" className="text-btn" onClick={() => setSourceSpelling((value) => !value)}>
          {sourceSpelling ? "Show the reading" : "Show source spelling"}
        </button>
        <p className="translation">{verse.translation}</p>
      </article>

      <blockquote className="carry">
        <p className="kicker">To carry</p>
        <p>{entry.takeaway}</p>
      </blockquote>

      <div className="explain">
        <p className="kicker">For this minute</p>
        <p>{entry.explanation}</p>
      </div>

      <p className="badge">
        Verified verse from the Gita library
        {entry.reflectionSource === "model" ? " · wording from the reflection model" : " · written on this phone"}
      </p>

      <div className="row-actions">
        <button type="button" className="btn primary" onClick={() => void share()}>
          Share verse
        </button>
        <button type="button" className="btn ghost" onClick={() => void downloadShareCard(verse, entry.takeaway).then(() => notify("Card saved"))}>
          Save image
        </button>
      </div>
    </section>
  );
}
