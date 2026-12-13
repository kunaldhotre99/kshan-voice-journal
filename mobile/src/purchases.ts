import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "kshan.pro.sandbox";

export type ProState = {
  mode: "sandbox" | "store";
  active: boolean;
  price: string;
};

export function billingMode(): "sandbox" | "store" {
  return "sandbox";
}

export async function getProState(): Promise<ProState> {
  const active = (await AsyncStorage.getItem(KEY)) === "on";
  return { mode: "sandbox", active, price: "$1.99" };
}

export async function purchasePro(): Promise<ProState> {
  await AsyncStorage.setItem(KEY, "on");
  return { mode: "sandbox", active: true, price: "$1.99" };
}

export async function restorePro(): Promise<ProState> {
  return getProState();
}
