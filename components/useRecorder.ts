"use client";

import { useEffect, useRef, useState } from "react";

type Recog = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: SpeechResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechResultList = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;

function recognitionCtor(): (new () => Recog) | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: new () => Recog;
    webkitSpeechRecognition?: new () => Recog;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

export function useMinuteRecorder(
  onText: (text: string, seconds: number) => void,
  onNeedText: (note: string) => void,
) {
  const [recording, setRecording] = useState(false);
  const [live, setLive] = useState("");
  const [interim, setInterim] = useState("");
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 24 }, () => 0.15));
  const onTextRef = useRef(onText);
  const onNeedRef = useRef(onNeedText);
  const liveRef = useRef(false);
  const doneRef = useRef(false);
  const hadSpeech = useRef(false);
  const started = useRef(0);
  const frame = useRef(0);
  const lastBars = useRef(0);
  const transcriptRef = useRef("");
  const baseRef = useRef("");
  const recognitionRef = useRef<Recog | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const numberRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    onTextRef.current = onText;
    onNeedRef.current = onNeedText;
  }, [onText, onNeedText]);

  function release() {
    liveRef.current = false;
    cancelAnimationFrame(frame.current);
    try {
      recognitionRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recognitionRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    analyserRef.current = null;
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
  }

  useEffect(() => release, []);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    const seconds = Math.max(1, Math.min(60, Math.round((performance.now() - started.current) / 1000)));
    const text = transcriptRef.current.trim();
    const heard = hadSpeech.current;
    release();
    setRecording(false);
    setInterim("");
    if (text) onTextRef.current(text, seconds);
    else {
      onNeedRef.current(
        heard
          ? "We didn’t catch words that time. Write the minute — it counts the same."
          : "Speech-to-text isn’t in this browser. Write what you would have said.",
      );
    }
  }

  function loop() {
    if (!liveRef.current) return;
    const elapsed = (performance.now() - started.current) / 1000;
    const progress = Math.min(1, elapsed / 60);
    const ring = ringRef.current;
    if (ring) {
      const circumference = Number(ring.dataset.c ?? "0");
      ring.style.strokeDashoffset = String(circumference * progress);
    }
    const left = String(Math.max(0, Math.ceil(60 - elapsed)));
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

    if (elapsed >= 60) {
      finish();
      return;
    }
    frame.current = requestAnimationFrame(loop);
  }

  async function start() {
    if (liveRef.current) return;
    doneRef.current = false;
    transcriptRef.current = "";
    baseRef.current = "";
    setLive("");
    setInterim("");
    setBars(Array.from({ length: 24 }, () => 0.18));

    const Ctor = recognitionCtor();
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audio = new AudioContext();
      const source = audio.createMediaStreamSource(stream);
      const analyser = audio.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      audioRef.current = audio;
      analyserRef.current = analyser;
      streamRef.current = stream;
    } catch {
      stream = null;
    }

    if (!Ctor && !stream) {
      onNeedRef.current("This browser couldn’t open the microphone. Write the minute instead.");
      return;
    }

    if (Ctor) {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        let finals = "";
        let pending = "";
        for (let index = 0; index < event.results.length; index += 1) {
          const piece = event.results[index][0]?.transcript ?? "";
          if (event.results[index].isFinal) finals = `${finals} ${piece}`.trim();
          else pending = `${pending} ${piece}`.trim();
        }
        const combined = `${baseRef.current} ${finals}`.trim();
        transcriptRef.current = combined;
        setLive(combined);
        setInterim(pending);
      };
      recognition.onerror = () => undefined;
      recognition.onend = () => {
        baseRef.current = transcriptRef.current;
        if (!liveRef.current) return;
        try {
          recognition.start();
        } catch {
          /* restart can throw if it is already running */
        }
      };
      try {
        recognition.start();
        recognitionRef.current = recognition;
        hadSpeech.current = true;
      } catch {
        hadSpeech.current = false;
      }
    } else {
      hadSpeech.current = false;
    }

    liveRef.current = true;
    started.current = performance.now();
    setRecording(true);
    if (ringRef.current) ringRef.current.style.strokeDashoffset = "0";
    if (numberRef.current) numberRef.current.textContent = "60";
    frame.current = requestAnimationFrame(loop);
  }

  function stop() {
    if (!liveRef.current) return;
    finish();
  }

  return { recording, live, interim, bars, start, stop, ringRef, numberRef, speechSupported: Boolean(recognitionCtor()) };
}
