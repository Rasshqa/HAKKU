# HAKKU — Pendamping Hukum Digital & Agentic AI Paralegal

**HAKKU** adalah platform pendamping hukum gratis untuk warga Indonesia yang tersedia di **Web**, **Android**, dan **iOS**. Dibangun untuk masyarakat biasa yang sering bingung saat berhadapan dengan masalah hukum — mulai dari PHK tanpa pesangon, penahanan ijazah, deposit kos ditahan, penipuan belanja online, intimidasi pinjol, hingga KDRT — HAKKU membantu warga memahami haknya dengan bahasa sehari-hari, membuat simulasi perhitungan dari data yang diberikan, menyusun surat resmi siap cetak A4, dan menindaklanjuti kasusnya secara terarah.

- **Web Aplikasi (Live):** [https://www.hakku.biz.id](https://www.hakku.biz.id)
- **Halaman Unduh Android & iOS:** [https://www.hakku.biz.id/unduh](https://www.hakku.biz.id/unduh) (`HAKKU.apk` & `HAKKU.ipa`)
- **Rilis Aplikasi Terbaru:** [GitHub Releases](https://github.com/Rasshqa/HAKKU/releases)

> HAKKU membantu menata fakta dan memeriksa dokumen awal. Untuk pendampingan perkara, keselamatan atau keputusan hukum, hubungi advokat atau layanan bantuan yang sesuai.

---

## Demo lokal dan hasil pengujian

[Rekaman demo dengan data sintetis](./docs/demo/HAKKU-demo.mp4) memperlihatkan simulasi hitung, penolakan, persetujuan, arsip kasus, dan ekspor dokumen. Sesi uji memakai akun lokal dan mesin aturan. Uji Google, layanan AI eksternal, serta sinkronisasi perangkat memerlukan lingkungan integrasi.

Lihat [hasil pengujian dan panduan operasi](./docs/technical-backlog-review.md) serta [status per butir](./docs/backlog-status.md). Pengembang perlu menjalankan migrasi persetujuan dan kuota pada database tujuan sebelum merilis server dan kedua klien.

## Cara kerja persetujuan agen

1. Web dan Flutter mengirim pertanyaan ke `POST /api/consultation/chat`. [Orkestrator](./HAKKU-WEB/src/modules/ai/agent-orchestrator.ts) memeriksa relevansi dan kelengkapan data sebelum menjalankan perhitungan.
2. Penanganan usulan memakai PostgreSQL untuk menyimpan identitas pemilik, alat, parameter asli dan masa berlaku. Pengguna memeriksa dampak tindakan di kartu persetujuan.
3. Kedua klien mengirim `gateId` dan `decision` ke `POST /api/agent/execute`. Server memutuskan usulan dan menyimpan perubahan kasus dalam satu transaksi.
4. Pengguna menyelesaikan unduhan, panggilan atau pemasangan jadwal di perangkat. Lihat [daftar kemampuan dan batas tiap alat](docs/technical-backlog-review.md).

```mermaid
flowchart TD
    U["Pengguna kirim masalah hukum (Web / Mobile)"] --> API["POST /api/consultation/chat"]
    API --> PII["Penyamaran berbasis pola + Cek Prompt Injection"]
    PII --> ORCH["Agentic Hakki Orchestrator (Task Decomposition)"]
    ORCH --> RO["Read-Only Tools (Otomatis)"]
    RO --> R1["Kueri DB Kasus, Kalkulator PP 35/2021, Audit Kontrak, Tenggat, Direktori LBH"]
    R1 --> SYN["Sintesis Jawaban Berbasis Data Nyata"]
    ORCH --> AG["Approval-Gated Tools (Ditahan)"]
    AG --> HITL["Gerbang Persetujuan di UI (Setujui / Tolak)"]
    HITL -- "Setujui & Jalankan" --> EXEC["POST /api/agent/execute (Auth + Zod + IDOR Guard)"]
    EXEC --> MUT["Tulis/Ubah DB PostgreSQL · Buka Draf A4 · Unduh .ics / Notifikasi HP"]
    HITL -- "Tolak" --> CANCEL["Ditolak, berkas tetap seperti semula"]
```

---

## Peta Fitur Web & Mobile (Android / iOS)

Tabel ini memetakan fitur menurut platform. Hasil pengujian setiap rilis dicatat di laporan teknis.

| Fitur | Web (`HAKKU-WEB`) | Mobile (`HAKKU-MOBILE`) | Kegunaan bagi Warga |
| :--- | :---: | :---: | :--- |
| **Wawancara & Agentic Hakki** | `/konsultasi` | Tab **Tanya Hakki** | Bedah masalah hukum dengan bahasa sehari-hari, lihat *Alur Agen*, jalankan perangkat langsung dari chat, dan simpan/buka ulang riwayat sesi. |
| **Pendampingan Terstruktur** | `/pendampingan` | Beranda → **Mulai Pendampingan** | Alur bertahap yang menyesuaikan seluruh kategori hukum Indonesia, dengan pertanyaan klarifikasi personal & rekomendasi jawaban. |
| **Kalkulator Pesangon & PKWT** | `/kalkulator` | Perangkat → **Kalkulator** | Simulasikan komponen berdasarkan kontrak, alasan, upah dan masa kerja. Periksa asumsi dengan pendamping hukum. |
| **Generator 5 Draf Surat A4** | `/dokumen` | Perangkat → **Draf Surat** | Buat dan periksa draf PDF A4: *Bipartit*, *Mediasi Disnaker*, *Somasi*, *Pengaduan BPSK*, dan *Kronologi LBH*. |
| **Pemeriksa Klausul Kontrak** | `/kontrak` | Perangkat → **Cek Kontrak** | Deteksi pasal merugikan pada kontrak kerja (PKWT/PKWTT), perjanjian sewa/kos, dan pinjaman beserta saran revisi. |
| **Matriks & Audit Alat Bukti** | `/bukti` | Perangkat → **Matriks Bukti** | Catat keberadaan bukti, susun kronologi dan periksa kelengkapan berkas. |
| **Kalkulator Tenggat & Daluwarsa** | `/tenggat` | Perangkat → **Tenggat Hukum** | Estimasi tanggal berdasarkan peristiwa yang dipilih. Perundingan bipartit memakai 30 hari kerja. Periksa kalender kantor dan peristiwa awal. |
| **Pengingat Tenggat** | Ekspor `.ics` | Notifikasi Lokal HP | Pasang pengingat tenggat langsung ke kalender laptop atau notifikasi bawaan HP (`flutter_local_notifications`). |
| **Kasus Saya & Perkara Berjalan** | `/kasus`, `/ongoing` | Tab **Kasus Saya** | Pantau status kasus, ceklis bukti, dan tindak lanjut perkara — tersinkronisasi otomatis antar Web dan Mobile. |
| **Direktori Bantuan Hukum (LBH)** | `/rujukan` | **Direktori LBH** | Direktori bantuan hukum dan nomor layanan. Periksa status dan tanggal pemeriksaan kontak. |
| **Pusat Darurat 24 Jam** | `/darurat` | Tombol **Darurat** | Akses panduan dan buka pilihan panggilan Polri `110` / SAPA KDRT & Anak `129`. |
| **Keamanan Perangkat & Privasi** | Cookie `HttpOnly` + Consent | **Hive AES-256** + **Biometrik** | Enkripsi data lokal di Android Keystore / iOS Keychain, kunci sidik jari/wajah, dan tombol **Hapus Seluruh Data Lokal**. |
| **Halaman Unduh Aplikasi** | `/unduh` + banner mobile | `HAKKU.apk` & `HAKKU.ipa` | Periksa ketersediaan paket per platform pada rilis yang dipilih. |

---

## Tangkapan Layar Aplikasi Web

| Beranda & Pendampingan Kasus | Kalkulator Pesangon PP 35/2021 |
| :---: | :---: |
| ![Beranda HAKKU Web](./docs/screenshots/web-beranda.png) | ![Kalkulator Pesangon PP 35/2021](./docs/screenshots/web-kalkulator.png) |

| Generator 5 Draf Surat A4 (PDF) | Pemeriksa Klausul Kontrak Berbahaya |
| :---: | :---: |
| ![Generator Surat Resmi A4](./docs/screenshots/web-dokumen.png) | ![Pemeriksa Klausul Kontrak](./docs/screenshots/web-kontrak.png) |

| Direktori Bantuan Hukum (LBH & Posbankum) | Halaman Unduh Android & iOS (`/unduh`) |
| :---: | :---: |
| ![Direktori Bantuan Hukum](./docs/screenshots/web-rujukan.png) | ![Halaman Unduh HAKKU Android & iOS](./docs/screenshots/web-unduh.png) |

---

## Tangkapan Layar Aplikasi Mobile (Android & iOS)

| Beranda & Hakki si Kancil | Tanya Hakki (Agentic AI) | Pusat Perangkat Hukum |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/mobile-beranda.png" width="240" alt="Beranda HAKKU Mobile" /> | <img src="./docs/screenshots/mobile-konsultasi.png" width="240" alt="Tanya Hakki Mobile" /> | <img src="./docs/screenshots/mobile-perangkat.png" width="240" alt="Perangkat Hukum Mobile" /> |

| Kalkulator Pesangon PP 35/2021 | Draf Surat Formil (Pratinjau A4) | Direktori Bantuan Hukum (LBH) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/mobile-kalkulator.png" width="240" alt="Kalkulator Pesangon Mobile" /> | <img src="./docs/screenshots/mobile-dokumen.png" width="240" alt="Draf Surat A4 Mobile" /> | <img src="./docs/screenshots/mobile-rujukan.png" width="240" alt="Direktori LBH Mobile" /> |

---

## Arsitektur Sistem & Struktur Monorepo

```mermaid
flowchart LR
    WEB["HAKKU-WEB\nNext.js 15 · React 19 · Tailwind v4"]
    MOB["HAKKU-MOBILE\nFlutter 3.x · Riverpod · Hive AES-256"]
    API["Next.js Route Handlers\n/api/consultation/chat · /api/agent/execute · /api/cases"]
    AUTH["Direct Google OAuth 2.0\nPKCE + HMAC-SHA256 Session"]
    DB[("PostgreSQL\nIsolasi Multi-Tenant user_id")]
    AI1["9router VPS\n(ai.hakku.biz.id · Eris-Kiro)"]
    AI2["Google Gemini 2.5 Flash\n(Fallback 1)"]
    AI3["Rule-Based Legal Engine\nKorpus lokal untuk ditinjau"]

    WEB --> API
    MOB -- "Bearer Google ID Token" --> API
    WEB --> AUTH
    MOB --> AUTH
    API --> DB
    API --> AI1
    AI1 -. "Fallback" .-> AI2
    AI2 -. "Fallback" .-> AI3
```

### Struktur Direktori

```text
HAKKU/
├── HAKKU-WEB/          # Aplikasi Web & REST API Backend (Next.js 15 App Router, TypeScript, Tailwind CSS v4)
│   ├── src/app/        # Halaman UI & Route Handlers (/api/agent/execute, /api/consultation/chat, /api/cases, dll.)
│   ├── src/modules/    # Domain engine: ai/ (orchestrator, actions, privacy), calculator/, contract/, document/, db/, legal/
│   ├── src/components/ # Komponen UI termasuk AgentWorkflowPanel, AgentActionCards, dan maskot Hakki si Kancil
│   └── tests/          # Tes web (Node test runner + tsx)
├── HAKKU-MOBILE/       # Aplikasi Android & iOS (Flutter 3.24+, Dart 3.5+, GoRouter, Riverpod, Hive AES-256)
│   ├── lib/domain/     # Model & engine lokal (AgentPlan, AgentApprovalGate, AiLegalService, kalkulator, korpus)
│   ├── lib/features/   # Layar Beranda, Wawancara, Perangkat, Kasus Saya, Direktori LBH, Darurat, Akun
│   └── test/           # Tes unit dan widget Flutter
├── docs/
│   ├── adr/            # Architecture Decision Records (ADR-0001 s.d. ADR-0004)
│   └── agents/         # Konvensi kerja agen & domain
└── .github/workflows/  # CI Quality Gate (Web & Mobile) + build otomatis iOS
```

---

## Keamanan dan penggunaan data

Web memakai OAuth Google dan kuki sesi bertanda tangan. Flutter mengirim ID token Google. Server memeriksa pemilik kasus, menyimpan usulan selama 15 menit, dan memproses satu keputusan per ID di PostgreSQL. Kalender dan panggilan masih memerlukan interaksi pada perangkat.

Penyamaran berbasis pola dapat melewatkan nama, alamat, dan konteks identitas. Gunakan data sintetis untuk demo. Riwayat web yang disimpan menggunakan penyimpanan peramban per akun. Data lama tanpa identitas pemilik tetap di perangkat dan dikecualikan saat membuka riwayat baru. Berkas JSON bukti dapat dibaca oleh penerima. Periksa isi berkas dan gunakan saluran pribadi.

## Quick Start (Untuk Developer & Evaluator)

### Prasyarat
- **Node.js** v20.x atau v22.x LTS & npm
- **Flutter SDK** v3.24+ & Dart v3.5+ (untuk menjalankan/membangun aplikasi Mobile)

### 1. Menjalankan HAKKU Web
```bash
cd HAKKU-WEB
cp .env.example .env.local   # Atur DATABASE_URL, AUTH_SECRET, NEXT_PUBLIC_APP_URL dan OAuth untuk alur akun
npm ci
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000). Untuk fitur akun dan persetujuan, ekspor `DATABASE_URL` ke proses migrasi dan gunakan database lokal yang terpisah.
```bash
npm run db:migrate
```

| Perintah (`HAKKU-WEB`) | Fungsi |
| :--- | :--- |
| `npm run dev` | Jalankan server pengembangan di port 3000 |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run lint` | Pemeriksaan ESLint |
| `npm test` | Jalankan tes Node. Lihat prasyarat PostgreSQL di laporan. |
| `npm run build` | Build produksi Next.js |

### 2. Menjalankan HAKKU Mobile (Android / iOS)
```bash
cd HAKKU-MOBILE
flutter pub get
flutter run
```

| Perintah (`HAKKU-MOBILE`) | Fungsi |
| :--- | :--- |
| `flutter analyze --no-fatal-infos` | Analisis statis kode Dart/Flutter |
| `flutter test` | Jalankan tes unit dan widget Flutter |
| `flutter build apk --release --split-per-abi` | Build APK rilis teroptimasi |

---

## Keputusan Arsitektur (ADR) & Dokumen Terkait

- [ADR-0005 tentang keputusan agen, privasi dan kuota](./docs/adr/0005-persetujuan-server.md)

Alasan teknis di balik setiap keputusan besar di proyek ini dicatat secara terbuka:

- [ADR-0001: Arsitektur Agentic Hakki dengan Tool Calling, Task Decomposition, dan Human-in-the-Loop](./docs/adr/0001-agentic-hakki-tool-calling-dan-hitl.md)
- [ADR-0002: Direct Google OAuth dengan PKCE dan Isolasi Data Multi-Tenant](./docs/adr/0002-direct-google-oauth-dan-isolasi-multi-tenant.md)
- [ADR-0003: Routing AI via 9router, Fallback Berlapis, dan Perlindungan Kuota Token](./docs/adr/0003-arsitektur-ai-9router-fallback-dan-penghematan-token.md)
- [ADR-0004: Sinkronisasi Lintas Platform Web–Mobile dan Enkripsi Lokal UU PDP](./docs/adr/0004-sinkronisasi-web-mobile-dan-enkripsi-lokal-uupdp.md)
- [Panduan Desain & Token UI](./HAKKU-WEB/DESIGN.md) · [Arsitektur Web](./HAKKU-WEB/docs/ARCHITECTURE.md) · [Kebijakan Keamanan](./SECURITY.md) · [Panduan Kontribusi](./CONTRIBUTING.md)

---

## Pembuat

Dibangun oleh **Rashqa Andrean Fitrah Sulaeman**
- GitHub: [@rasshqa](https://github.com/rasshqa)
- Instagram: [@rasshqa.tsx](https://instagram.com/rasshqa.tsx)
