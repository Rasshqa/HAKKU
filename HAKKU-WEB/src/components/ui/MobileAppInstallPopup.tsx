"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Download, Smartphone, X } from "lucide-react";

const SESSION_KEY = "hakku_mobile_banner_dismissed";
const ANDROID_URL =
  "https://github.com/Rasshqa/HAKKU/releases/latest/download/HAKKU.apk";
const IOS_URL =
  "https://github.com/Rasshqa/HAKKU/releases/latest/download/HAKKU.ipa";

type MobilePlatform = "android" | "ios" | null;

export function MobileAppInstallPopup() {
  const [platform, setPlatform] = useState<MobilePlatform>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") {
        setDismissed(true);
        return;
      }
    } catch {
      // ignore
    }

    const ua = navigator.userAgent || "";
    if (/android/i.test(ua)) {
      setPlatform("android");
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
      setPlatform("ios");
    }
  }, []);

  if (!platform || dismissed) return null;

  const isAndroid = platform === "android";
  const downloadHref = isAndroid ? ANDROID_URL : IOS_URL;
  const fileName = isAndroid ? "HAKKU.apk" : "HAKKU.ipa";

  const handleClose = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Unduh Aplikasi Mobile HAKKU"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 bg-[#1B365D] text-white border border-white/15 shadow-xl rounded-2xl p-4 animate-slide-up-fade print:hidden"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-white/15 shrink-0">
          <Smartphone className="w-5 h-5 text-white" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold leading-tight">
                {isAndroid ? "Pasang HAKKU di Android" : "Pasang HAKKU di iPhone / iPad"}
              </p>
              <p className="text-[11px] text-slate-200 mt-0.5 leading-snug">
                {isAndroid
                  ? "Lebih ringan, bisa offline, dan terkunci sidik jari."
                  : "Dukung Face ID, cetak PDF A4, dan sinkron otomatis."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup tawaran unduh aplikasi"
              className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href={downloadHref}
              download={fileName}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#1B365D] text-xs font-extrabold hover:bg-slate-100 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh {fileName}</span>
            </a>
            <Link
              href="/unduh"
              onClick={handleClose}
              className="text-[11px] font-semibold text-slate-200 hover:text-white underline underline-offset-2"
            >
              Panduan pasang
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
