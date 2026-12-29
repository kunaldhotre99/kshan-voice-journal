import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Use · Kshan",
  description: "How Kshan works, what it is not, and the terms for using this Gita reflection journal.",
};

export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
