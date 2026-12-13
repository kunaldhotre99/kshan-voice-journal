import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import { createLocalEntry } from "../../../lib/entries";
import type { RecentHero } from "../../../lib/match";
import { formatLongDate, greeting } from "../../../lib/format";
import { SAMPLE_MINUTES } from "../../../lib/samples";
import type { Entry, EntrySource } from "../../../lib/types";
import { colors, serif } from "../theme";

const SAMPLES = [
  { id: "work", title: "The review moved", kicker: "Work, and the result" },
  { id: "night", title: "Awake at 3am", kicker: "A racing mind" },
  { id: "snap", title: "We snapped", kicker: "A small quarrel" },
  { id: "walk", title: "The evening walk", kicker: "A quiet good thing" },
] as const;

export function TodayScreen({
  now,
  recent = [],
  onSave,
}: {
  now: Date;
  recent?: readonly RecentHero[];
  onSave: (entry: Entry) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [left, setLeft] = useState(60);
  const [live, setLive] = useState("");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const transcript = useRef("");
  const hearing = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopping = useRef(false);

  useEffect(() => {
    const result = ExpoSpeechRecognitionModule.addListener("result", (event) => {
      const text = event.results.map((row) => row.transcript).join(" ").trim();
      transcript.current = text;
      setLive(text);
    });
    const error = ExpoSpeechRecognitionModule.addListener("error", () => {
      hearing.current = false;
      setNote("Live transcription stopped. The minute can still be typed.");
    });
    return () => {
      result.remove();
      error.remove();
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  async function finish(source: EntrySource) {
    if (stopping.current) return;
    stopping.current = true;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (hearing.current) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        // The recognizer may already have closed.
      }
      hearing.current = false;
    }
    setRecording(false);
    const text = transcript.current.trim();
    stopping.current = false;
    if (text) {
      onSave(createLocalEntry({ text, source, durationSec: source === "voice" ? 60 - left : undefined, recent }));
      transcript.current = "";
      setLive("");
      return;
    }
    setWriting(true);
    setNote("Type the minute, or tap one of the sample days.");
  }

  async function begin() {
    if (recording) {
      await finish("voice");
      return;
    }
    stopping.current = false;
    transcript.current = "";
    setLive("");
    setNote(null);
    setWriting(false);
    setLeft(60);
    setRecording(true);
    const started = Date.now();
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (permission.granted && ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        ExpoSpeechRecognitionModule.start({ lang: "en-US", interimResults: true, continuous: true, addsPunctuation: true });
        hearing.current = true;
      } else {
        setNote("Speech recognition is unavailable here. Hold the minute, then type it, or use a sample.");
      }
    } catch {
      setNote("The microphone stayed quiet. Type the minute, or use a sample.");
    }
    timer.current = setInterval(() => {
      const remain = Math.max(0, 60 - Math.floor((Date.now() - started) / 1000));
      setLeft(remain);
      if (remain <= 0) void finish("voice");
    }, 200);
  }

  function saveDraft() {
    const text = draft.trim();
    if (!text) return;
    onSave(createLocalEntry({ text, source: "text", recent }));
    setDraft("");
    setWriting(false);
  }

  return (
    <View>
      <Text style={styles.eyebrow}>{greeting(now)}</Text>
      <Text style={styles.display}>Say the day as it was.</Text>
      <Text style={styles.lede}>Sixty seconds. One verse, chosen for what you actually said.</Text>
      <Text style={styles.date}>{formatLongDate(now)}</Text>
      <Pressable style={[styles.ring, recording && styles.ringOn]} onPress={() => void begin()}>
        <Text style={styles.begin}>{recording ? String(left) : "Begin"}</Text>
        <Text style={styles.unit}>{recording ? "SEC" : "60 SEC"}</Text>
      </Pressable>
      <Text style={styles.hint}>
        {recording ? "Tap again to finish early." : "Tap once. Speak as you would to someone who loves you."}
      </Text>
      {live ? <Text style={styles.live}>{live}</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {!recording && (
        <Pressable onPress={() => setWriting((value) => !value)}>
          <Text style={styles.link}>{writing ? "Close the page" : "Write instead"}</Text>
        </Pressable>
      )}
      {writing && (
        <View>
          <TextInput
            style={styles.input}
            multiline
            value={draft}
            onChangeText={setDraft}
            placeholder="The minute, in your own words"
            placeholderTextColor={colors.muted}
          />
          <Pressable style={styles.save} onPress={saveDraft}>
            <Text style={styles.saveLabel}>Find the verse</Text>
          </Pressable>
        </View>
      )}
      <Text style={styles.section}>Try a minute immediately</Text>
      {SAMPLES.map((sample) => (
        <Pressable
          key={sample.id}
          style={styles.row}
          onPress={() => onSave(createLocalEntry({ text: SAMPLE_MINUTES.find((item) => item.id === sample.id)!.text, source: "sample", recent }))}
        >
          <Text style={styles.rowTitle}>{sample.title}</Text>
          <Text style={styles.rowKicker}>{sample.kicker}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 36, lineHeight: 40, color: colors.ink, marginTop: 8 },
  lede: { marginTop: 8, color: "#4e4338", fontSize: 16, lineHeight: 22 },
  date: { marginTop: 8, color: colors.muted },
  ring: {
    marginTop: 28,
    alignSelf: "center",
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: colors.saffron,
    borderWidth: 10,
    borderColor: "#e7b089",
    alignItems: "center",
    justifyContent: "center",
  },
  ringOn: { borderColor: colors.saffronDeep },
  begin: { color: "#fffaf4", fontFamily: serif, fontSize: 32 },
  unit: { color: "#fffaf4", letterSpacing: 1.5, fontSize: 12, marginTop: 2 },
  hint: { textAlign: "center", color: colors.muted, marginTop: 16, lineHeight: 20 },
  live: { marginTop: 16, backgroundColor: colors.paper, borderRadius: 16, padding: 14, color: colors.ink, lineHeight: 22 },
  note: { marginTop: 12, color: "#6d3a22", lineHeight: 20 },
  link: { textAlign: "center", color: colors.saffronDeep, marginTop: 16, fontSize: 16 },
  input: {
    marginTop: 12,
    minHeight: 120,
    borderRadius: 16,
    backgroundColor: colors.paper,
    padding: 14,
    color: colors.ink,
    textAlignVertical: "top",
  },
  save: { marginTop: 10, backgroundColor: colors.ink, borderRadius: 999, paddingVertical: 12, alignItems: "center" },
  saveLabel: { color: "#f8f1e8" },
  section: { marginTop: 28, letterSpacing: 1.2, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  row: { marginTop: 10, backgroundColor: colors.paper, borderRadius: 16, padding: 14 },
  rowTitle: { color: colors.ink, fontSize: 16 },
  rowKicker: { color: colors.muted, marginTop: 2 },
});
