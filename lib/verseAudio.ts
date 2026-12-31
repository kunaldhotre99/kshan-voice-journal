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
  voiceBlob: Blob | null;
};

type AudioSessionHost = {
  audioSession?: { type: string };
};

const SILENT_WAV =
  "data:audio/wav;base64,UklGRmQBAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

export const MIX_CONTEXT_WAIT_MS = 400;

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

/** Debug-safe: step name and error message only. Never logs verse text, tokens, or URLs. */
export function logPlaybackIssue(step: string, error?: unknown): void {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (message) console.warn("[kshan-audio]", step, message);
  else console.warn("[kshan-audio]", step);
}

/** Safari 16.4+ can mark the page audio session as playback. */
export function enablePlaybackAudioSession(
  nav: AudioSessionHost | null | undefined = typeof navigator === "undefined" ? null : (navigator as AudioSessionHost),
): boolean {
  const audioSession = nav?.audioSession;
  if (!audioSession) return false;
  try {
    audioSession.type = "playback";
    return audioSession.type === "playback";
  } catch (error) {
    logPlaybackIssue("audio-session", error);
    return false;
  }
}

export function mixContextReady(state: string | undefined): boolean {
  return state === "running";
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioContext) audioContext = new Ctor();
    return audioContext;
  } catch (error) {
    logPlaybackIssue("audio-context", error);
    return null;
  }
}

function resumeContextSync(ctx: AudioContext): void {
  if (ctx.state === "suspended") {
    try {
      void ctx.resume();
    } catch (error) {
      logPlaybackIssue("context-resume", error);
    }
  }
}

/** Call from the tap handler so iOS Safari treats later playback as unlocked. */
export function unlockVerseAudio(): void {
  enablePlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return;
  resumeContextSync(ctx);
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch (error) {
    logPlaybackIssue("context-unlock", error);
  }
}

function createVoicePlayer(): HTMLAudioElement {
  const player = new Audio();
  player.preload = "auto";
  player.setAttribute("playsinline", "true");
  player.setAttribute("webkit-playsinline", "true");
  return player;
}

function unlockHtmlPlayer(player: HTMLAudioElement): void {
  try {
    player.src = SILENT_WAV;
    const play = player.play();
    if (play && typeof play.then === "function") play.catch(() => undefined);
  } catch (error) {
    logPlaybackIssue("html-unlock", error);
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

async function waitForMixContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (mixContextReady(ctx.state)) return ctx;
  resumeContextSync(ctx);
  try {
    await Promise.race([
      ctx.resume(),
      new Promise<void>((_, reject) => {
        window.setTimeout(() => reject(new Error("resume-timeout")), MIX_CONTEXT_WAIT_MS);
      }),
    ]);
  } catch (error) {
    logPlaybackIssue("context-wait", error);
  }
  return mixContextReady(ctx.state) ? ctx : null;
}

function scheduleStartBell(current: Session): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const bells = scheduleTempleBell(ctx, ctx.destination, ctx.currentTime, {
      frequency: 620,
      duration: START_BELL_SECONDS,
      peak: START_BELL_GAIN,
    });
    current.sources.push(...bells);
  } catch (error) {
    logPlaybackIssue("start-bell", error);
  }
}

async function startDroneIfPossible(current: Session): Promise<void> {
  if (current.drone || session !== current) return;
  const ctx = await waitForMixContext();
  if (!ctx || session !== current || current.drone) return;
  try {
    const drone = startTanpura(ctx, ctx.destination, ctx.currentTime);
    drone.fadeIn(ctx.currentTime, 1.15);
    current.drone = drone;
    current.sources.push(...drone.nodes);
  } catch (error) {
    logPlaybackIssue("drone", error);
  }
}

function finishSession(verseId: string) {
  if (!session || session.verseId !== verseId) return;
  const current = session;
  const ctx = audioContext;
  const mixReady = Boolean(ctx && mixContextReady(ctx.state));
  const now = ctx?.currentTime ?? 0;
  try {
    current.drone?.fadeOut(now, 0.7);
  } catch (error) {
    logPlaybackIssue("drone-fade", error);
  }
  if (ctx && mixReady) {
    try {
      const bells = scheduleTempleBell(ctx, ctx.destination, now + 0.08, {
        frequency: 740,
        duration: END_BELL_SECONDS,
        peak: END_BELL_GAIN,
      });
      current.sources.push(...bells);
    } catch (error) {
      logPlaybackIssue("end-bell", error);
    }
  }
  const waitMs = mixReady ? Math.round((END_BELL_SECONDS + 0.2) * 1000) : 80;
  const wait = window.setTimeout(() => {
    if (session?.verseId === verseId) stopVerseAudio();
  }, waitMs);
  current.timers.push(wait);
}

