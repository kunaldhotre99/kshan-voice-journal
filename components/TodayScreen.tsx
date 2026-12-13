"use client";

import { useState } from "react";
import { dayLabel, formatLongDate, formatTime, greeting } from "@/lib/format";
import { getShloka } from "@/lib/shlokas";
import { SAMPLE_MINUTES } from "@/lib/samples";
import type { Entry, EntrySource } from "@/lib/types";
import { MOOD_COLOR } from "@/lib/types";
import { Mark } from "./Mark";
import { useMinuteRecorder } from "./useRecorder";

const RING_R = 104;
const RING_C = 2 * Math.PI * RING_R;

export function TodayScreen({
  now,
  entries,
  saving,
  onCreate,
  onOpen,
  onLoadSample,
}: {
  now: Date;
  entries: Entry[];
  saving: boolean;
  onCreate: (text: string, source: EntrySource, seconds?: number) => Promise<void>;
  onOpen: (id: string) => void;
  onLoadSample: () => void;
}) {
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const recorder = useMinuteRecorder(
    (text, seconds) => {
      void onCreate(text, "voice", seconds);
    },
    (message) => {
      setNote(message);
      setCompose(true);
    },
  );

  const recent = entries.slice(0, 4);

  return (
    <section className="screen" data-screen="today">
      <header className="top">
        <div className="brand">
          <Mark />
          <div>
            <p className="brand-name">Kshan</p>
            <p className="brand-sub">A minute with the Gita</p>
          </div>
        </div>
        <p className="dateline">{formatLongDate(now)}</p>
      </header>

      {compose ? (
        <div className="compose">
          <p className="eyebrow">Write this minute</p>
          <h1 className="display">Ordinary words are enough.</h1>
          {note && <p className="note">{note}</p>}
          <textarea
            className="ph-no-capture"
            data-ph-no-capture="true"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="What happened, without polishing it."
            rows={6}
            maxLength={1200}
            autoFocus
          />
          <div className="row-actions">
            <button type="button" className="btn primary" disabled={!draft.trim() || saving} onClick={() => void onCreate(draft, "text")}>
              Find the verse
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setCompose(false);
                setNote(null);
              }}
            >
              Back
            </button>
          </div>
          <p className="section-label">Or begin from a sample day</p>
          <div className="stack">
            {SAMPLE_MINUTES.map((sample) => (
              <button key={sample.id} type="button" className="row" data-testid={`sample-${sample.id}`} onClick={() => void onCreate(sample.text, "text")} disabled={saving}>
                <span className="row-body">
                  <span className="row-title">{sample.label}</span>
                  <span className="row-kicker">{sample.detail}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className="eyebrow">{greeting(now)}</p>
          <h1 className="display">Say the day as it was.</h1>
          <p className="lede">Sixty seconds. One verse, chosen for what you actually said. No account — it stays on this phone.</p>

          <div className={recorder.recording ? "stage is-on" : "stage"}>
            <svg className="ring" viewBox="0 0 240 240" aria-hidden="true">
              <circle cx="120" cy="120" r={RING_R} className="ring-track" />
              <circle
                ref={recorder.ringRef}
                cx="120"
                cy="120"
                r={RING_R}
                className="ring-value"
                data-c={RING_C}
                strokeDasharray={RING_C}
                strokeDashoffset={0}
                transform="rotate(-90 120 120)"
              />
            </svg>
            <button
              type="button"
              className={recorder.recording ? "record is-on" : "record"}
              data-testid="record"
              aria-pressed={recorder.recording}
              aria-label={recorder.recording ? "Finish the minute" : "Begin a 60 second recording"}
              disabled={saving}
              onClick={() => (recorder.recording ? recorder.stop() : void recorder.start())}
            >
              {recorder.recording ? (
                <>
                  <span ref={recorder.numberRef} className="record-num">60</span>
                  <span className="record-unit">sec</span>
                </>
              ) : (
                <>
                  <span className="record-word">Begin</span>
                  <span className="record-unit">60 sec</span>
                </>
              )}
            </button>
          </div>
          <p className="hint">{recorder.recording ? "Tap to finish" : recorder.speechSupported ? "Tap once. Speak as you would to someone who loves you." : "Tap for the minute, or write it below."}</p>

          {recorder.recording && (
            <div className="live ph-no-capture" data-ph-no-capture="true" aria-live="polite">
              <div className="wave" aria-hidden="true">
                {recorder.bars.map((level, index) => (
                  <i key={index} style={{ transform: `scaleY(${level})` }} />
                ))}
              </div>
              <p>
                {recorder.live || "Listening…"}
                {recorder.interim ? <em> {recorder.interim}</em> : null}
              </p>
            </div>
          )}

          <div className="split">
            <button type="button" className="btn ghost" onClick={() => { setNote(null); setCompose(true); }}>
              Write instead
            </button>
          </div>

          <p className="section-label">Try a minute immediately</p>
          <div className="stack">
            {SAMPLE_MINUTES.map((sample) => (
              <button key={sample.id} type="button" className="row" data-testid={`sample-${sample.id}`} onClick={() => void onCreate(sample.text, "text")} disabled={saving}>
                <span className="row-body">
                  <span className="row-title">{sample.label}</span>
                  <span className="row-kicker">{sample.detail}</span>
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            ))}
          </div>

          <div className="recent-head">
            <p className="section-label">Recent</p>
            {entries.length === 0 && (
              <button type="button" className="text-btn" data-testid="load-sample" onClick={onLoadSample}>
                Load 14-day sample
              </button>
            )}
          </div>
          {recent.length === 0 ? (
            <p className="empty">Your minutes will gather here, on this phone.</p>
          ) : (
            <div className="stack">
              {recent.map((entry) => {
                const verse = getShloka(entry.verseId);
                return (
                  <button key={entry.id} type="button" className="row" onClick={() => onOpen(entry.id)}>
                    <span className="dot" style={{ background: MOOD_COLOR[entry.mood] }} />
                    <span className="row-body">
                      <span className="row-title">{entry.text}</span>
                      <span className="row-kicker">
                        {dayLabel(entry.createdAt, now)} · {formatTime(entry.createdAt)} · {entry.mood}
                        {verse ? ` · ${verse.chapter}.${verse.verse}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
