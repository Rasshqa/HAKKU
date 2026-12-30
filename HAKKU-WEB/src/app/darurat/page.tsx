import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, PhoneCall, ShieldAlert, ExternalLink, ArrowLeft } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";

export const metadata: Metadata = {
  title: "Bantuan darurat dan pengaduan | HAKKU",
  description:
    "Akses telepon polisi 110, SAPA 129 dan kontak pengaduan sesuai kebutuhan Anda.",
};

const EMERGENCY_HOTLINES = [
  {
    name: "Kepolisian Republik Indonesia (Darurat)",
    source: "https://www.polri.go.id/kontak/call-center-110",
    number: "110",
    href: "tel:110",
    badge: "24 Jam • Gratis",
    description:
      "Penculikan, penyekapan, kekerasan fisik, ancaman nyawa, perampokan, atau tindak pidana sedang berlangsung.",
  },
  {
    name: "Layanan SAPA 129 (KemenPPPA)",
    source: "https://laporsapa129.kemenpppa.go.id",
    number: "129",
    href: "tel:129",
    badge: "Perempuan & Anak",
    description:
      "Pengaduan KDRT, kekerasan terhadap perempuan dan anak, serta pendampingan rumah aman.",
  },
  {
    name: "LPSK (Perlindungan Saksi & Korban)",
    source: "https://e-ppid.lpsk.go.id/fasilitas-layanan-informasi",
    number: "150-148",
    href: "tel:150148",
    badge: "Informasi LPSK",
    description:
      "Permohonan perlindungan fisik, medis, psikologis, dan hukum bagi saksi atau korban tindak pidana.",
  },
  {
    name: "Satgas PASTI OJK (Pinjol Ilegal & Penipuan)",
    source: "https://ojk.go.id/id/berita-dan-kegiatan/publikasi/Pages/Jadwal-Operasional-Kontak-157.aspx",
    number: "157",
    href: "tel:157",
    badge: "Keuangan & Pinjol",
    description:
      "Pelaporan teror penagihan pinjaman online ilegal, penyebaran data pribadi, atau penipuan keuangan.",
  },
  {
    name: "Ombudsman RI (Maladministrasi Layanan)",
    source: "https://ombudsman.go.id",
    number: "137",
    href: "tel:137",
    badge: "Pelayanan Publik",
    description:
      "Pengaduan pungutan liar, penyalahgunaan wewenang, atau penundaan berlarut oleh instansi pemerintah.",
  },
];

export default function DaruratPage() {
  return (
    <div className="flex-1 flex flex-col bg-brand-bg py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        <Breadcrumbs
          items={[
            { label: "Beranda", href: "/" },
            { label: "Bantuan darurat" },
          ]}
        />

        <div className="bg-[#FEE2E2] border border-[#B3261E]/30 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#B3261E] font-extrabold text-lg">
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <h1>Jalur Bantuan Darurat Keselamatan Jiwa</h1>
          </div>
          <p className="text-sm text-slate-800 leading-relaxed">
            Jika Anda atau keluarga sedang berada dalam bahaya fisik, penculikan, penyekapan, atau kekerasan langsung, <strong>hubungi polisi di 110 dari tempat aman</strong>. Jika menelepon berisiko, minta orang tepercaya mencari bantuan.
          </p>
        </div>

        <p className="text-sm text-slate-700">Tombol membuka aplikasi telepon. Anda yang memulai panggilan. Jam layanan pengaduan berbeda-beda. Nomor diperiksa dari publikasi instansi pada Desember 2026.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {EMERGENCY_HOTLINES.map((item) => (
            <div
              key={item.name}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8EEF5] text-[#1B365D]">
                    {item.badge}
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#B3261E]">
                    {item.number}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{item.name}</h2>
                <a href={item.source} rel="noreferrer" target="_blank" className="inline-flex underline text-sm text-brand-primary py-2">Periksa informasi {item.number}</a>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
              <a
                href={item.href}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B3261E] text-white text-sm font-bold hover:bg-[#8E1D17] transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Buka telepon · {item.number}</span>
              </a>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#1B365D]" />
              <span>Butuh Pendampingan Pengacara Gratis (LBH)?</span>
            </h2>
            <p className="text-xs text-slate-600">
              Akses jaringan YLBHI, Posbankum Pengadilan, dan lembaga bantuan hukum di seluruh Indonesia.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/rujukan"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1B365D] text-white text-xs font-bold hover:bg-[#13294B] transition-colors"
            >
              <span>Direktori LBH</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
