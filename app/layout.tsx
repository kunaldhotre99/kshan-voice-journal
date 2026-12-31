import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import {
  Fraunces,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Kannada,
  Noto_Sans_Tamil,
  Outfit,
  Tiro_Devanagari_Sanskrit,
} from "next/font/google";
import { ThemeSync } from "@/components/ThemeSync";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin", "latin-ext"],
  variable: "--font-outfit",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  variable: "--font-fraunces",
  display: "swap",
});

const tiro = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari"],
  weight: "400",
  variable: "--font-tiro",
  display: "swap",
});

const notoDeva = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600"],
  variable: "--font-noto-deva",
  display: "swap",
});

const notoGu = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  weight: ["400", "600"],
  variable: "--font-noto-gu",
  display: "swap",
});

const notoKn = Noto_Sans_Kannada({
  subsets: ["kannada"],
  weight: ["400", "600"],
  variable: "--font-noto-kn",
  display: "swap",
});

const notoTa = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "600"],
  variable: "--font-noto-ta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://kshan-voice-journal.vercel.app"),
  title: "Kshan",
  description: "A minute with the Gita. A daily Bhagavad Gita reflection journal for the day you actually had.",
  applicationName: "Kshan",
  appleWebApp: { capable: true, title: "Kshan", statusBarStyle: "default" },
  openGraph: {
    title: "Kshan",
    description: "A minute with the Gita. A daily Bhagavad Gita reflection journal for the day you actually had.",
    siteName: "Kshan",
    type: "website",
    locale: "en_AU",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kshan",
    description: "A minute with the Gita. A daily Bhagavad Gita reflection journal for the day you actually had.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4efe6",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className={`${outfit.variable} ${fraunces.variable} ${tiro.variable} ${notoDeva.variable} ${notoGu.variable} ${notoKn.variable} ${notoTa.variable}`}>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
