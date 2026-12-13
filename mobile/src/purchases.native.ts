import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Purchases, { LOG_LEVEL } from "react-native-purchases";

const KEY = "kshan.pro.sandbox";

export type ProState = {
  mode: "sandbox" | "store";
  active: boolean;
  price: string;
};

function storeKey(): string | undefined {
  return Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
}

let configured = false;

async function ready(): Promise<boolean> {
  const apiKey = storeKey();
  if (!apiKey) return false;
  if (!configured) {
    Purchases.setLogLevel(LOG_LEVEL.WARN);
    Purchases.configure({ apiKey });
    configured = true;
  }
  return true;
}

export function billingMode(): "sandbox" | "store" {
  return storeKey() ? "store" : "sandbox";
}

export async function getProState(): Promise<ProState> {
  if (await ready()) {
    const info = await Purchases.getCustomerInfo();
    const active = Boolean(info.entitlements.active.pro);
    return { mode: "store", active, price: "$1.99" };
  }
  return { mode: "sandbox", active: (await AsyncStorage.getItem(KEY)) === "on", price: "$1.99" };
}

export async function purchasePro(): Promise<ProState> {
  if (!(await ready())) {
    await AsyncStorage.setItem(KEY, "on");
    return { mode: "sandbox", active: true, price: "$1.99" };
  }
  const offerings = await Purchases.getOfferings();
  const pack = offerings.current?.availablePackages[0];
  if (!pack) return getProState();
  const result = await Purchases.purchasePackage(pack);
  return { mode: "store", active: Boolean(result.customerInfo.entitlements.active.pro), price: "$1.99" };
}

export async function restorePro(): Promise<ProState> {
  if (!(await ready())) return getProState();
  await Purchases.restorePurchases();
  return getProState();
}
