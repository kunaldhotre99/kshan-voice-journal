import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { reflectionSourceLine } from "../../../lib/reflect";
import { getShloka } from "../../../lib/shlokas";
import type { Entry, Mood } from "../../../lib/types";
import { MOODS } from "../../../lib/types";
import { colors, serif } from "../theme";

export function ReflectScreen({
  entry,
  onBack,
  onMood,
}: {
  entry: Entry;
  onBack: () => void;
  onMood: (mood: Mood) => void;
}) {
  const verse = getShloka(entry.verseId);
  if (!verse) return null;
  return (
    <View>
      <Pressable onPress={onBack}><Text style={styles.back}>‹ Today</Text></Pressable>
      <Text style={styles.kicker}>{entry.mood.toUpperCase()} · {verse.kind}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.moods}>
        {MOODS.map((mood) => (
          <Pressable key={mood} style={[styles.pill, entry.mood === mood && styles.pillOn]} onPress={() => onMood(mood)}>
            <Text style={styles.pillLabel}>{mood}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.card}>
        <Text style={styles.kicker}>Chapter {verse.chapter} · verse {verse.verse} · {verse.speaker}</Text>
        <Text style={styles.title}>Today’s verse</Text>
        <Text style={styles.deva}>{verse.devanagari}</Text>
        <Text style={styles.reading}>{verse.reading}</Text>
        <Text style={styles.body}>{verse.translation}</Text>
      </View>
      <View style={styles.carry}>
        <Text style={styles.kicker}>To carry</Text>
        <Text style={styles.takeaway}>{entry.takeaway}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.kicker}>For this minute</Text>
        <Text style={styles.body}>{entry.explanation}</Text>
      </View>
      <Text style={styles.note}>{reflectionSourceLine(entry.reflectionSource)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { color: colors.saffronDeep, fontSize: 16, marginBottom: 8 },
  kicker: { color: colors.muted, letterSpacing: 1, textTransform: "uppercase", fontSize: 12 },
  moods: { marginTop: 12 },
  pill: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8 },
  pillOn: { backgroundColor: colors.paper },
  pillLabel: { color: colors.ink },
  card: { marginTop: 14, backgroundColor: colors.paper, borderRadius: 22, padding: 16 },
  title: { fontFamily: serif, fontSize: 28, color: colors.ink, marginTop: 6 },
  deva: { fontSize: 22, lineHeight: 34, color: colors.ink, marginTop: 10 },
  reading: { marginTop: 10, color: "#5c4d40", lineHeight: 22 },
  body: { marginTop: 12, color: colors.ink, lineHeight: 22, fontSize: 16 },
  carry: { marginTop: 14, backgroundColor: colors.paper, borderRadius: 22, padding: 16, borderLeftWidth: 3, borderLeftColor: colors.saffron },
  takeaway: { fontFamily: serif, fontSize: 24, lineHeight: 30, color: colors.ink, marginTop: 6 },
  note: { marginTop: 14, color: colors.muted, fontSize: 13, lineHeight: 18 },
});
