"use client";

import React, { useState, useMemo } from "react";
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
      "Batas maksimal penyelesaian perundingan bipartit antara pekerja dan pengusaha sebelum dicatatkan ke Disnaker.",
  },
  {
    id: "phi_phk",
    title: "Daluwarsa Gugatan PHK ke PHI",
    category: "Ketenagakerjaan",
    days: 365,
    statutoryBasis: "Pasal 82 UU No. 2 Tahun 2004 (PPHI)",
    summary:
      "Gugatan pekerja atas pemutusan hubungan kerja hanya dapat diajukan dalam tenggang waktu 1 tahun sejak keputusan PHK diterima.",
  },
  {
    id: "somasi",
    title: "Tenggat Somasi / Teguran Wanprestasi",
    category: "Perdata & Kontrak",
    days: 14,
    statutoryBasis: "Pasal 1238 KUHPerdata",
    summary:
      "Tenggat waktu lazim (7–14 hari kalender) bagi pihak lawan untuk memenuhi prestasi sebelum dinyatakan lalai secara hukum.",
  },
  {
    id: "delik_aduan",
    title: "Daluwarsa Delik Aduan Pidana",
    category: "Pidana & ITE",
    days: 180,
    statutoryBasis: "Pasal 24 ayat (1) UU No. 1 Tahun 2023 (KUHP Baru)",
    summary:
      "Pengaduan tindak pidana delik aduan (seperti pencemaran nama baik) wajib diajukan paling lambat 6 bulan sejak korban mengetahui.",
  },
  {
    id: "ptun",
    title: "Batas Gugatan ke PTUN",
    category: "Administrasi Negara",
    days: 90,
    statutoryBasis: "Pasal 55 UU No. 5/1986 jo. UU No. 51/2009",
    summary:
      "Gugatan terhadap Keputusan Pejabat Tata Usaha Negara diajukan paling lambat 90 hari sejak keputusan diterima atau diumumkan.",
  },
  {
    id: "pajak",
    title: "Batas Keberatan Pajak (DJP)",
    category: "Pajak & Usaha",
    days: 90,
    statutoryBasis: "Pasal 25 ayat (3) UU KUP jo. UU HPP No. 7/2021",
    summary:
      "Surat keberatan pajak wajib diajukan dalam jangka waktu 3 bulan sejak tanggal Surat Ketetapan Pajak dikirim.",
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
  const start = new Date(`${startStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;

  if (!rule.isWorkingDays) {
    const out = new Date(start);
    out.setDate(out.getDate() + rule.days);
    return out;
  }

  const current = new Date(start);
  let added = 0;
  while (added < rule.days) {
    current.setDate(current.getDate() + 1);
    const day = current.getDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return current;
}

export default function TenggatHukumPage() {
  const [selectedId, setSelectedId] = useState<string>(INDONESIAN_DEADLINES[0].id);
  const [eventDate, setEventDate] = useState<string>("");

  const rule = useMemo(
    () => INDONESIAN_DEADLINES.find((r) => r.id === selectedId) || INDONESIAN_DEADLINES[0],
    [selectedId]
  );

  const deadlineDate = useMemo(() => computeDeadline(eventDate, rule), [eventDate, rule]);
  const daysRemaining = useMemo(() => {
    if (!deadlineDate) return null;
    const now = new Date();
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
              Hitung batas waktu resmi pengajuan gugatan, keberatan, atau pengaduan berdasarkan peraturan perundang-undangan Indonesia.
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
                Tanggal Kejadian / Surat Diterima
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
            <p className="text-sm text-slate-700 leading-relaxed">{rule.summary}</p>

            <div className="pt-3 border-t border-slate-200">
              {!deadlineDate ? (
                <p className="text-sm font-medium text-slate-600 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1B365D]" />
                  <span>Pilih tanggal kejadian untuk menampilkan batas waktu hukum resmi.</span>
                </p>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Batas Waktu / Jatuh Tempo Resmi
                  </p>
                  <p className="text-2xl font-extrabold text-[#1B365D]">
                    {deadlineDate.toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                  <p
                    className={`text-sm font-semibold flex items-center gap-1.5 ${
                      daysRemaining !== null && daysRemaining < 0
                        ? "text-red-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {daysRemaining !== null && daysRemaining < 0 ? (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>
                          Tenggat telah lewat {Math.abs(daysRemaining)} hari. Segera konsultasikan opsi hukum alternatif.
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
