import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { RATE_LIMIT_NOTE, reflectionSourceLine } from "../../../lib/reflect";
import { getShloka } from "../../../lib/shlokas";
import type { Entry, Mood } from "../../../lib/types";
import { MOODS, THEME_LABEL } from "../../../lib/types";
import { colors, serif } from "../theme";

export function ReflectScreen({
  entry,
  onBack,
  onMood,
  onChoose,
}: {
  entry: Entry;
  onBack: () => void;
  onMood: (mood: Mood) => void;
  onChoose: (verseId: string) => void;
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
      {entry.alternates && entry.alternates.length > 0 ? (
        <View style={styles.more}>
          <Text style={styles.kicker}>More verses for this moment</Text>
          <View style={styles.altRow}>
            {entry.alternates.slice(0, 2).map((alternate) => {
              const neighbour = getShloka(alternate.verseId);
              if (!neighbour) return null;
              const theme = THEME_LABEL[neighbour.themes[0]] ?? neighbour.themes[0];
              return (
                <Pressable key={alternate.verseId} style={styles.altChip} onPress={() => onChoose(alternate.verseId)}>
                  <Text style={styles.altId}>{neighbour.chapter}.{neighbour.verse}</Text>
                  <Text style={styles.altTheme}>{theme}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <View style={styles.carry}>
        <Text style={styles.kicker}>To carry</Text>
        <Text style={styles.takeaway}>{entry.takeaway}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.kicker}>For this minute</Text>
        <Text style={styles.body}>{entry.explanation}</Text>
      </View>
      <Text style={styles.note}>{reflectionSourceLine(entry.reflectionSource, entry.retrievalEngine)}</Text>
      {entry.rateLimited ? <Text style={styles.note}>{RATE_LIMIT_NOTE}</Text> : null}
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
  more: { marginTop: 12 },
  altRow: { flexDirection: "row", gap: 8 },
  altChip: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  altId: { color: colors.ink, fontSize: 15 },
  altTheme: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
