"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X, User, AlertTriangle, ChevronDown, Download } from "lucide-react";
import { authClient } from "@/lib/auth/client";

interface NavLink {
  href: string;
  label: string;
}

const MAIN_LINKS: NavLink[] = [
  { href: "/pendampingan", label: "Pemecahan Kasus" },
  { href: "/konsultasi", label: "Konsultasi AI" },
  { href: "/kasus", label: "Kasus Saya" },
];

const TOOL_LINKS: NavLink[] = [
  { href: "/kontrak", label: "Cek Kontrak" },
  { href: "/kalkulator", label: "Kalkulator PHK" },
  { href: "/dokumen", label: "Draf Surat Resmi" },
  { href: "/bukti", label: "Matriks Bukti" },
  { href: "/tenggat", label: "Tenggat & Daluwarsa" },
  { href: "/rujukan", label: "Direktori LBH" },
  { href: "/unduh", label: "Unduh Aplikasi (Android & iOS)" },
];

const PRIMARY_LINKS: NavLink[] = [...MAIN_LINKS, ...TOOL_LINKS];

function AetherLogoMark() {
  return (
    <div className="relative w-9 h-9 rounded-xl border border-slate-200 shadow-xs flex items-center justify-center shrink-0 overflow-hidden bg-[#1B365D]">
      <Image
        src="/HakkuIcon.png"
        alt="Logo HAKKU"
        width={36}
        height={36}
        priority
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function HeaderInner() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [user, setUser] = useState<{ name?: string; email?: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    const syncAuth = () => {
      authClient
        .getSession()
        .then(({ data }) => {
          if (isMounted) {
            setUser(data?.user || null);
          }
        })
        .catch(() => {});
    };
    syncAuth();
    window.addEventListener("hakku-auth-change", syncAuth);
    return () => {
      isMounted = false;
      window.removeEventListener("hakku-auth-change", syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileMenuOpen(false);
    setToolsOpen(false);
  }

  const isToolActive = TOOL_LINKS.some((t) => pathname === t.href);

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <Link
          href="/"
          className="flex items-center gap-2.5 group whitespace-nowrap shrink-0 min-h-[44px]"
          aria-label="Beranda HAKKU"
        >
          <AetherLogoMark />
          <span className="font-extrabold text-xl tracking-tight text-[#0F172A]">
            HAKKU
          </span>
        </Link>

        {/* Zone 2: Clean Single-Line Navigation (Never Overflows) */}
        <nav
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
          aria-label="Navigasi Utama"
        >
          {MAIN_LINKS.slice(0, 2).map((link) => {
            const isActive = pathname === link.href;
            const isFeatured = link.href === "/pendampingan";
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D] focus-visible:ring-offset-2 ${
                  isFeatured
                    ? isActive
                      ? "px-3 bg-[#1B365D] text-white font-bold"
                      : "px-3 bg-[#E8EEF5] text-[#1B365D] hover:bg-[#1B365D] hover:text-white font-bold"
                    : isActive
                      ? "text-[#1B365D] font-bold after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:bg-[#1B365D]"
                      : "text-slate-700 hover:text-[#1B365D]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {/* Dropdown Perangkat Hukum */}
          <div
            className="relative"
            onMouseEnter={() => setToolsOpen(true)}
            onMouseLeave={() => setToolsOpen(false)}
          >
            <button
              type="button"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-expanded={toolsOpen}
              className={`relative py-2.5 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                isToolActive
                  ? "text-[#1B365D] font-bold after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:bg-[#1B365D]"
                  : "text-slate-600 hover:text-[#1B365D]"
              }`}
            >
              <span>Perangkat</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`} />
            </button>
            {toolsOpen && (
              <div className="absolute left-0 top-full pt-1 w-56 z-50">
                <div className="bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                  {TOOL_LINKS.map((tool) => (
                    <Link
                      key={tool.href}
                      href={tool.href}
                      onClick={() => setToolsOpen(false)}
                      className={`block px-4 py-2 text-xs font-semibold transition-colors ${
                        pathname === tool.href
                          ? "bg-[#E8EEF5] text-[#1B365D]"
                          : "text-slate-700 hover:bg-slate-50 hover:text-[#1B365D]"
                      }`}
                    >
                      {tool.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {MAIN_LINKS.slice(2).map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-2.5 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? "text-[#1B365D] font-bold after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2.5px] after:bg-[#1B365D]"
                    : "text-slate-600 hover:text-[#1B365D]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Compact Primary Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <Link
            href="/unduh"
            className="min-touch-target inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#1B365D] bg-[#E8EEF5] hover:bg-[#dce6f2] border border-[#1B365D]/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh App</span>
          </Link>

          <Link
            href="/darurat"
            className="min-touch-target inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#B3261E] bg-[#FEE2E2] hover:bg-red-100 border border-[#B3261E]/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Darurat</span>
          </Link>

          {user ? (
            <Link
              href="/akun"
              className="aether-btn-cyan min-touch-target inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
            >
              <User className="w-4 h-4" />
              <span>{user.name ? user.name.split(" ")[0] : "Akun"}</span>
            </Link>
          ) : (
            <Link
              href="/auth/masuk"
              className="aether-btn-primary min-touch-target inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              <span>Masuk</span>
            </Link>
          )}
        </div>

        {/* Mobile / Tablet Menu Trigger */}
        <div className="flex lg:hidden items-center gap-2">
          <Link
            href="/unduh"
            className="min-touch-target inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#1B365D] bg-[#E8EEF5] hover:bg-[#dce6f2] border border-[#1B365D]/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh App</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="min-touch-target px-3.5 py-2 text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu navigasi"}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span>Menu</span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-label="Menu Navigasi"
          className="lg:hidden border-b border-slate-200 bg-white px-4 py-5 space-y-4 animate-slide-up-fade shadow-lg"
        >
          <div className="flex flex-col space-y-1">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-bold ${
                pathname === "/" ? "bg-[#1B365D] text-white" : "text-slate-800 hover:bg-slate-50"
              }`}
            >
              Beranda
            </Link>
            {PRIMARY_LINKS.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-bold ${
                    isActive
                      ? "bg-[#1B365D] text-white"
                      : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/tentang"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[44px] flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-[#1B365D] hover:bg-slate-50"
            >
              Tentang & Privasi
            </Link>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center gap-2">
            {user ? (
              <Link
                href="/akun"
                onClick={() => setMobileMenuOpen(false)}
                className="min-touch-target flex-1 flex items-center justify-center px-4 py-2.5 text-xs font-bold text-[#1B365D] bg-slate-50 border border-slate-300 rounded-lg"
              >
                Akun ({user.name?.split(" ")[0] || "Warga"})
              </Link>
            ) : (
              <>
                <Link
                  href="/auth/masuk"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-touch-target flex-1 flex items-center justify-center px-3 py-2.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg"
                >
                  Masuk
                </Link>
                <Link
                  href="/auth/daftar"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-touch-target flex-1 flex items-center justify-center px-3 py-2.5 text-xs font-bold text-white bg-[#1B365D] rounded-lg"
                >
                  Daftar Baru
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function HeaderFallback() {
  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <AetherLogoMark />
          <span className="font-extrabold text-xl tracking-tight text-[#0F172A]">HAKKU</span>
        </Link>
      </div>
    </header>
  );
}

export function Header() {
  return (
    <Suspense fallback={<HeaderFallback />}>
      <HeaderInner />
    </Suspense>
  );
}
