import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy · Kshan",
  description: "What Kshan stores, what leaves the phone, and what never happens with your journal.",
};

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