function markUnavailable(verseId: string, current: Session, step: string, error?: unknown) {
  if (session !== current) return;
  logPlaybackIssue(step, error);
  clearSession(true);
  setStatus("unavailable", verseId);
}

function decodeVoiceBytes(ctx: AudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("decode-timeout"));
    }, 2500);
    const succeed = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(buffer);
    };
    const fail = (error?: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(error instanceof Error ? error : new Error("decode-failed"));
    };
    try {
      const result = ctx.decodeAudioData(bytes.slice(0), succeed, fail);
      if (result && typeof result.then === "function") result.then(succeed, fail);
    } catch (error) {
      fail(error);
    }
  });
}

async function playDecodedLastResort(verseId: string, current: Session): Promise<boolean> {
  const blob = current.voiceBlob;
  if (!blob || session !== current) return false;
  const ctx = await waitForMixContext();
  if (!ctx || session !== current) return false;
  try {
    const bytes = await blob.arrayBuffer();
    if (session !== current) return false;
    const buffer = await decodeVoiceBytes(ctx, bytes);
    if (session !== current) return false;
    const voice = ctx.createBufferSource();
    const voiceGain = ctx.createGain();
    voice.buffer = buffer;
    voiceGain.gain.setValueAtTime(1, ctx.currentTime);
    voice.connect(voiceGain);
    voiceGain.connect(ctx.destination);
    voice.start(ctx.currentTime);
    current.sources.push(voice);
    voice.onended = () => {
      if (session === current) finishSession(verseId);
    };
    setStatus("playing", verseId);
    void startDroneIfPossible(current);
    return true;
  } catch (error) {
    logPlaybackIssue("decode-last-resort", error);
    return false;
  }
}

function playHtmlVoice(verseId: string, current: Session): void {
  const player = current.htmlAudio;
  const blob = current.voiceBlob;
  if (!player || !blob || session !== current) return;

  if (current.objectUrl) URL.revokeObjectURL(current.objectUrl);
  const url = URL.createObjectURL(blob);
  current.objectUrl = url;
  player.src = url;

  const onPlaying = () => {
    if (session !== current) return;
    setStatus("playing", verseId);
    void startDroneIfPossible(current);
  };
  player.addEventListener("playing", onPlaying);
  player.addEventListener("ended", () => {
    if (session === current) finishSession(verseId);
  });
  player.addEventListener("error", () => {
    void playDecodedLastResort(verseId, current).then((played) => {
      if (!played) markUnavailable(verseId, current, "html-error");
    });
  });

  const play = player.play();
  if (play && typeof play.then === "function") {
    play
      .then(() => {
        onPlaying();
      })
      .catch((error) => {
        logPlaybackIssue("html-play", error);
        void playDecodedLastResort(verseId, current).then((played) => {
          if (!played) markUnavailable(verseId, current, "html-play-failed", error);
        });
      });
  } else {
    onPlaying();
  }
}

function scheduleHtmlVoice(verseId: string, current: Session): void {
  const wait = window.setTimeout(() => {
    if (session !== current) return;
    try {
      playHtmlVoice(verseId, current);
    } catch (error) {
      logPlaybackIssue("html-voice", error);
      void playDecodedLastResort(verseId, current).then((played) => {
        if (!played) markUnavailable(verseId, current, "html-voice", error);
      });
    }
  }, Math.round(VOICE_START_DELAY * 1000));
  current.timers.push(wait);
}

/**
 * Starts or stops one verse. Call this directly from the tap handler so iOS
 * Safari still treats playback as a user gesture.
 */
export function toggleVerseAudio(verseId: string): void {
  if (typeof window === "undefined") return;

  enablePlaybackAudioSession();
  unlockVerseAudio();

  if (activeId === verseId && (status === "playing" || status === "loading") && session) {
    stopVerseAudio();
    return;
  }
  stopVerseAudio();

  const player = createVoicePlayer();
  const current: Session = {
    verseId,
    sources: [],
    drone: null,
    timers: [],
    objectUrl: null,
    htmlAudio: player,
    voiceBlob: null,
  };
  session = current;
  setStatus("loading", verseId);
  unlockHtmlPlayer(player);
  scheduleStartBell(current);

  void paidFetch(pronounceRequestPath(verseId))
    .then(async (response) => {
      if (session !== current) return;
      if (!response.ok) {
        markUnavailable(verseId, current, "pronounce-status", String(response.status));
        return;
      }
      const blob = await response.blob();
      if (session !== current) return;
      current.voiceBlob = blob;
      scheduleHtmlVoice(verseId, current);
    })
    .catch((error) => {
      markUnavailable(verseId, current, "pronounce-fetch", error);
    });
}

export function resetVerseAudioForTests(): void {
  clearSession(false);
  audioContext = null;
  activeId = null;
  status = "idle";
  listeners.clear();
}
