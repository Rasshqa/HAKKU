"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle, X } from "lucide-react";

const STORAGE_KEY = "hakku_disclaimer_dismissed_v1";

export function LegalDisclaimerPopup() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const dismissed = localStorage.getItem(STORAGE_KEY) === "1";
      if (!dismissed) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }

    const handleOpen = () => setVisible(true);
    window.addEventListener("hakku-open-disclaimer", handleOpen);
    return () => window.removeEventListener("hakku-open-disclaimer", handleOpen);
  }, []);

  const handleClose = () => {
    setVisible(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 max-w-sm w-[calc(100vw-2rem)] bg-white border border-slate-200 shadow-lg rounded-xl p-3.5 text-xs text-slate-700 animate-slide-up-fade print:hidden"
    >
      <div className="flex items-start gap-2.5">
        <div className="p-1.5 rounded-lg bg-[#E8EEF5] text-[#1B365D] shrink-0 mt-0.5">
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="font-bold text-slate-900 text-xs">Batasan Layanan HAKKU</p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            HAKKU membantu memahami aturan dan menyiapkan berkas, <strong>bukan kantor pengacara</strong> dan tidak mewakili di pengadilan.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Tutup pemberitahuan batasan layanan"
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
