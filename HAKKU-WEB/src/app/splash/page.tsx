import Link from "next/link";
import Image from "next/image";
import { ShieldCheck, Scale } from "lucide-react";

export default function SplashPage() {
  return (
    <div className="min-h-[80vh] bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-sm p-8 text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#1B365D] flex items-center justify-center overflow-hidden shadow-xs">
          <Image
            src="/HakkuIcon.png"
            alt="Logo HAKKU"
            width={64}
            height={64}
            priority
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            HAKKU: Pendamping Hukum Warga
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Akses konsultasi paralegal AI, kalkulator hak ketenagakerjaan PP 35/2021, pemeriksa kontrak, dan generator surat resmi berbasis regulasi JDIH Republik Indonesia secara gratis.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs text-slate-700">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
            <Scale className="w-4 h-4 text-[#1B365D] shrink-0 mt-0.5" />
            <span>Berbasis sumber resmi JDIH (KUHP Baru 2023, PP 35/2021, POJK 40/2024).</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <span>Privasi dijaga dengan penyamaran data pribadi otomatis sesuai UU PDP.</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/"
            className="aether-btn-primary min-touch-target flex-1 inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm font-bold"
          >
            Masuk ke Beranda HAKKU
          </Link>
          <Link
            href="/pendampingan"
            className="min-touch-target flex-1 inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm font-bold text-[#1B365D] bg-white border border-slate-300 hover:bg-slate-50 transition-colors"
          >
            Mulai Pendampingan
          </Link>
        </div>
      </div>
    </div>
  );
}
