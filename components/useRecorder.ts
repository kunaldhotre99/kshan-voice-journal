"use client";

import { useEffect, useRef, useState } from "react";
import { trackVoiceError } from "@/components/analytics";
import {
  pickRecorderMimeType,
  RECORDING_BITRATE,
  RECORDING_MAX_SECONDS,
} from "@/lib/audio";
import {
  detectBrowserFamily,
  detectInAppBrowser,
  detectOsFamily,
  isMobileOs,
  mediaRecorderSupported,
} from "@/lib/browser";
import type { PreferredLanguage } from "@/lib/language";
import type { VoiceErrorCategory } from "@/lib/analytics";

export type RecorderPhase = "idle" | "recording" | "transcribing";

function reportVoiceError(category: VoiceErrorCategory) {
  if (typeof navigator === "undefined") return;
  const ua = navigator.userAgent || "";
  trackVoiceError({
    error_category: category,
    browser_family: detectBrowserFamily(ua),
    os_family: detectOsFamily(ua),
    media_recorder: mediaRecorderSupported(window),
  });
}

function micErrorCategory(error: unknown): VoiceErrorCategory {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "permission_denied";
  }
  return "unavailable";
}

function micErrorMessage(category: VoiceErrorCategory, inApp: boolean): string {
  if (category === "permission_denied") {
    return inApp
      ? "This in-app browser blocked the microphone. Copy the link, open Kshan in Safari or Chrome, or write the moment instead."
      : "Microphone access is off. Allow the microphone for Kshan, or write the moment instead.";
  }
  if (category === "unsupported") {
    return "This browser cannot record audio. Write the moment instead.";
  }
  return inApp
    ? "This in-app browser could not open the microphone. Copy the link into Safari or Chrome, or write the moment instead."
    : "This browser could not open the microphone. Write the moment instead.";
}

