"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import { deadlineDate } from "@/modules/legal/deadline";
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  Building2,
  FileCheck2,
  Info,
} from "lucide-react";

interface StatutoryCountdownTrackerProps {
  caseCode: string;
  category: string;
  onSwitchTab?: (tab: "overview" | "document" | "calculator" | "evidence") => void;
  className?: string;
}

// Cross-tab and external store listener for tracker state
const trackerListeners = new Set<() => void>();
function notifyTrackerListeners() {
  trackerListeners.forEach((l) => {
    try {
      l();
    } catch {
      // non-fatal
    }
  });
}

function subscribeTracker(callback: () => void) {
  trackerListeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    trackerListeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function StatutoryCountdownTracker({
  caseCode,
  category,
  onSwitchTab,
  className = "",
}: StatutoryCountdownTrackerProps) {
  // Safe client date reading via useSyncExternalStore (prevents SSR hydration mismatch & effect cascading renders)
  const now = useSyncExternalStore(
    (callback) => {
      const timer = setInterval(callback, 60000);
      return () => clearInterval(timer);
    },
    () => Math.floor(Date.now()/60000)*60000,
    () => null
  );

  const isLaborCase = category === "labor";
  const storageKey = `hakku_tracker_${caseCode}`;

  const rawStorage = useSyncExternalStore(
    subscribeTracker,
    () => {
      try {
        return localStorage.getItem(storageKey) || "";
      } catch {
        return "";
      }
    },
    () => ""
  );

  const trackerData = useMemo(() => {
    let parsed: {
      deliveryDateStr?: string;
      bipartiteStart?: boolean;
      durationDays?: number;
      stepsCompleted?: { letterSent: boolean; receiptSaved: boolean; followupPrepared: boolean };
    } = {};

    if (rawStorage) {
      try {
        parsed = JSON.parse(rawStorage);
      } catch {
        // fallback
      }
    }

    if (!parsed || typeof parsed !== "object") parsed = {};
    return {
      deliveryDateStr: typeof parsed.deliveryDateStr === "string" && (!isLaborCase || parsed.bipartiteStart === true) ? parsed.deliveryDateStr : "",
      durationDays: isLaborCase ? 30 : parsed.durationDays === 14 ? 14 : 7,
      stepsCompleted: parsed.stepsCompleted || {
        letterSent: false,
        receiptSaved: false,
        followupPrepared: false,
      },
    };
  }, [rawStorage, isLaborCase]);

  const deliveryDateStr = trackerData.deliveryDateStr;
  const durationDays = trackerData.durationDays;
  const stepsCompleted = trackerData.stepsCompleted;

  // Save state on change
  const saveState = (updated: {
    deliveryDateStr?: string;
    durationDays?: number;
    stepsCompleted?: { letterSent: boolean; receiptSaved: boolean; followupPrepared: boolean };
  }) => {
    try {
      const next = {
        bipartiteStart: isLaborCase,
        deliveryDateStr: updated.deliveryDateStr !== undefined ? updated.deliveryDateStr : deliveryDateStr,
        durationDays: updated.durationDays !== undefined ? updated.durationDays : durationDays,
        stepsCompleted: updated.stepsCompleted !== undefined ? updated.stepsCompleted : stepsCompleted,
      };
      localStorage.setItem(storageKey, JSON.stringify(next));
      notifyTrackerListeners();
    } catch {
      // LocalStorage error non-fatal
    }
  };

  const handleDeliveryDateChange = (val: string) => {
    saveState({ deliveryDateStr: val });
  };

  const handleDurationChange = (val: number) => {
    saveState({ durationDays: val });
  };

  const toggleStep = (stepKey: "letterSent" | "receiptSaved" | "followupPrepared") => {
    const updated = {
      ...stepsCompleted,
      [stepKey]: !stepsCompleted[stepKey],
    };
    saveState({ stepsCompleted: updated });
  };

  // Statutory Calculations
  const calculations = useMemo(() => {
    const deadline = deadlineDate(deliveryDateStr, durationDays, isLaborCase);
    if (!now || !deadline) {
      return {
        daysElapsed: 0,
        daysRemaining: null,
        progressPercent: 0,
        isExpired: false,
        deadlineFormatted: deliveryDateStr ? "Periksa tanggal atau cakupan kalender 2026–2027" : "Pilih tanggal awal",
      };
    }

    const today = new Date(now).toLocaleDateString("sv-SE", {timeZone: "Asia/Jakarta"});
    const todayMs = Date.parse(today);
    const elapsedDays = Math.max(0, (todayMs - Date.parse(deliveryDateStr)) / 86400000);
    const remaining = Math.max(0, (deadline.getTime() - todayMs) / 86400000);
    const progress = Math.round(100 * elapsedDays / Math.max(1, elapsedDays + remaining));
    const deadlineFormatted = deadline.toLocaleDateString("id-ID", {
      timeZone: "UTC",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    return {
      daysElapsed: elapsedDays,
      daysRemaining: remaining,
      progressPercent: progress,
      isExpired: todayMs > deadline.getTime(),
      deadlineFormatted,
    };
  }, [now, deliveryDateStr, durationDays, isLaborCase]);

  return (
    <div className={`bg-white border border-brand-border rounded-xl p-5 sm:p-6 space-y-6 shadow-xs ${className}`}>
      {/* Header Pipeline Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-border pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8EEF5] text-[11px] font-bold text-brand-primary border border-[#1B365D]/25">
            <Clock className="w-3.5 h-3.5" />
            <span>Pengingat perkara • Periksa tanggal awal</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold text-brand-text">
            Status Perjalanan Dokumen & Batas Waktu Tanggapan
          </h3>
        </div>

        {/* Dynamic Countdown Badge */}
        <div className="text-left sm:text-right shrink-0">
          {calculations.isExpired ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              <span>Estimasi waktu telah lewat</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>{calculations.daysRemaining === null ? "Pilih tanggal" : `Sisa ${calculations.daysRemaining} hari kalender`}</span>
            </div>
          )}
        </div>
      </div>

      {/* 3-Stage Progress Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Step 1 */}
        <div className="p-3.5 rounded-xl border border-[#1B365D]/25 bg-[#E8EEF5]/50 space-y-1.5 relative">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#1B365D]">Tahap 1</span>
            <CheckCircle2 className="w-4 h-4 text-[#1B365D]" />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Penyusunan & Pengiriman</h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Draf surat resmi dicetak dan dikirimkan dengan bukti nomor resi tercatat.
          </p>
        </div>

        {/* Step 2 */}
        <div
          className={`p-3.5 rounded-xl border space-y-1.5 relative ${
            calculations.isExpired
              ? "border-[#1B365D]/25 bg-[#E8EEF5]/50"
              : "border-[#1B365D]/25 bg-[#E8EEF5]/60 ring-2 ring-[#1B365D]/20"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#1B365D]">Tahap 2 • Aktif</span>
            <Clock className={`w-4 h-4 ${calculations.isExpired ? "text-[#1B365D]" : "text-brand-primary"}`} />
          </div>
          <h4 className="text-xs font-bold text-slate-900">Estimasi {durationDays} hari {isLaborCase ? "kerja" : "kalender"}</h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Tenggat sementara: <strong>{calculations.deadlineFormatted}</strong>.
          </p>
        </div>

        {/* Step 3 */}
        <div
          className={`p-3.5 rounded-xl border space-y-1.5 relative ${
            calculations.isExpired
              ? "border-amber-300 bg-amber-50/70 ring-2 ring-amber-500/30"
              : "border-slate-200 bg-slate-50 opacity-80"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider uppercase text-slate-600">Tahap 3</span>
            {calculations.isExpired ? (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            ) : (
              <Building2 className="w-4 h-4 text-slate-400" />
            )}
          </div>
          <h4 className="text-xs font-bold text-slate-900">
            {isLaborCase ? "Eskalasi Tripartit Disnaker" : "Langkah Hukum Formil"}
          </h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {calculations.isExpired
              ? "Periksa hasil perundingan dan dokumen tanggapan."
              : "Catat tanggapan. Segera cari bantuan jika keadaan mendesak."}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Progres Masa Tunggu Tanggapan</span>
          <span className="font-mono">{calculations.progressPercent}%</span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              calculations.isExpired ? "bg-red-500" : "bg-brand-primary"
            }`}
            style={{ width: `${calculations.progressPercent}%` }}
          />
        </div>
      </div>

      {/* Date Configuration Form */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label htmlFor="tracker-delivery-date" className="block font-semibold text-slate-700 mb-1">
            {isLaborCase ? "Tanggal mulai perundingan" : "Tanggal teguran diterima"}
          </label>
          <input
            id="tracker-delivery-date"
            type="date"
            value={deliveryDateStr}
            onChange={(e) => handleDeliveryDateChange(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/25"
          />
        </div>

        <div>
          <label htmlFor="tracker-duration-days" className="block font-semibold text-slate-700 mb-1">
            {isLaborCase ? "Senin–Jumat, libur nasional 2026–2027" : "Contoh waktu respons, periksa isi teguran"}
          </label>
          <select
            disabled={isLaborCase}
            id="tracker-duration-days"
            value={durationDays}
            onChange={(e) => handleDurationChange(Number(e.target.value))}
            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-800 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/25"
          >
            <option value={7}>7 hari kalender</option>
            <option value={14}>14 hari kalender</option>
            {isLaborCase && <option value={30}>30 hari kerja (Pasal 3 UU 2/2004)</option>}
          </select>
        </div>
      </div>

      {/* Interactive Action Checklist for Citizen */}
      <div className="space-y-2.5 pt-1">
        <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider text-brand-muted">
          <FileCheck2 className="w-4 h-4 text-brand-primary" />
          <span>Langkah Tindakan Selama Masa Tunggu:</span>
        </h4>

        <div className="space-y-2">
          <label
            htmlFor="step-letter-sent"
            className="flex items-start gap-2.5 p-3 min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer select-none text-xs transition-colors"
          >
            <input
              id="step-letter-sent"
              type="checkbox"
              checked={stepsCompleted.letterSent}
              onChange={() => toggleStep("letterSent")}
              className="mt-0.5 h-4 w-4 rounded text-brand-primary focus:ring-2 focus:ring-brand-primary"
            />
            <span className={stepsCompleted.letterSent ? "line-through text-slate-600" : "text-slate-800 font-medium"}>
              Surat permohonan bipartit / somasi telah dicetak dan dikirimkan ke alamat resmi.
            </span>
          </label>

          <label
            htmlFor="step-receipt-saved"
            className="flex items-start gap-2.5 p-3 min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer select-none text-xs transition-colors"
          >
            <input
              id="step-receipt-saved"
              type="checkbox"
              checked={stepsCompleted.receiptSaved}
              onChange={() => toggleStep("receiptSaved")}
              className="mt-0.5 h-4 w-4 rounded text-brand-primary focus:ring-2 focus:ring-brand-primary"
            />
            <span className={stepsCompleted.receiptSaved ? "line-through text-slate-600" : "text-slate-800 font-medium"}>
              Foto nomor resi ekspedisi atau tanda terima fisik tersimpan di Matriks Alat Bukti.
            </span>
          </label>

          <label
            htmlFor="step-followup-prepared"
            className="flex items-start gap-2.5 p-3 min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer select-none text-xs transition-colors"
          >
            <input
              id="step-followup-prepared"
              type="checkbox"
              checked={stepsCompleted.followupPrepared}
              onChange={() => toggleStep("followupPrepared")}
              className="mt-0.5 h-4 w-4 rounded text-brand-primary focus:ring-2 focus:ring-brand-primary"
            />
            <span className={stepsCompleted.followupPrepared ? "line-through text-slate-600" : "text-slate-800 font-medium"}>
              Berita Acara Kronologis Kejadian (BAP-Mandiri) telah disiapkan jika lawan tidak merespons.
            </span>
          </label>
        </div>
      </div>

      {/* Tactical Guidance Banner */}
      {calculations.isExpired ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <span className="font-bold text-red-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>Periksa kembali tenggat dan tanggapan</span>
            </span>
            <p className="text-red-800/90 text-[11px] leading-relaxed">
              Tanggal perkiraan telah lewat. Periksa risalah, bukti penerimaan dan tanggapan bersama pendamping hukum. Keterlambatan saja tidak membuktikan iktikad buruk.
            </p>
          </div>
          {onSwitchTab && (
            <button
              type="button"
              onClick={() => onSwitchTab("evidence")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shrink-0 shadow-xs"
            >
              <span>Cetak Berita Acara</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#E8EEF5]/70 border border-[#1B365D]/25 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
          <Info className="w-4 h-4 text-[#1B365D] shrink-0 mt-0.5" />
          <p className="text-[11px] text-[#1B365D]/90 leading-relaxed">
            <strong>Petunjuk:</strong> Jangan terpancing intimidasi verbal. Jika pihak lawan menghubungi lewat telepon, mintalah agar tanggapan dituangkan secara tertulis demi kepastian hukum.
          </p>
        </div>
      )}
    </div>
  );
}
