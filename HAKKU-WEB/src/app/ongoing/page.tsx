"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  FolderLock,
  MessageSquare,
  Plus,
  Search,
  AlertCircle,
  RefreshCw,
  LogIn,
  Clock,
} from "lucide-react";
import { CaseRecord } from "@/modules/db/types";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";

const STATUS_LABELS: Record<string, { label: string; badgeClass: string }> = {
  active: {
    label: "Aktif Berjalan",
    badgeClass: "bg-[#E8EEF5] text-[#1B365D] border-[#CBD5E1]",
  },
  awaiting_help: {
    label: "Menunggu Mediasi / Tanggapan",
    badgeClass: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
  },
  resolved: {
    label: "Selesai",
    badgeClass: "bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]",
  },
  closed: {
    label: "Ditutup",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export default function OngoingCasesPage() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchCases = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    setRequiresAuth(false);
    try {
      const res = await fetch("/api/cases?limit=30");
      if (res.status === 401) {
        setRequiresAuth(true);
        setCases([]);
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setCases(json.data);
      } else {
        throw new Error(json.error || "Respons server tidak valid.");
      }
    } catch (err) {
      console.error("Gagal memuat kasus berjalan:", err);
      setErrorMsg(
        "Gagal memuat daftar perkara berjalan dari server. Periksa koneksi internet Anda lalu coba lagi."
      );
      setCases([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  const filteredCases = cases.filter((c) => {
    const matchesFilter =
      selectedFilter === "all" ||
      (selectedFilter === "active" && c.status === "active") ||
      (selectedFilter === "awaiting" && c.status === "awaiting_help") ||
      (selectedFilter === "resolved" && c.status === "resolved");

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === "" ||
      c.caseCode.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.categoryLabel.toLowerCase().includes(q);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      <section className="bg-white border-b border-slate-200 pt-8 pb-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <Breadcrumbs
            items={[
              { label: "Beranda", href: "/" },
              { label: "Perkara Berjalan", href: "/ongoing" },
            ]}
          />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Perkara Berjalan
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                Pantau progres negosiasi bipartit, masa tunggu somasi sesuai KUHPerdata, dan jadwal mediasi resmi Anda secara privat.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/pendampingan"
                className="aether-btn-primary min-touch-target inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Perkara Baru</span>
              </Link>
              <Link
                href="/konsultasi"
                className="min-touch-target inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-[#1B365D] font-bold text-sm rounded-xl border border-slate-300 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Wawancara Paralegal</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {/* Controls: Search & Filter Tabs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: "all", label: "Semua Perkara" },
              { id: "active", label: "Aktif Berjalan" },
              { id: "awaiting", label: "Menunggu Mediasi" },
              { id: "resolved", label: "Selesai" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedFilter(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedFilter === tab.id
                    ? "bg-[#1B365D] text-white border-[#1B365D]"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="ongoing-search" className="sr-only">
              Cari kode atau judul perkara
            </label>
            <input
              id="ongoing-search"
              type="text"
              placeholder="Cari kode atau judul perkara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#1B365D] focus:ring-2 focus:ring-[#1B365D]/25"
            />
          </div>
        </div>

        {/* Content States: Loading / Auth Required / Error / Empty / Data */}
        {isLoading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-[#1B365D] rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-600">
              Memuat status perkara berjalan...
            </p>
          </div>
        ) : requiresAuth ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-xs space-y-4">
            <FolderLock className="w-11 h-11 text-[#1B365D] mx-auto" />
            <div className="space-y-1.5">
              <h2 className="font-bold text-lg text-slate-900">
                Masuk untuk Mengakses Perkara Privat Anda
              </h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                Demi kepatuhan UU PDP No. 27/2022, arsip perkara cloud hanya dapat dilihat oleh pemilik akun. Anda tetap dapat menggunakan Kalkulator PHK, Pemeriksa Kontrak, dan Generator Surat tanpa login.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/auth/masuk?callbackUrl=/ongoing"
                className="aether-btn-primary min-touch-target inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk ke Akun</span>
              </Link>
              <Link
                href="/pendampingan"
                className="min-touch-target inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#1B365D] bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
              >
                <span>Mulai Pendampingan</span>
              </Link>
            </div>
          </div>
        ) : errorMsg ? (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center space-y-4"
          >
            <AlertCircle className="w-10 h-10 text-[#B3261E] mx-auto" />
            <div className="space-y-1">
              <h2 className="font-bold text-base text-slate-900">
                Gagal Memuat Data Perkara
              </h2>
              <p className="text-sm text-slate-700 max-w-md mx-auto">
                {errorMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={fetchCases}
              className="aether-btn-primary min-touch-target inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : filteredCases.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs space-y-4">
            <FolderLock className="w-11 h-11 text-slate-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="font-bold text-lg text-slate-900">
                Belum Ada Perkara Berjalan
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Belum ada berkas advokasi aktif untuk kriteria ini. Mulai alur pendampingan untuk menyimpan perkara baru secara terstruktur.
              </p>
            </div>
            <Link
              href="/pendampingan"
              className="aether-btn-primary min-touch-target inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Mulai Pendampingan Baru</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredCases.map((item) => {
              const statusMeta = STATUS_LABELS[item.status] || STATUS_LABELS.active;
              return (
                <article
                  key={item.id}
                  className="aether-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#1B365D]">
                        {item.caseCode}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h2>

                    <div className="flex items-center gap-3 text-xs text-slate-600 flex-wrap">
                      <span className="font-semibold text-[#1B365D]">
                        {item.categoryLabel}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(item.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                    <Link
                      href={`/kasus/${encodeURIComponent(item.caseCode)}`}
                      className="min-touch-target inline-flex items-center px-4 py-2 text-xs font-bold text-white bg-[#1B365D] hover:bg-[#13294B] rounded-lg transition-colors"
                    >
                      Buka Ruang Perkara
                    </Link>
                    <Link
                      href={`/dokumen?category=${encodeURIComponent(item.category)}`}
                      className="min-touch-target inline-flex items-center px-3 py-2 text-xs font-bold text-[#1B365D] hover:underline"
                    >
                      Siapkan Surat
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