export function useMinuteRecorder(
  onText: (text: string, seconds: number, matchingText?: string) => void,
  onNeedText: (note: string) => void,
  preferredLanguage: PreferredLanguage = "en",
) {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 24 }, () => 0.15));
  const [cssWave, setCssWave] = useState(false);
  const onTextRef = useRef(onText);
  const onNeedRef = useRef(onNeedText);
  const languageRef = useRef(preferredLanguage);
  const liveRef = useRef(false);
  const doneRef = useRef(false);
  const started = useRef(0);
  const frame = useRef(0);
  const lastBars = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef("");
  const audioRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const numberRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    onTextRef.current = onText;
    onNeedRef.current = onNeedText;
    languageRef.current = preferredLanguage;
  }, [onText, onNeedText, preferredLanguage]);

  function releaseMic() {
    liveRef.current = false;
    cancelAnimationFrame(frame.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    analyserRef.current = null;
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
    recorderRef.current = null;
  }

  function discardChunks() {
    chunksRef.current = [];
  }

  useEffect(() => () => {
    try {
      recorderRef.current?.stop();
    } catch {
      /* already stopped */
    }
    releaseMic();
    discardChunks();
  }, []);

  function fail(message: string, category: VoiceErrorCategory) {
    reportVoiceError(category);
    releaseMic();
    discardChunks();
    setPhase("idle");
    onNeedRef.current(message);
  }

  async function transcribe(blob: Blob, seconds: number) {
    setPhase("transcribing");
    try {
      const form = new FormData();
      form.set("audio", blob, blob.type.includes("mp4") || blob.type.includes("aac") ? "moment.mp4" : "moment.webm");
      form.set("mimeType", blob.type || mimeRef.current);
      form.set("preferredLanguage", languageRef.current);
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 28000);
      const response = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
      window.clearTimeout(timer);
      discardChunks();
      if (response.status === 429) {
        fail("Today's voice notes are full. Write the moment instead.", "rate_limited");
        return;
      }
      if (!response.ok) {
        fail("We could not turn that recording into words. Write the moment instead.", "transcribe_failed");
        return;
      }
      const data = (await response.json()) as { transcript?: unknown; matchingText?: unknown };
      const transcript = typeof data.transcript === "string" ? data.transcript.trim() : "";
      const matchingText = typeof data.matchingText === "string" ? data.matchingText.trim() : "";
      if (!transcript) {
        fail("We did not catch words that time. Write the moment. It counts the same.", "empty");
        return;
      }
      setPhase("idle");
      onTextRef.current(transcript, seconds, matchingText || undefined);
    } catch {
      fail("We could not turn that recording into words. Write the moment instead.", "transcribe_failed");
    }
  }

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    const seconds = Math.max(1, Math.min(RECORDING_MAX_SECONDS, Math.round((performance.now() - started.current) / 1000)));
    const recorder = recorderRef.current;
    const mime = mimeRef.current || recorder?.mimeType || "audio/webm";
    const complete = () => {
      const blob = new Blob(chunksRef.current, { type: mime });
      discardChunks();
      releaseMic();
      if (blob.size < 256) {
        fail("We did not catch words that time. Write the moment. It counts the same.", "empty");
        return;
      }
      void transcribe(blob, seconds);
    };
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = complete;
      try {
        recorder.stop();
      } catch {
        complete();
      }
      return;
    }
    complete();
  }

  function loop() {
    if (!liveRef.current) return;
    const elapsed = (performance.now() - started.current) / 1000;
    const progress = Math.min(1, elapsed / RECORDING_MAX_SECONDS);
    const ring = ringRef.current;
    if (ring) {
      const circumference = Number(ring.dataset.c ?? "0");
      ring.style.strokeDashoffset = String(circumference * progress);
    }
    const left = String(Math.max(0, Math.ceil(RECORDING_MAX_SECONDS - elapsed)));
    if (numberRef.current && numberRef.current.textContent !== left) numberRef.current.textContent = left;

    const analyser = analyserRef.current;
    if (analyser && performance.now() - lastBars.current > 90) {
      lastBars.current = performance.now();
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const next = Array.from({ length: 24 }, (_, index) => {
        const value = data[index] ?? 0;
        return Math.max(0.12, Math.min(1, value / 180));
      });
      setBars(next);
    }

    if (elapsed >= RECORDING_MAX_SECONDS) {
      finish();
      return;
    }
    frame.current = requestAnimationFrame(loop);
  }

  async function start() {
    if (liveRef.current || phase === "transcribing") return;
    doneRef.current = false;
    discardChunks();
    setBars(Array.from({ length: 24 }, () => 0.18));

    const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
    const inApp = Boolean(detectInAppBrowser(ua));
    const mobile = isMobileOs(detectOsFamily(ua));
    setCssWave(mobile);

    if (typeof window === "undefined" || !mediaRecorderSupported(window) || !navigator.mediaDevices?.getUserMedia) {
      fail(micErrorMessage("unsupported", inApp), inApp ? "in_app_blocked" : "unsupported");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (error) {
      const category = micErrorCategory(error);
      fail(micErrorMessage(category, inApp), inApp && category !== "permission_denied" ? "in_app_blocked" : category);
      return;
    }

    streamRef.current = stream;
    const mimeType = pickRecorderMimeType(
      typeof MediaRecorder.isTypeSupported === "function" ? MediaRecorder.isTypeSupported.bind(MediaRecorder) : null,
    );
    mimeRef.current = mimeType;

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: RECORDING_BITRATE })
        : new MediaRecorder(stream, { audioBitsPerSecond: RECORDING_BITRATE });
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        fail(micErrorMessage("unsupported", inApp), "unsupported");
        return;
      }
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      fail("The recording stopped early. Write the moment instead.", "unavailable");
    };

    if (!mobile) {
      try {
        const audio = new AudioContext();
        const source = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioRef.current = audio;
        analyserRef.current = analyser;
      } catch {
        setCssWave(true);
      }
    }

    try {
      recorder.start(250);
    } catch {
      fail(micErrorMessage("unavailable", inApp), "unavailable");
      return;
    }

    recorderRef.current = recorder;
    liveRef.current = true;
    started.current = performance.now();
    setPhase("recording");
    if (ringRef.current) ringRef.current.style.strokeDashoffset = "0";
    if (numberRef.current) numberRef.current.textContent = "60";
    frame.current = requestAnimationFrame(loop);
  }

  function stop() {
    if (!liveRef.current) return;
    finish();
  }

  const recording = phase === "recording";
  const transcribing = phase === "transcribing";
  const supported = typeof window === "undefined" ? true : mediaRecorderSupported(window);

  return {
    recording,
    transcribing,
    bars,
    cssWave,
    start,
    stop,
    ringRef,
    numberRef,
    speechSupported: supported,
  };
}
