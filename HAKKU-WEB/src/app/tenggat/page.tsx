"use client";
import { deadlineDate as calculateCivilDate } from "@/modules/legal/deadline";


import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { Calendar, Clock, Scale, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";

interface LegalDeadlineRule {
  id: string;
  title: string;
  category: string;
  days: number;
  isWorkingDays?: boolean;
  statutoryBasis: string;
  summary: string;
}

const INDONESIAN_DEADLINES: LegalDeadlineRule[] = [
  {
    id: "bipartite",
    title: "Perundingan Bipartit PHK / Upah",
    category: "Ketenagakerjaan",
    days: 30,
    isWorkingDays: true,
    statutoryBasis: "Pasal 3 ayat (2) UU No. 2 Tahun 2004 (PPHI)",
    summary:
      "Pilih tanggal perundingan bipartit dimulai. Tanggal PHK atau pengiriman undangan belum tentu sama dengan tanggal mulai perundingan.",
  },
  {
    id: "phi_phk",
    title: "Daluwarsa Gugatan PHK ke PHI",
    category: "Ketenagakerjaan",
    days: 0,
    statutoryBasis: "Pasal 82 UU 2/2004 jo. Putusan MK 132/PUU-XXIII/2025",
    summary:
      "Hitung satu tahun sejak mediasi atau konsiliasi berakhir tanpa kesepakatan. Periksa tanggal risalah bersama penasihat hukum.",
  },
  {
    id: "somasi_7d",
    title: "Contoh tanggapan somasi 7 hari",
    category: "Perdata & Kontrak",
    days: 7,
    statutoryBasis: "Rekomendasi, sesuaikan isi teguran",
    summary: "Ikuti waktu respons yang tertulis pada surat.",
  },
  {
    id: "police_report",
    title: "Pengingat pengamanan bukti 3 hari",
    category: "Pidana & ITE",
    days: 3,
    statutoryBasis: "Saran praktis",
    summary: "Segera cari bantuan bila terancam.",
  },
  {
    id: "somasi",
    title: "Contoh tanggapan somasi 14 hari",
    category: "Perdata & Kontrak",
    days: 14,
    statutoryBasis: "Rekomendasi, sesuaikan isi teguran",
    summary:
      "Contoh 14 hari. Ikuti ketentuan dan tanggal dalam surat Anda.",
  },
  {
    id: "delik_aduan",
    title: "Daluwarsa Delik Aduan Pidana",
    category: "Pidana & ITE",
    days: 0,
    statutoryBasis: "Pasal 29 ayat (1) huruf a UU 1/2023",
    summary:
      "Bagi pengadu di Indonesia, hitung 6 bulan sejak mengetahui tindak pidana. Untuk pengadu yang tinggal di luar Indonesia, periksa aturan 9 bulan.",
  },
  {
    id: "ptun",
    title: "Batas Gugatan ke PTUN",
    category: "Administrasi Negara",
    days: 90,
    statutoryBasis: "Pasal 55 UU 5/1986 dan Pasal 5 PERMA 6/2018",
    summary:
      "Setelah upaya administratif, gunakan tanggal keputusan atas upaya tersebut diterima atau diumumkan. Untuk pihak ketiga atau prosedur khusus, periksa titik awal dengan pendamping hukum.",
  },
  {
    id: "pajak",
    title: "Batas Keberatan Pajak (DJP)",
    category: "Pajak & Usaha",
    days: 0,
    statutoryBasis: "Pasal 25 ayat (3) UU KUP jo. UU HPP No. 7/2021",
    summary:
      "Pilih tanggal pengiriman ketetapan atau tanggal pemotongan maupun pemungutan. Periksa pengecualian sebelum memakai estimasi tiga bulan.",
  },
  {
    id: "bpsk",
    title: "Batas Putusan BPSK (Konsumen)",
    category: "Konsumen",
    days: 21,
    isWorkingDays: true,
    statutoryBasis: "Pasal 55 UU No. 8 Tahun 1999 (Perlindungan Konsumen)",
    summary:
      "BPSK wajib mengeluarkan putusan paling lambat dalam waktu 21 hari kerja setelah gugatan konsumen diterima.",
  },
];

function computeDeadline(startStr: string, rule: LegalDeadlineRule): Date | null {
  if (!startStr) return null;
  const months = rule.id === "phi_phk" ? 12 : rule.id === "delik_aduan" ? 6 : rule.id === "pajak" ? 3 : 0;
  return calculateCivilDate(startStr, rule.days, rule.isWorkingDays, months);
}

export default function TenggatHukumPage() {
  const [selectedId, setSelectedId] = useState<string>(INDONESIAN_DEADLINES[0].id);
  const [eventDate, setEventDate] = useState<string>("");

  useEffect(() => {
    const key = "hakku_prefill_check_deadline";
    const draft = sessionStorage.getItem(key);
    if (!draft) return;
    sessionStorage.removeItem(key);
    try {
      const data = JSON.parse(draft);
      if (!data || Date.now() - data.savedAt > 15 * 60_000 || !Number.isFinite(data.savedAt)) return;
      const ids: Record<string, string> = {
        bipartite_30d: "bipartite", consumer_bpsk: "bpsk", phk_lawsuit_1y: "phi_phk", somasi_14d: "somasi", somasi_7d: "somasi_7d", police_report: "police_report",
      };
      if (Object.hasOwn(ids, data.kind) && typeof data.startDate === "string" && calculateCivilDate(data.startDate, 0)) {
        setSelectedId(ids[data.kind]);
        setEventDate(data.startDate);
      }
    } catch {
      // Discard stale or malformed browser drafts.
    }
  }, []);

  const rule = useMemo(
    () => INDONESIAN_DEADLINES.find((r) => r.id === selectedId) || INDONESIAN_DEADLINES[0],
    [selectedId]
  );

  const deadlineDate = useMemo(() => computeDeadline(eventDate, rule), [eventDate, rule]);
  const daysRemaining = useMemo(() => {
    if (!deadlineDate) return null;
    const now = new Date(new Date().toLocaleDateString("sv-SE", {timeZone: "Asia/Jakarta"}) + "T00:00:00Z");
    const diffMs = deadlineDate.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  }, [deadlineDate]);

  return (
    <div className="flex-1 flex flex-col bg-brand-bg py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        <Breadcrumbs
          items={[
            { label: "Perangkat Hukum", href: "/pendampingan" },
            { label: "Kalkulator Tenggat & Daluwarsa Hukum" },
          ]}
        />

        <div className="bg-white border border-brand-border rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B365D] uppercase tracking-wider">
              <Clock className="w-4 h-4" />
              <span>Hukum Acara Indonesia</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Kalkulator Tenggat & Daluwarsa Hukum
            </h1>
            <p className="text-sm text-slate-600">
              Pilih peristiwa dan tanggal awal untuk melihat estimasi. Pastikan ketentuan dan kalender instansi sebelum mengajukan berkas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="deadline-rule" className="text-xs font-bold text-slate-700">
                Jenis Tenggat Hukum
              </label>
              <select
                id="deadline-rule"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1B365D]"
              >
                {INDONESIAN_DEADLINES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="event-date" className="text-xs font-bold text-slate-700">
                {rule.id === "phi_phk" ? "Tanggal gagal mediasi atau konsiliasi" : "Tanggal awal sesuai keterangan"}
              </label>
              <div className="relative">
                <input
                  id="event-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1B365D]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border-2 border-[#1B365D]/20 bg-slate-50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1B365D]">
              <Scale className="w-4 h-4" />
              <span>{rule.statutoryBasis}</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{rule.summary} Estimasi sejak hari berikutnya. Hari kerja memakai Senin–Jumat dan libur nasional 2026–2027 saja. Periksa kalender instansi dan tanggal awal.</p>

            <div className="pt-3 border-t border-slate-200">
              {!deadlineDate ? (
                <p className="text-sm font-medium text-slate-600 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1B365D]" />
                  <span>{eventDate ? "Periksa tanggal awal. Kalender hari kerja hanya mencakup 2026–2027." : "Pilih tanggal awal untuk menghitung estimasi."}</span>
                </p>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    {rule.id.startsWith("somasi") || rule.id === "police_report" ? "Contoh pengingat" : "Estimasi tenggat hukum"}
                  </p>
                  <p className="text-2xl font-extrabold text-[#1B365D]">
                    {deadlineDate.toLocaleDateString("id-ID", {
                        timeZone: "UTC",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                  <p
                    className={`text-sm font-semibold flex items-center gap-1.5 ${
                      daysRemaining !== null && daysRemaining < 0
                        ? "text-red-700"
                        : "text-[#1B365D]"
                    }`}
                  >
                    {daysRemaining !== null && daysRemaining < 0 ? (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>
                          Tanggal perkiraan telah lewat {Math.abs(daysRemaining)} hari. Periksa langkah lanjutan bersama pendamping.
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Tersisa {daysRemaining} hari kalender dari hari ini.</span>
                      </>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/pendampingan"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B365D] text-white text-sm font-bold hover:bg-[#13294B] transition-colors"
            >
              <span>Mulai Pendampingan</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/dokumen"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-bold hover:bg-slate-50 transition-colors"
            >
              <span>Buat Surat Resmi</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
