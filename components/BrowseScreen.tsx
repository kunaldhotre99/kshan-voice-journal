"use client";

import { useMemo, useState } from "react";
import { PronounceButton } from "@/components/PronounceButton";
import { searchShlokas } from "@/lib/browse";
import { citation } from "@/lib/shlokas";
import type { Shloka, VerseKind } from "@/lib/types";

const CHAPTERS = [
  "The field",
  "The way",
  "Action",
  "Knowledge",
  "Letting go",
  "Meditation",
  "Knowing",
  "What lasts",
  "The secret",
  "Splendor",
  "The vision",
  "Devotion",
  "The field within",
  "The qualities",
  "The supreme",
  "Two natures",
  "Faith",
  "Freedom",
];

export function BrowseScreen() {
  const [text, setText] = useState("");
  const [chapter, setChapter] = useState<number | "all">("all");
  const [kind, setKind] = useState<VerseKind | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const results = useMemo(() => searchShlokas({ text, chapter, kind }), [text, chapter, kind]);
  const open = results.find((verse) => verse.id === openId) ?? null;

  return (
    <section className="screen" data-screen="gita">
      <p className="eyebrow">All 700</p>
      <h1 className="display">Read the Gita.</h1>
      <p className="lede">
        Every verse is here. A moment from the day is matched only to a guidance verse. The battlefield and the questions stay in the book.
      </p>
      {!open && (
      <label className="search">
        <span className="section-label">Search</span>
        <input
          className="ph-no-capture"
          data-ph-no-capture="true"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpenId(null);
          }}
          placeholder="A word, a feeling, or 2.47"
          enterKeyHint="search"
        />
      </label>
      )}
      {!open && (
      <div className="seg three" role="tablist" aria-label="Kind of verse">
        <button type="button" className={kind === "all" ? "on" : ""} onClick={() => setKind("all")}>All</button>
        <button type="button" className={kind === "guidance" ? "on" : ""} onClick={() => setKind("guidance")}>Guidance</button>
        <button type="button" className={kind === "narrative" ? "on" : ""} onClick={() => setKind("narrative")}>Narrative</button>
      </div>
      )}
      {!open && (
      <div className="scroller chapters" aria-label="Chapters">
        <button type="button" className={chapter === "all" ? "chip on" : "chip"} onClick={() => setChapter("all")}>All</button>
        {CHAPTERS.map((name, index) => {
          const number = index + 1;
          return (
            <button
              key={name}
              type="button"
              className={chapter === number ? "chip on" : "chip"}
              onClick={() => setChapter(number)}
            >
              {number} {name}
            </button>
          );
        })}
      </div>
      )}
      {open ? <VerseReading verse={open} onBack={() => setOpenId(null)} /> : (
        <>
      <p className="hint count-line">{results.length} {results.length === 1 ? "verse" : "verses"}</p>
        <div className="stack">
          {results.slice(0, 40).map((verse) => (
            <button key={verse.id} type="button" className="row" onClick={() => setOpenId(verse.id)}>
              <span className="row-body">
                <span className="row-kicker">{verse.id} · {verse.kind} · {verse.speaker}</span>
                <span className="row-title">{verse.translation}</span>
              </span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          ))}
          {results.length > 40 && <p className="hint">Showing the first 40. Narrow the search to see the rest.</p>}
          {results.length === 0 && (
            <div className="card empty-card">
              <p className="empty-title">Nothing matches that.</p>
              <p>Try another word, a feeling, or a verse number such as 2.47.</p>
            </div>
          )}
        </div>
        </>
      )}
    </section>
  );
}

function VerseReading({ verse, onBack }: { verse: Shloka; onBack: () => void }) {
  return (
    <div>
      <button type="button" className="back" onClick={onBack}><span aria-hidden="true">‹</span> Library</button>
      <article className="card verse">
        <p className="kicker">{citation(verse)} · {verse.speaker} · {verse.kind}</p>
        <div className="deva-row">
          <p className="deva" lang="sa">{verse.devanagari}</p>
          <PronounceButton verseId={verse.id} />
        </div>
        <p className="reading">{verse.reading}</p>
        <p className="translation">{verse.translation}</p>
      </article>
      <article className="card carry">
        <p className="kicker">To carry</p>
        <p>{verse.takeaway.replaceAll("{topic}", verse.topicFallback)}</p>
      </article>
    </div>
  );
}
