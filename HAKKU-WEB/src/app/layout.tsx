import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LegalDisclaimerPopup } from "@/components/ui/LegalDisclaimerPopup";
import { MobileAppInstallPopup } from "@/components/ui/MobileAppInstallPopup";

const sora = localFont({
  src: [{ path: "./fonts/sora-400.woff2", weight: "400" }, { path: "./fonts/sora-500.woff2", weight: "500" }, { path: "./fonts/sora-600.woff2", weight: "600" }, { path: "./fonts/sora-700.woff2", weight: "700" }, { path: "./fonts/sora-800.woff2", weight: "800" }],
  variable: "--font-sora",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: [{ path: "./fonts/jetbrains-mono-400.woff2", weight: "400" }, { path: "./fonts/jetbrains-mono-500.woff2", weight: "500" }, { path: "./fonts/jetbrains-mono-600.woff2", weight: "600" }, { path: "./fonts/jetbrains-mono-700.woff2", weight: "700" }],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HAKKU: Digital Legal Companion",
  description:
    "Platform pendamping hukum digital untuk masyarakat Indonesia. Ceritakan masalah dengan bahasa sehari-hari, dapatkan klarifikasi terstruktur, ringkasan fakta, informasi hukum berbasis sumber, dan checklist persiapan.",
  openGraph: {
    title: "HAKKU: Digital Legal Companion",
    description:
      "Platform pendamping hukum digital untuk masyarakat Indonesia. Ceritakan masalah dengan bahasa sehari-hari, dapatkan klarifikasi terstruktur, ringkasan fakta, informasi hukum berbasis sumber, dan checklist persiapan.",
  },
  icons: {
    icon: [
      { url: "/HakkuIcon.png" },
      { url: "/icon.png" },
    ],
    shortcut: "/HakkuIcon.png",
    apple: "/HakkuIcon.png",
  },
  keywords: [
    "HAKKU",
    "bantuan hukum",
    "informasi hukum",
    "pendamping hukum digital",
    "edukasi hukum",
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`h-full ${sora.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-full flex flex-col bg-brand-bg text-brand-text antialiased selection:bg-[#1B365D] selection:text-white">
        <Header />
        <main className="flex-1 flex flex-col">{children}</main>
        <Footer />
        <LegalDisclaimerPopup />
        <MobileAppInstallPopup />
      </body>
    </html>
  );
}
