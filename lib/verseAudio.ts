import { paidFetch } from "./billingClient";
import {
  END_BELL_GAIN,
  END_BELL_SECONDS,
  START_BELL_GAIN,
  START_BELL_SECONDS,
  VOICE_START_DELAY,
  scheduleTempleBell,
  startTanpura,
  type Stoppable,
  type TanpuraHandle,
} from "./chantSounds";
import { pronounceRequestPath } from "./pronounce";

export type VerseAudioStatus = "idle" | "loading" | "playing" | "unavailable";

type Listener = () => void;

type Session = {
  verseId: string;
  sources: Stoppable[];
  drone: TanpuraHandle | null;
  timers: number[];
  objectUrl: string | null;
  htmlAudio: HTMLAudioElement | null;
};

let audioContext: AudioContext | null = null;
let session: Session | null = null;
let activeId: string | null = null;
let status: VerseAudioStatus = "idle";
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

function setStatus(next: VerseAudioStatus, verseId: string | null = activeId) {
  status = next;
  activeId = verseId;
  emit();
}

export function verseAudioSnapshot(): { verseId: string | null; status: VerseAudioStatus } {
  return { verseId: activeId, status };
}

export function subscribeVerseAudio(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

/** Call from the tap handler so iOS Safari treats later playback as unlocked. */
export function unlockVerseAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    /* unlocking is best effort */
  }
}

function clearSession(keepStatus = false) {
  if (!session) {
    if (!keepStatus) setStatus("idle", null);
    return;
  }
  const current = session;
  session = null;
  for (const timer of current.timers) window.clearTimeout(timer);
  for (const source of current.sources) {
    try {
      source.stop();
    } catch {
      /* already stopped */
    }
  }
  current.drone?.stop();
  if (current.htmlAudio) {
    current.htmlAudio.pause();
    current.htmlAudio.removeAttribute("src");
    current.htmlAudio.load();
  }
  if (current.objectUrl) URL.revokeObjectURL(current.objectUrl);
  if (!keepStatus) setStatus("idle", null);
}

export function stopVerseAudio(): void {
  clearSession(false);
}

function finishSession(verseId: string) {
  if (!session || session.verseId !== verseId) return;
  const ctx = audioContext;
  const now = ctx?.currentTime ?? 0;
  session.drone?.fadeOut(now, 0.7);
  if (ctx) {
    const bells = scheduleTempleBell(ctx, ctx.destination, now + 0.08, {
      frequency: 740,
      duration: END_BELL_SECONDS,
      peak: END_BELL_GAIN,
    });
    session.sources.push(...bells);
  }
  const wait = window.setTimeout(() => {
    if (session?.verseId === verseId) stopVerseAudio();
  }, Math.round((END_BELL_SECONDS + 0.2) * 1000));
  session.timers.push(wait);
}

async function playDecodedVoice(verseId: string, bytes: ArrayBuffer, current: Session): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx || session !== current) return;
  if (ctx.state === "suspended") await ctx.resume();
  const buffer = await ctx.decodeAudioData(bytes.slice(0));
  if (session !== current) return;

  const startAt = ctx.currentTime + VOICE_START_DELAY;
  const voice = ctx.createBufferSource();
  const voiceGain = ctx.createGain();
  voice.buffer = buffer;
  voiceGain.gain.setValueAtTime(1, startAt);
  voice.connect(voiceGain);
  voiceGain.connect(ctx.destination);
  voice.start(startAt);
  current.sources.push(voice);

  const drone = startTanpura(ctx, ctx.destination, startAt);
  drone.fadeIn(startAt, 1.15);
  current.drone = drone;
  current.sources.push(...drone.nodes);

  voice.onended = () => {
    if (session === current) finishSession(verseId);
  };
  setStatus("playing", verseId);
}

function playHtmlFallback(verseId: string, blob: Blob, current: Session): void {
  const player = new Audio();
  player.preload = "auto";
  player.setAttribute("playsinline", "true");
  const url = URL.createObjectURL(blob);
  current.htmlAudio = player;
  current.objectUrl = url;
  player.src = url;
  player.addEventListener("playing", () => {
    if (session === current) setStatus("playing", verseId);
  });
  player.addEventListener("ended", () => {
    if (session === current) finishSession(verseId);
  });
  player.addEventListener("error", () => {
    if (session === current) {
      clearSession(true);
      setStatus("unavailable", verseId);
    }
  });
  const play = player.play();
  if (play && typeof play.then === "function") {
    play.catch(() => {
      if (session === current) {
        clearSession(true);
        setStatus("unavailable", verseId);
      }
    });
  }
}

/**
 * Starts or stops one verse. Call this directly from the tap handler so iOS
 * Safari still treats playback as a user gesture.
 */
export function toggleVerseAudio(verseId: string): void {
  if (typeof window === "undefined") return;
  unlockVerseAudio();
  if (activeId === verseId && (status === "playing" || status === "loading") && session) {
    stopVerseAudio();
    return;
  }
  stopVerseAudio();

  const current: Session = {
    verseId,
    sources: [],
    drone: null,
    timers: [],
    objectUrl: null,
    htmlAudio: null,
  };
  session = current;
  setStatus("loading", verseId);

  const ctx = getAudioContext();
  if (ctx) {
    const bells = scheduleTempleBell(ctx, ctx.destination, ctx.currentTime, {
      frequency: 620,
      duration: START_BELL_SECONDS,
      peak: START_BELL_GAIN,
    });
    current.sources.push(...bells);
  }

  void paidFetch(pronounceRequestPath(verseId))
    .then(async (response) => {
      if (session !== current) return;
      if (!response.ok) {
        clearSession(true);
        setStatus("unavailable", verseId);
        return;
      }
      const blob = await response.blob();
      if (session !== current) return;
      try {
        const bytes = await blob.arrayBuffer();
        if (session !== current) return;
        await playDecodedVoice(verseId, bytes, current);
      } catch {
        if (session !== current) return;
        playHtmlFallback(verseId, blob, current);
      }
    })
    .catch(() => {
      if (session === current) {
        clearSession(true);
        setStatus("unavailable", verseId);
      }
    });
}

export function resetVerseAudioForTests(): void {
  clearSession(false);
  audioContext = null;
  activeId = null;
  status = "idle";
  listeners.clear();
}
