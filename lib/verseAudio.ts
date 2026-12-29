import { paidFetch } from "./billingClient";

export type VerseAudioStatus = "idle" | "loading" | "playing" | "unavailable";

type Listener = () => void;

let audio: HTMLAudioElement | null = null;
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

export function stopVerseAudio(): void {
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  audio = null;
  setStatus("idle", null);
}

function bind(player: HTMLAudioElement, verseId: string) {
  player.addEventListener("playing", () => {
    if (audio === player) setStatus("playing", verseId);
  });
  player.addEventListener("ended", () => {
    if (audio === player) stopVerseAudio();
  });
  player.addEventListener("error", () => {
    if (audio === player) {
      audio = null;
      setStatus("unavailable", verseId);
    }
  });
}

/**
 * Starts or stops one verse. Call this directly from the tap handler so iOS
 * Safari still treats playback as a user gesture.
 */
export function toggleVerseAudio(verseId: string): void {
  if (typeof window === "undefined") return;
  if (activeId === verseId && (status === "playing" || status === "loading") && audio) {
    stopVerseAudio();
    return;
  }
  stopVerseAudio();
  const player = new Audio();
  player.preload = "auto";
  player.setAttribute("playsinline", "true");
  audio = player;
  bind(player, verseId);
  setStatus("loading", verseId);
  const unlock = player.play();
  if (unlock && typeof unlock.then === "function") unlock.catch(() => undefined);
  void paidFetch(`/api/pronounce?verseId=${encodeURIComponent(verseId)}`)
    .then(async (response) => {
      if (audio !== player) return;
      if (!response.ok) {
        audio = null;
        setStatus("unavailable", verseId);
        return;
      }
      const blob = await response.blob();
      if (audio !== player) return;
      player.src = URL.createObjectURL(blob);
      const play = player.play();
      if (play && typeof play.then === "function") {
        play.catch(() => {
          if (audio === player) {
            audio = null;
            setStatus("unavailable", verseId);
          }
        });
      }
    })
    .catch(() => {
      if (audio === player) {
        audio = null;
        setStatus("unavailable", verseId);
      }
    });
}

export function resetVerseAudioForTests(): void {
  audio = null;
  activeId = null;
  status = "idle";
  listeners.clear();
}
