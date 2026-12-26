export type TodayRecorderPhase = "idle" | "recording" | "transcribing";

export type TodayStatusCopy = {
  transcribing: string;
  listening: string;
  tapSpeak: string;
  tapOrWrite: string;
};

/** One calm status line under the orb. Recording uses the live wave line instead. */
export function todayHintLine(
  phase: TodayRecorderPhase,
  speechSupported: boolean,
  copy: TodayStatusCopy,
): string | null {
  if (phase === "transcribing") return copy.transcribing;
  if (phase === "recording") return null;
  return speechSupported ? copy.tapSpeak : copy.tapOrWrite;
}

export function todayLiveLine(phase: TodayRecorderPhase, copy: TodayStatusCopy): string | null {
  return phase === "recording" ? copy.listening : null;
}
