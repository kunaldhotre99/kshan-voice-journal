export const MAX_AUDIO_BYTES = Math.floor(3.5 * 1024 * 1024);
export const MIN_AUDIO_BYTES = 256;
export const RECORDING_BITRATE = 28000;
export const RECORDING_MAX_SECONDS = 60;

export const RECORDER_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mpeg",
] as const;

const ALLOWED_MIME = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/x-m4a",
  "audio/m4a",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "video/webm",
]);

export type AudioKind = {
  mime: string;
  extension: string;
  openaiType: string;
};

export function normalizeMimeType(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function classifyAudioMime(raw: string | null | undefined): AudioKind | null {
  const mime = normalizeMimeType(raw);
  if (!mime || !ALLOWED_MIME.has(mime)) return null;
  if (mime === "audio/webm" || mime === "video/webm") {
    return { mime: "audio/webm", extension: "webm", openaiType: "audio/webm" };
  }
  if (mime === "audio/mp4" || mime === "audio/aac" || mime === "audio/x-m4a" || mime === "audio/m4a") {
    return { mime, extension: "mp4", openaiType: "audio/mp4" };
  }
  if (mime === "audio/ogg") return { mime, extension: "ogg", openaiType: "audio/ogg" };
  if (mime === "audio/mpeg" || mime === "audio/mp3") {
    return { mime: "audio/mpeg", extension: "mp3", openaiType: "audio/mpeg" };
  }
  return { mime: "audio/wav", extension: "wav", openaiType: "audio/wav" };
}

export function pickRecorderMimeType(
  isTypeSupported: ((type: string) => boolean) | null | undefined,
): string {
  if (!isTypeSupported) return "";
  for (const type of RECORDER_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      /* some browsers throw on unknown types */
    }
  }
  return "";
}

export function audioFilename(kind: AudioKind): string {
  return `moment.${kind.extension}`;
}

export function validateAudioUpload(input: {
  mimeType?: string | null;
  byteLength: number;
}): { ok: true; kind: AudioKind } | { ok: false; reason: "missing" | "mime" | "empty" | "too_large" } {
  if (!Number.isFinite(input.byteLength) || input.byteLength < MIN_AUDIO_BYTES) {
    return { ok: false, reason: input.byteLength <= 0 ? "missing" : "empty" };
  }
  if (input.byteLength > MAX_AUDIO_BYTES) return { ok: false, reason: "too_large" };
  const kind = classifyAudioMime(input.mimeType);
  if (!kind) return { ok: false, reason: "mime" };
  return { ok: true, kind };
}
