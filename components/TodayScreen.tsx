"use client";

import { useEffect, useState } from "react";
import { dayLabel, formatLongDate, formatTime, greeting } from "@/lib/format";
import { detectInAppBrowser } from "@/lib/browser";
import type { PreferredLanguage } from "@/lib/language";
import { moodLabel } from "@/lib/mood";
import { getShloka } from "@/lib/shlokas";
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
  firstName,
  signedIn,
  preferredLanguage,
}: {
  now: Date;
  entries: Entry[];
  saving: boolean;
  onCreate: (text: string, source: EntrySource, seconds?: number, matchingText?: string) => Promise<void>;
  onOpen: (id: string) => void;
  firstName?: string;
  signedIn?: boolean;
  preferredLanguage: PreferredLanguage;
}) {
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);
  const recorder = useMinuteRecorder(
    (text, seconds, matchingText) => {
      void onCreate(text, "voice", seconds, matchingText);
    },
    (message) => {
      setNote(message);
      setCompose(true);
    },
    preferredLanguage,
  );

  useEffect(() => {
    setInApp(Boolean(detectInAppBrowser(navigator.userAgent)));
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const recent = entries.slice(0, 4);
  const busy = saving || recorder.transcribing;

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
          <p className="eyebrow">Write this moment</p>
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
            <button type="button" className="btn primary" disabled={!draft.trim() || busy} onClick={() => void onCreate(draft, "text")}>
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
        </div>
      ) : (
        <>
          <p className="eyebrow">{greeting(now, signedIn ? firstName : undefined)}</p>
          <h1 className="display">Say the day as it was.</h1>
          <p className="lede">Sixty seconds. One verse, chosen for what you actually said. Private to your journal.</p>

          {inApp ? (
            <div className="inapp-tip" data-testid="inapp-tip">
              <p>If the microphone is blocked in this app, copy the link and open Kshan in Safari or Chrome. You can also write instead.</p>
              <div className="row-actions">
                <button type="button" className="btn ghost" data-testid="copy-link" onClick={() => void copyLink()}>
                  {copied ? "Link copied" : "Copy Link"}
                </button>
                <button type="button" className="btn ghost" onClick={() => { setNote(null); setCompose(true); }}>
                  Write instead
                </button>
              </div>
            </div>
          ) : null}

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
              aria-label={recorder.recording ? "Finish the moment" : "Begin a 60 second recording"}
              disabled={busy}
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
          <p className="hint">
            {recorder.transcribing
              ? "Transcribing your moment..."
              : recorder.recording
                ? "Listening..."
                : recorder.speechSupported
                  ? "Tap once. Speak as you would to someone who loves you."
                  : "Tap for the moment, or write it below."}
          </p>

          {recorder.recording && (
            <div className="live ph-no-capture" data-ph-no-capture="true" aria-live="polite">
              <div className={recorder.cssWave ? "wave is-css" : "wave"} aria-hidden="true">
                {recorder.bars.map((level, index) => (
                  <i key={index} style={recorder.cssWave ? undefined : { transform: `scaleY(${level})` }} />
                ))}
              </div>
              <p>Listening...</p>
            </div>
          )}

          {recorder.transcribing ? (
            <p className="hint" role="status">Transcribing your moment...</p>
          ) : null}

          <div className="split">
            <button type="button" className="btn ghost" disabled={recorder.recording || recorder.transcribing} onClick={() => { setNote(null); setCompose(true); }}>
              Write instead
            </button>
          </div>

          <p className="section-label">Recent</p>
          {recent.length === 0 ? (
            <div className="card empty-card">
              <p className="kicker">Your journal</p>
              <p className="empty-title">No moments yet.</p>
              <p>When you speak or write a moment, it will wait here for you.</p>
            </div>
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
                        {dayLabel(entry.createdAt, now)} · {formatTime(entry.createdAt)} · {moodLabel(entry)}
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
