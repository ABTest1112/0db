import type { Metadata } from "next";
import { Heebo, Inter } from "next/font/google";
import { I18nProvider } from "@/lib/i18n/client";
import { dirOf, locales } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import "../globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Hebrew UI glyphs; Inter has none.
const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
});

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const metadata: Metadata = {
  title: "0dB.studio",
  description:
    "Drop a track and 0dB.studio builds a batch of captioned videos from it, playing side by side, so you can pick the ones worth posting.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: {
    title: "0dB.studio — Make Music. Not Content.",
    description: "Built for everything after the music is made.",
    siteName: "0dB.studio",
  },
};

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={dirOf(locale)} className={`${inter.variable} ${heebo.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
