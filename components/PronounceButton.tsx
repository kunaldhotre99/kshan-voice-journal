"use client";

import { useEffect, useState } from "react";
import { copyFor, fillCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { subscribeVerseAudio, toggleVerseAudio, verseAudioSnapshot, type VerseAudioStatus } from "@/lib/verseAudio";

export function PronounceButton({
  verseId,
  label,
  preferredLanguage = "en",
}: {
  verseId: string;
  label?: string;
  preferredLanguage?: PreferredLanguage;
}) {
  const copy = copyFor(preferredLanguage);
  const [snap, setSnap] = useState(verseAudioSnapshot);

  useEffect(() => subscribeVerseAudio(() => setSnap(verseAudioSnapshot())), []);

  const mine = snap.verseId === verseId;
  const status: VerseAudioStatus = mine ? snap.status : "idle";
  const playing = status === "playing" || status === "loading";
  const name = label ?? fillCopy(copy.hearVerse, { id: verseId });

  return (
    <>
      <button
        type="button"
        className={playing ? "speak is-on" : "speak"}
        data-testid={`pronounce-${verseId}`}
        aria-label={playing ? fillCopy(copy.stopRecitation, { id: verseId }) : name}
        aria-pressed={playing}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          toggleVerseAudio(verseId);
        }}
      >
        {status === "loading" ? <span className="speak-wait" aria-hidden="true" /> : <SpeakerIcon playing={status === "playing"} />}
      </button>
      {status === "unavailable" ? <span className="speak-note">{copy.recitationUnavailable}</span> : null}
    </>
  );
}

function SpeakerIcon({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 9.5h3.2L12 6.2v11.6L7.7 14.5H4.5z" fill="currentColor" />
      <path d="M15.2 9.2a3.4 3.4 0 0 1 0 5.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M17.4 7.2a6 6 0 0 1 0 9.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
