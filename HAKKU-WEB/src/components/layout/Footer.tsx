import React from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-[#13294B] text-white border-t border-[#1B365D] mt-auto print:hidden">
      {/* Legal Disclaimer Strip */}
      <div className="bg-[#13294B] border-b border-white/10 py-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start gap-4">
          <div className="p-2 bg-[#1B365D] text-white border border-white/20 rounded-lg shrink-0">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-xs text-zinc-400 leading-relaxed space-y-1">
            <p className="font-bold text-white text-sm">
              Pernyataan Batasan Layanan (Legal Disclaimer)
            </p>
            <p>
              HAKKU adalah platform pendamping hukum digital yang bertujuan memberikan edukasi awal, merapikan fakta, dan memfasilitasi navigasi langkah hukum. HAKKU <strong className="text-white">bukan kantor hukum dan bukan advokat</strong>, serta tidak mewakili Anda dalam proses peradilan.
            </p>
          </div>
        </div>
      </div>

      {/* Main Footer Grid */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8">
          <div className="sm:col-span-2 md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <Image
                src="/HakkuIcon.png"
                alt="Ikon HAKKU"
                width={32}
                height={32}
                className="w-8 h-8 rounded-lg border border-white/20 shrink-0 object-cover"
              />
              <span className="font-extrabold text-lg tracking-tight text-white">HAKKU</span>
            </div>
            <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">
              Platform pendampingan hukum warga berbasis regulasi positif Republik Indonesia. Membantu memetakan hak normatif, mengaudit kelengkapan bukti, dan menyiapkan dokumen hukum secara terstruktur.
            </p>
            <div className="pt-1">
              <div className="w-6 h-0.5 bg-[#1B365D] mb-2" />
              <p className="font-mono text-[11px] tracking-widest text-zinc-300 uppercase">
                PENDAMPING HUKUM WARGA
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-mono font-bold text-[#93C5FD] uppercase tracking-wider mb-3">
              Perangkat Hukum
            </h3>
            <ul className="space-y-2 text-xs text-zinc-400">
              <li>
                <Link href="/konsultasi" className="hover:text-white transition-colors">
                  Ruang Wawancara Kasus
                </Link>
              </li>
              <li>
                <Link href="/dokumen" className="hover:text-white transition-colors">
                  Draf Surat Somasi & Bipartit
                </Link>
              </li>
              <li>
                <Link href="/kalkulator" className="hover:text-white transition-colors">
                  Kalkulator Pesangon PP 35/2021
                </Link>
              </li>
              <li>
                <Link href="/bukti" className="hover:text-white transition-colors">
                  Matriks Alat Bukti (Pasal 184 KUHAP)
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-mono font-bold text-[#93C5FD] uppercase tracking-wider mb-3">
              Alur & Berkas
            </h3>
            <ul className="space-y-2 text-xs text-zinc-400">
              <li>
                <Link href="/pendampingan" className="hover:text-white transition-colors">
                  Mulai Pendampingan
                </Link>
              </li>
              <li>
                <Link href="/kasus" className="hover:text-white transition-colors">
                  Arsip & Pencarian Perkara
                </Link>
              </li>
              <li>
                <Link href="/tenggat" className="hover:text-white transition-colors">
                  Tenggat & Daluwarsa Hukum
                </Link>
              </li>
              <li>
                <Link href="/rujukan" className="hover:text-white transition-colors">
                  Direktori LBH & Posbankum
                </Link>
              </li>
              <li>
                <Link href="/akun" className="hover:text-white transition-colors">
                  Akun & Ruang Kerja
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-mono font-bold text-[#93C5FD] uppercase tracking-wider mb-3">
              Transparansi
            </h3>
            <ul className="space-y-2 text-xs text-zinc-400">
              <li>
                <Link href="/unduh" className="hover:text-white transition-colors">
                  Unduh Aplikasi (Android &amp; iOS)
                </Link>
              </li>
              <li>
                <Link href="/tentang" className="hover:text-white transition-colors">
                  Tentang HAKKU
                </Link>
              </li>
              <li>
                <Link href="/tentang#privasi" className="hover:text-white transition-colors">
                  Kebijakan Privasi (UU PDP)
                </Link>
              </li>
              <li>
                <Link href="/tentang#sumber" className="hover:text-white transition-colors">
                  Korpus Hukum JDIH
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-zinc-300">
          <p>© 2026 Rashqa Andrean Fitrah Sulaeman · HAKKU</p>
          <div className="flex items-center gap-4">
            <a
              href="https://instagram.com/rasshqa.tsx"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition-colors"
              aria-label="Instagram rasshqa.tsx"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>@rasshqa.tsx</span>
            </a>
            <a
              href="https://github.com/Rasshqa"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition-colors"
              aria-label="GitHub rasshqa"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span>rasshqa</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
