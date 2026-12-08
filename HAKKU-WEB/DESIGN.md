# HAKKU Design System & Direction (Institutional Deep Navy Modern)

> **Project**: HAKKU (Digital Legal Companion & Paralegal AI)
> **Platforms**: `HAKKU-WEB` (Next.js) & `HAKKU-MOBILE` (Flutter)
> **Target Audience**: Masyarakat Indonesia pencari keadilan dan kepastian hukum
> **Brand Persona**: Berwibawa, objektif, menenangkan, terstruktur, berbasis peraturan perundang-undangan Republik Indonesia (JDIH)

---

## 1. Dial Liveliness (Antislop Direction)

- **ENERGY**: `2` (Seimbang, institusional modern, berwibawa seperti layanan publik & produk teknologi tier-1 — bukan template startup gelap atau neo-brutalist berlebihan).
- **RHYTHM**: `2` (Struktur bertahap mengikuti alur kerja hukum nyata: Cerita Masalah -> Klarifikasi Fakta -> Ringkasan Kasus -> Opsi & Checklist Tindakan).
- **MOTION**: `1` (Animasi fungsional dan halus hanya pada transisi status atau pergantian langkah; **nol** infinite spin/bounce/float, mematuhi `prefers-reduced-motion`).

---

## 2. Palet Warna Tunggal (Web & Mobile — WCAG AA >= 4.5:1)

- **Primary Brand (Deep Navy)**: `#1B365D` (Kontras 11.9:1 pada putih)
- **Primary Hover**: `#13294B`
- **Primary Light**: `#E8EEF5`
- **Accent Secondary (Dark Teal / Sah)**: `#0F766E` (Kontras 5.4:1 pada putih; latar `#CCFBF1`)
- **Accent Attention (Amber / Peringatan)**: `#B45309` (Kontras 5.02:1 pada putih; latar `#FEF3C7`)
- **Status Bahaya / Kedaruratan**: `#B3261E` (Kontras 6.4:1 pada putih; latar `#FEE2E2`)
- **Latar Belakang**: `#F8FAFC`
- **Permukaan (Card/Modal)**: `#FFFFFF`
- **Teks Utama**: `#0F172A` (Kontras 17.8:1 pada putih)
- **Teks Pendukung (Muted)**: `#475569` (Kontras 7.5:1 pada putih; **dilarang** memakai `slate-400` untuk teks terbaca)
- **Border**: `#CBD5E1` / `#E2E8F0` (Halus 1px, **tanpa** border hitam neo-brutalist dan **tanpa** neon cyan `#00F0FF`)

---

## 3. Tipografi

- **Display / UI Sans**: `Sora` (fallback `system-ui, -apple-system, sans-serif`)
- **Tabular / Kode Perkara / Nominal Rupiah**: `JetBrains Mono` (khusus angka, kode `HK-YYYY-XXXX`, dan nominal; tidak dipakai untuk heading dekoratif)
- **Prinsip**: Keterbacaan tinggi untuk dokumen dan penjelasan hukum warga awam.

---

## 4. Komponen, Aksesibilitas & Privasi

- **Sentuhan Mobile (Tap Targets)**: Seluruh tombol, tab, chip, dan input wajib >= 44 x 44 px (Web `.min-touch-target`) / 48 x 48 dp (Mobile).
- **Fokus Keyboard & ARIA**: Setiap kontrol memiliki `:focus-visible` ring 2px `#1B365D`; semua modal wajib mendukung `Escape`, `role="dialog"`, dan `aria-modal="true"`.
- **Kejujuran Konten**: Dilarang menampilkan data demo tersamar, klaim enkripsi/akurasi tanpa bukti, ikon generik AI (`Sparkles`), atau tanda em-dash (`—`).
- **Ikonografi**: Ikon domain hukum nyata (`Scale`, `FileText`, `Calculator`, `ShieldCheck`, `CheckCircle2`, `Phone`).
