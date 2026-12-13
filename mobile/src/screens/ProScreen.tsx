import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { billingMode, getProState, purchasePro, restorePro, type ProState } from "../purchases";
import { colors, serif } from "../theme";

export function ProScreen() {
  const [state, setState] = useState<ProState | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void getProState().then(setState);
  }, []);

  async function buy() {
    try {
      const next = await purchasePro();
      setState(next);
      setMessage(next.mode === "sandbox" ? "Sandbox Pro is on. Nothing was charged." : "Pro is on for this store account.");
    } catch {
      setMessage("The store did not complete. The app stays open either way.");
    }
  }

  return (
    <View>
      <Text style={styles.eyebrow}>Pro preview · {billingMode()}</Text>
      <Text style={styles.display}>The minute stays free.</Text>
      <Text style={styles.lede}>A quiet subscription for the part that answers back. About the price of a cup of chai.</Text>
      <Text style={styles.price}>$1.99 <Text style={styles.per}>per month</Text></Text>
      <View style={styles.card}>
        <Text style={styles.plan}>Free</Text>
        <Text style={styles.item}>One 60-second voice note, every day</Text>
        <Text style={styles.item}>Kept on this phone, with no account</Text>
      </View>
      <View style={styles.pro}>
        <Text style={styles.proTitle}>Pro · $1.99 / month</Text>
        <Text style={styles.proItem}>A verse chosen for what you actually said</Text>
        <Text style={styles.proItem}>A reflection in ordinary language</Text>
        <Text style={styles.proItem}>Mood trends and a weekly insight</Text>
        <Text style={styles.proItem}>A home-screen widget with today’s line</Text>
      </View>
      <Pressable style={styles.button} onPress={() => void buy()}>
        <Text style={styles.buttonLabel}>{state?.active ? "Pro is on" : billingMode() === "sandbox" ? "Try Pro in the sandbox" : "Continue with Pro"}</Text>
      </Pressable>
      <Pressable onPress={() => void restorePro().then(setState)}><Text style={styles.link}>Restore</Text></Pressable>
      <Text style={styles.fine}>
        {message ?? "Nothing is billed until RevenueCat keys are set. This preview leaves every door open so the full day can be felt."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 8 },
  lede: { marginTop: 8, color: "#4e4338", lineHeight: 22 },
  price: { fontFamily: serif, fontSize: 48, color: colors.ink, marginTop: 12 },
  per: { fontSize: 16, color: colors.muted },
  card: { marginTop: 12, backgroundColor: colors.paper, borderRadius: 22, padding: 16 },
  plan: { fontWeight: "600", color: colors.ink, marginBottom: 6 },
  item: { color: colors.ink, lineHeight: 22 },
  pro: { marginTop: 10, backgroundColor: colors.ink, borderRadius: 22, padding: 16 },
  proTitle: { color: "#f6efe6", fontWeight: "600", marginBottom: 6 },
  proItem: { color: "#f6efe6", lineHeight: 22 },
  button: { marginTop: 16, backgroundColor: colors.saffronDeep, borderRadius: 999, paddingVertical: 14, alignItems: "center" },
  buttonLabel: { color: "#fffaf4", fontSize: 16 },
  link: { textAlign: "center", color: colors.saffronDeep, marginTop: 12 },
  fine: { marginTop: 12, color: colors.muted, lineHeight: 20 },
});
