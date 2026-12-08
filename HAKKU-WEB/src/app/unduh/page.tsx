import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import {
  Download,
  Smartphone,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  Lock,
} from "lucide-react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";

export const metadata: Metadata = {
  title: "Unduh Aplikasi HAKKU (Android & iOS) | HAKKU",
  description:
    "Pasang aplikasi resmi HAKKU untuk Android (HAKKU.apk) dan iOS (HAKKU.ipa) dengan enkripsi lokal AES-256, Face ID/Sidik Jari, dan sinkronisasi cloud.",
};

const ANDROID_DOWNLOAD_URL =
  "https://github.com/Rasshqa/HAKKU/releases/latest/download/HAKKU.apk";
const IOS_DOWNLOAD_URL =
  "https://github.com/Rasshqa/HAKKU/releases/latest/download/HAKKU.ipa";

export default function UnduhAplikasiPage() {
  return (
    <div className="flex-1 flex flex-col bg-brand-bg py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto w-full space-y-8">
        <Breadcrumbs
          items={[
            { label: "Beranda", href: "/" },
            { label: "Unduh Aplikasi Android & iOS" },
          ]}
        />

        {/* Hero Header */}
        <section className="bg-[#1B365D] text-white rounded-2xl p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-mono font-bold text-[#93C5FD]">
              <Smartphone className="w-3.5 h-3.5" />
              <span>VERSI 1.0.0 · ANDROID &amp; iOS</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Pasang Aplikasi Resmi HAKKU
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Akses seluruh instrumen hukum Indonesia langsung dari ponsel Anda. Data perkara dienkripsi AES-256 di perangkat dan tersinkronisasi otomatis dengan akun Google Anda di{" "}
              <span className="font-semibold text-white">www.hakku.biz.id</span>.
            </p>
          </div>
          <div className="shrink-0 bg-white/10 border border-white/20 rounded-2xl p-3">
            <Image
              src="/HakkuIcon.png"
              alt="Logo Aplikasi HAKKU"
              width={72}
              height={72}
              className="rounded-xl"
            />
          </div>
        </section>

        {/* Download Cards: Android & iOS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Android Card */}
          <div className="aether-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8EEF5] text-[#1B365D] text-xs font-bold">
                  Android 7.0+ (arm64)
                </span>
                <span className="font-mono text-xs text-slate-500 font-semibold">
                  HAKKU.apk
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-extrabold text-slate-900">
                  HAKKU untuk Android
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Paket rilis optimal untuk ponsel Android modern, lengkap dengan kunci sidik jari, simpan PDF A4, dan sinkronisasi cloud.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Cara Instalasi (3 Langkah):
                </p>
                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                  <li>
                    Klik tombol <strong>Unduh HAKKU.apk</strong> di bawah ini.
                  </li>
                  <li>
                    Buka file <code className="font-mono text-[#1B365D]">HAKKU.apk</code> lalu izinkan <em>Install unknown apps</em> jika diminta.
                  </li>
                  <li>
                    Buka aplikasi <strong>HAKKU</strong> dan masuk dengan akun Google Anda.
                  </li>
                </ol>
              </div>
            </div>

            <a
              href={ANDROID_DOWNLOAD_URL}
              download="HAKKU.apk"
              className="aether-btn-primary w-full min-touch-target inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold"
            >
              <Download className="w-4 h-4" />
              <span>Unduh HAKKU.apk</span>
            </a>
          </div>

          {/* iOS Card */}
          <div className="aether-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8EEF5] text-[#1B365D] text-xs font-bold">
                  iOS 15.0+ (iPhone &amp; iPad)
                </span>
                <span className="font-mono text-xs text-slate-500 font-semibold">
                  HAKKU.ipa
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-extrabold text-slate-900">
                  HAKKU untuk iOS
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Paket rilis iPhone &amp; iPad dengan dukungan Face ID, Keychain terisolasi (UU PDP), AirPrint PDF A4, dan navigasi adaptif.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Cara Instalasi via Sideloadly / AltStore:
                </p>
                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                  <li>
                    Klik tombol <strong>Unduh HAKKU.ipa</strong> di bawah ini.
                  </li>
                  <li>
                    Pasang <code className="font-mono text-[#1B365D]">HAKKU.ipa</code> ke iPhone/iPad melalui <strong>Sideloadly</strong> atau <strong>AltStore</strong> (Apple ID gratis).
                  </li>
                  <li>
                    Buka <em>Settings → General → VPN &amp; Device Management</em> lalu pilih <strong>Trust</strong>.
                  </li>
                </ol>
              </div>
            </div>

            <a
              href={IOS_DOWNLOAD_URL}
              download="HAKKU.ipa"
              className="aether-btn-primary w-full min-touch-target inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold"
            >
              <Download className="w-4 h-4" />
              <span>Unduh HAKKU.ipa</span>
            </a>
          </div>
        </section>

        {/* Key Guarantees */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1B365D] font-bold text-xs">
              <RefreshCw className="w-4 h-4" />
              <span>Sinkronisasi Web ↔ Mobile</span>
            </div>
            <p className="text-xs text-slate-600">
              Perkara yang disimpan di Web otomatis muncul di Android &amp; iOS dengan akun Google yang sama.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1B365D] font-bold text-xs">
              <Lock className="w-4 h-4" />
              <span>Enkripsi AES-256 &amp; Biometrik</span>
            </div>
            <p className="text-xs text-slate-600">
              Arsip perkara lokal terkunci enkripsi AES-256 dan proteksi Sidik Jari / Face ID sesuai UU PDP.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[#1B365D] font-bold text-xs">
              <ShieldCheck className="w-4 h-4" />
              <span>Paritas Fitur 100%</span>
            </div>
            <p className="text-xs text-slate-600">
              Pendampingan, Tanya Hakki, Kalkulator PHK, Tenggat Hukum, Matriks Bukti, dan Surat A4 tersedia lengkap.
            </p>
          </div>
        </section>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-[#1B365D] shrink-0" />
            <span>
              Ingin langsung menggunakan tanpa instalasi? Seluruh fitur HAKKU juga tersedia penuh di versi Web.
            </span>
          </div>
          <Link
            href="/pendampingan"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E8EEF5] text-[#1B365D] text-xs font-bold hover:bg-slate-200 transition-colors shrink-0"
          >
            <span>Mulai di Web</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
