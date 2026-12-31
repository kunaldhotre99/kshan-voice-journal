"use client";

import { useEffect, useState } from "react";
import { currentHistoryState, overlayState, pushNav, registerOverlay, todayState } from "@/lib/appNav";
import { dayLabel, formatLongDate, formatTime, greeting } from "@/lib/format";
import { detectInAppBrowser } from "@/lib/browser";
import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { moodLabel } from "@/lib/mood";
import { getShloka } from "@/lib/shlokas";
import { todayHintLine, todayLiveLine } from "@/lib/todayStatus";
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
  entitled = true,
}: {
  now: Date;
  entries: Entry[];
  saving: boolean;
  onCreate: (text: string, source: EntrySource, seconds?: number, matchingText?: string) => Promise<void>;
  onOpen: (id: string) => void;
  firstName?: string;
  signedIn?: boolean;
  preferredLanguage: PreferredLanguage;
  entitled?: boolean;
}) {
  const copy = copyFor(preferredLanguage);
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

  useEffect(() => {
    if (!compose) return;
    const current = currentHistoryState() ?? todayState();
    if (current.overlay !== "compose") pushNav(overlayState({ ...current, view: "today" }, "compose"));
    return registerOverlay("compose", () => {
      setCompose(false);
      setNote(null);
    });
  }, [compose]);

  function closeCompose() {
    if (currentHistoryState()?.overlay === "compose") {
      window.history.back();
      return;
    }
    setCompose(false);
    setNote(null);
  }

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
  const phase = recorder.transcribing ? "transcribing" : recorder.recording ? "recording" : "idle";
  const hint = todayHintLine(phase, recorder.speechSupported, copy);
  const liveLine = todayLiveLine(phase, copy);

  return (
    <section className="screen" data-screen="today">
      <header className="top">
        <div className="brand">
          <Mark />
          <div>
            <p className="brand-name">{copy.brandName}</p>
            <p className="brand-sub">{copy.tagline}</p>
          </div>
        </div>
        <p className="dateline">{formatLongDate(now, preferredLanguage)}</p>
      </header>

      {compose ? (
        <div className="compose">
          <p className="eyebrow">{copy.writeThisMoment}</p>
          <h1 className="display">{copy.ordinaryWords}</h1>
          {note && <p className="note">{note}</p>}
          <textarea
            className="ph-no-capture"
            data-ph-no-capture="true"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={copy.writePlaceholder}
            rows={6}
            maxLength={1200}
            autoFocus
          />
          <div className="row-actions">
            <button type="button" className="btn primary" disabled={!draft.trim() || busy} onClick={() => void onCreate(draft, "text")}>
              {entitled ? copy.findTheVerse : copy.saveMoment}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={closeCompose}
            >
              {copy.back}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="eyebrow">{greeting(now, signedIn ? firstName : undefined, preferredLanguage)}</p>
          <h1 className="display">{entitled ? copy.todayTitle : copy.freeTodayTitle}</h1>
          <p className="lede">{entitled ? copy.todayLede : copy.freeTodayLede}</p>

          {inApp ? (
            <div className="inapp-tip" data-testid="inapp-tip">
              <p>{copy.inAppTip}</p>
              <div className="row-actions">
                <button type="button" className="btn ghost" data-testid="copy-link" onClick={() => void copyLink()}>
                  {copied ? copy.linkCopied : copy.copyLink}
                </button>
                <button type="button" className="btn ghost" onClick={() => { setNote(null); setCompose(true); }}>
                  {copy.writeInstead}
                </button>
              </div>
            </div>
          ) : null}

          {entitled ? (
          <>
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
              aria-label={recorder.recording ? copy.finishMoment : copy.beginRecording}
              disabled={busy}
              onClick={() => (recorder.recording ? recorder.stop() : void recorder.start())}
            >
              {recorder.recording ? (
                <>
                  <span ref={recorder.numberRef} className="record-num">60</span>
                  <span className="record-unit">{copy.sixtySec}</span>
                </>
              ) : (
                <>
                  <span className="record-word">{copy.begin}</span>
                  <span className="record-unit">{copy.sixtySec}</span>
                </>
              )}
            </button>
          </div>
          {hint ? (
            <p className="hint" role={recorder.transcribing ? "status" : undefined} data-testid="today-status">
              {hint}
            </p>
          ) : null}

          {recorder.recording && liveLine ? (
            <div className="live ph-no-capture" data-ph-no-capture="true" aria-live="polite">
              <div className={recorder.cssWave ? "wave is-css" : "wave"} aria-hidden="true">
                {recorder.bars.map((level, index) => (
                  <i key={index} style={recorder.cssWave ? undefined : { transform: `scaleY(${level})` }} />
                ))}
              </div>
              <p data-testid="today-listening">{liveLine}</p>
            </div>
          ) : null}
          </>
          ) : (
            <p className="fine">{copy.voiceNeedsPlus}</p>
          )}

          <div className="split">
            <button type="button" className={entitled ? "btn ghost" : "btn primary"} disabled={recorder.recording || recorder.transcribing} onClick={() => { setNote(null); setCompose(true); }}>
              {copy.writeInstead}
            </button>
          </div>

          <p className="section-label">{copy.recent}</p>
          {recent.length === 0 ? (
            <div className="card empty-card">
              <p className="kicker">{copy.journalKicker}</p>
              <p className="empty-title">{copy.noMomentsYet}</p>
              <p>{copy.noMomentsBody}</p>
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
                        {dayLabel(entry.createdAt, now, preferredLanguage)} · {formatTime(entry.createdAt, preferredLanguage)} · {moodLabel(entry, preferredLanguage)}
                        {entitled && verse && !entry.verseLocked ? ` · ${verse.chapter}.${verse.verse}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="fine boundary-footer" data-testid="boundary-footer">{copy.boundaryFooter}</p>
        </>
      )}
    </section>
  );
}
