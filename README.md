# HAKKU — Pendamping Hukum Digital & Agentic AI Paralegal

**HAKKU** adalah platform pendamping hukum gratis untuk warga Indonesia yang tersedia di **Web**, **Android**, dan **iOS**. Dibangun untuk masyarakat biasa yang sering bingung saat berhadapan dengan masalah hukum — mulai dari PHK tanpa pesangon, penahanan ijazah, deposit kos ditahan, penipuan belanja online, intimidasi pinjol, hingga KDRT — HAKKU membantu warga memahami haknya dengan bahasa sehari-hari, menghitung nominal tuntutan secara akurat, menyusun surat resmi siap cetak A4, dan menindaklanjuti kasusnya secara terarah.

- **Web Aplikasi (Live):** [https://www.hakku.biz.id](https://www.hakku.biz.id)
- **Halaman Unduh Android & iOS:** [https://www.hakku.biz.id/unduh](https://www.hakku.biz.id/unduh) (`HAKKU.apk` & `HAKKU.ipa`)
- **Rilis Aplikasi Terbaru:** [GitHub Releases](https://github.com/Rasshqa/HAKKU/releases)

> **Catatan Batasan Layanan:** HAKKU adalah pendamping hukum digital untuk edukasi awal, perapian fakta, dan persiapan dokumen — bukan kantor hukum maupun advokat yang beracara di pengadilan.

---

## Skenario Demo Cepat untuk Juri (2 Menit)

Ingin langsung menguji seluruh kemampuan **Agentic AI** dan sinkronisasi lintas platform HAKKU? Coba alur singkat ini:

1. **Masuk dengan Akun Google** di [hakku.biz.id](https://www.hakku.biz.id) (centang persetujuan Kebijakan Privasi UU PDP terlebih dahulu).
2. **Buka Ruang Wawancara (`/konsultasi`)** dan kirim pesan seperti ini ke **Hakki si Kancil**:
   > *"Saya baru di-PHK efisiensi oleh PT Maju Jaya, gaji 6 juta, masa kerja 4 tahun. Tolong hitung pesangon saya, cek tenggat bipartit, siapkan surat bipartit, dan simpan kasus ini."*
3. **Amati 4 Prinsip Agentic AI Bekerja Nyata:**
   - Klik pill **Alur Agen** untuk melihat bagaimana Hakki memecah instruksi menjadi beberapa sub-tugas (*Task Decomposition*).
   - **Aksi Otomatis (*Read-Only Tools*)**: Kartu **Kalkulator PP 35/2021** dan **Tenggat Hukum** langsung terhitung dengan angka dan tanggal resmi — klik untuk membuka perangkat dalam kondisi sudah terisi otomatis (*auto-prefill*).
   - **Gerbang Persetujuan (*Human-in-the-Loop*)**: Aksi sensitif seperti **Simpan Kasus ke Basis Data** dan **Buat Draf Surat Bipartit** ditahan terlebih dahulu. Klik **Setujui & Jalankan** (atau **Tolak**) untuk mengontrol eksekusi permanen.
4. **Cek Sinkronisasi Web ↔ Mobile:** Buka **Kasus Saya** di Web atau login dengan akun Google yang sama di aplikasi **HAKKU Android/iOS** — berkas perkara yang baru disetujui langsung muncul dan tersinkronisasi.

---

## Bagaimana HAKKU Menerapkan 4 Prinsip Agentic AI

Ruang konsultasi HAKKU dirancang jauh melampaui chatbot tanya-jawab biasa:

1. **Bukan Sekadar Chatbot Respons Teks (*Beyond Text Generation*)**
   Setiap pesan di `/api/consultation/chat` masuk ke [agent-orchestrator.ts](./HAKKU-WEB/src/modules/ai/agent-orchestrator.ts), yang memicu komputasi hukum deterministik, kueri basis data, audit klausul kontrak, dan pembuatan aksi terstruktur — bukan hanya mengembalikan paragraf teks.
2. **Kemampuan Eksekusi Aksi (*Tool Calling / Action Execution*)**
   Menggunakan skema *native* OpenAI `tools` / `tool_calls` (dengan *hybrid fallback* agar tetap jalan di semua model), Hakki terhubung ke **10 formal tools** yang terbagi dua kategori:
   - **Read-Only Tools (otomatis):** `query_user_cases` (kueri PostgreSQL milik pengguna), `calculate_severance` (engine PP 35/2021), `analyze_contract`, `check_deadline`, `find_legal_aid`.
   - **Approval-Gated Tools (butuh izin pengguna):** `create_case_record` (tulis kasus ke PostgreSQL), `update_case_status` (ubah status kasus dengan cek kepemilikan), `prepare_legal_document` (susun draf A4), `schedule_legal_reminder` (ekspor kalender `.ics` di Web / notifikasi lokal di Mobile), `trigger_emergency_protocol` (panggilan darurat `110` / `129`).
3. **Perencanaan dan Siklus Otonomi (*Reasoning & Task Decomposition*)**
   Orkestrator memecah instruksi kompleks menjadi `AgentPlan` berisi langkah kerja bernomor (`AgentPlanStep`), mengeksekusi tool baca/hitung secara otonom (maksimal 2 putaran agar hemat token), lalu menyintesis jawaban akhir menggunakan data nyata dari hasil tool tersebut.
4. **Kendali Manusia (*Human-in-the-Loop / Approval Gate*)**
   Tidak ada aksi mutasi basis data, surat formil, pengingat, atau protokol darurat yang dieksekusi diam-diam. Semua tertahan di kartu **Gerbang Persetujuan** ([AgentWorkflowPanel.tsx](./HAKKU-WEB/src/components/consultation/AgentWorkflowPanel.tsx) di Web & [agent_workflow_widget.dart](./HAKKU-MOBILE/lib/features/consultation/widgets/agent_workflow_widget.dart) di Mobile) dan baru dijalankan melalui endpoint terautentikasi `POST /api/agent/execute` setelah pengguna menekan **Setujui & Jalankan**.

```mermaid
flowchart TD
    U["Pengguna kirim masalah hukum (Web / Mobile)"] --> API["POST /api/consultation/chat"]
    API --> PII["PII Scrubber (UU PDP) + Cek Prompt Injection"]
    PII --> ORCH["Agentic Hakki Orchestrator (Task Decomposition)"]
    ORCH --> RO["Read-Only Tools (Otomatis)"]
    RO --> R1["Kueri DB Kasus, Kalkulator PP 35/2021, Audit Kontrak, Tenggat, Direktori LBH"]
    R1 --> SYN["Sintesis Jawaban Berbasis Data Nyata"]
    ORCH --> AG["Approval-Gated Tools (Ditahan)"]
    AG --> HITL["Gerbang Persetujuan di UI (Setujui / Tolak)"]
    HITL -- "Setujui & Jalankan" --> EXEC["POST /api/agent/execute (Auth + Zod + IDOR Guard)"]
    EXEC --> MUT["Tulis/Ubah DB PostgreSQL · Buka Draf A4 · Unduh .ics / Notifikasi HP"]
    HITL -- "Tolak" --> CANCEL["Dibatalkan Bersih Tanpa Perubahan Data"]
```

---

## Fitur Lengkap Web & Mobile (Android / iOS)

Seluruh fitur inti HAKKU dibangun setara antara **Web** dan **Mobile**, ditambah keunggulan perangkat asli pada versi Mobile.

| Fitur | Web (`HAKKU-WEB`) | Mobile (`HAKKU-MOBILE`) | Kegunaan bagi Warga |
| :--- | :---: | :---: | :--- |
| **Wawancara & Agentic Hakki** | `/konsultasi` | Tab **Tanya Hakki** | Bedah masalah hukum dengan bahasa sehari-hari, lihat *Alur Agen*, jalankan perangkat langsung dari chat, dan simpan/buka ulang riwayat sesi. |
| **Pendampingan Terstruktur** | `/pendampingan` | Beranda → **Mulai Pendampingan** | Alur bertahap yang menyesuaikan seluruh kategori hukum Indonesia, dengan pertanyaan klarifikasi personal & rekomendasi jawaban. |
| **Kalkulator Pesangon & PKWT** | `/kalkulator` | Perangkat → **Kalkulator** | Hitung pesangon, UPMK, UPH, dan kompensasi PKWT sesuai **PP No. 35/2021** (nilai awal `0`, atau terisi otomatis dari chat). |
| **Generator 5 Surat Resmi A4** | `/dokumen` | Perangkat → **Draf Surat** | Buat & cetak PDF format A4 resmi: *Bipartit*, *Mediasi Disnaker*, *Somasi*, *Pengaduan BPSK*, dan *Kronologi LBH*. |
| **Pemeriksa Klausul Kontrak** | `/kontrak` | Perangkat → **Cek Kontrak** | Deteksi pasal merugikan pada kontrak kerja (PKWT/PKWTT), perjanjian sewa/kos, dan pinjaman beserta saran revisi. |
| **Matriks & Audit Alat Bukti** | `/bukti` | Perangkat → **Matriks Bukti** | Evaluasi kelengkapan bukti sesuai **Pasal 184 KUHAP & UU ITE**, terhubung ke berkas kasus, dan siap cetak kronologi A4. |
| **Kalkulator Tenggat & Daluwarsa** | `/tenggat` | Perangkat → **Tenggat Hukum** | Hitung batas waktu Bipartit (30 hari), gugatan PHK (1 tahun), Somasi (7/14 hari), BPSK, dan laporan SPKT. |
| **Pengingat Tenggat** | Ekspor `.ics` | Notifikasi Lokal HP | Pasang pengingat tenggat langsung ke kalender laptop atau notifikasi bawaan HP (`flutter_local_notifications`). |
| **Kasus Saya & Perkara Berjalan** | `/kasus`, `/ongoing` | Tab **Kasus Saya** | Pantau status kasus, ceklis bukti, dan tindak lanjut perkara — tersinkronisasi otomatis antar Web dan Mobile. |
| **Direktori Bantuan Hukum (LBH)** | `/rujukan` | **Direktori LBH** | Daftar instansi resmi terverifikasi: Posbankum, YLBHI/LBH, Kemnaker `1500-630`, OJK `157`, BPSK, Komdigi, SAPA `129`. |
| **Pusat Darurat 24 Jam** | `/darurat` | Tombol **Darurat** | Akses cepat panduan penyelamatan diri & panggilan langsung Polri `110` / SAPA KDRT & Anak `129`. |
| **Keamanan Perangkat & Privasi** | Cookie `HttpOnly` + Consent | **Hive AES-256** + **Biometrik** | Enkripsi data lokal di Android Keystore / iOS Keychain, kunci sidik jari/wajah, dan tombol **Hapus Seluruh Data Lokal**. |
| **Halaman Unduh Aplikasi** | `/unduh` + banner mobile | `HAKKU.apk` & `HAKKU.ipa` | Unduh langsung installer resmi Android & iOS dari GitHub Releases. |

---

## Tangkapan Layar Aplikasi Web

| Beranda & Pendampingan Kasus | Kalkulator Pesangon PP 35/2021 |
| :---: | :---: |
| ![Beranda HAKKU Web](./docs/screenshots/web-beranda.png) | ![Kalkulator Pesangon PP 35/2021](./docs/screenshots/web-kalkulator.png) |

| Generator 5 Surat Resmi A4 (PDF) | Pemeriksa Klausul Kontrak Berbahaya |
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
    AI3["Rule-Based Legal Engine\nKorpus JDIH (Fallback 2)"]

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
│   └── tests/          # 91 unit test (Node test runner + tsx)
├── HAKKU-MOBILE/       # Aplikasi Android & iOS (Flutter 3.24+, Dart 3.5+, GoRouter, Riverpod, Hive AES-256)
│   ├── lib/domain/     # Model & engine lokal (AgentPlan, AgentApprovalGate, AiLegalService, kalkulator, korpus)
│   ├── lib/features/   # Layar Beranda, Wawancara, Perangkat, Kasus Saya, Direktori LBH, Darurat, Akun
│   └── test/           # 37 unit & widget test Flutter
├── docs/
│   ├── adr/            # Architecture Decision Records (ADR-0001 s.d. ADR-0004)
│   └── agents/         # Konvensi kerja agen & domain
└── .github/workflows/  # CI Quality Gate (Web & Mobile) + build otomatis iOS
```

---

## Keamanan, Privasi (UU PDP No. 27/2022), & Efisiensi Token

1. **Direct Google OAuth 2.0 + PKCE**: Login langsung melalui Google Cloud Console tanpa domain perantara pihak ketiga, sesi cookie `HttpOnly` bertanda tangan HMAC-SHA256 di Web, dan verifikasi Google ID Token di Mobile.
2. **PII Scrubber Otomatis Sebelum LLM**: NIK 16 digit, NPWP, email, nomor HP, dan nomor rekening disamarkan otomatis sebelum teks dikirim ke penyedia AI eksternal, serta dilindungi dari *prompt injection*.
3. **Isolasi Data Multi-Tenant & Proteksi IDOR**: Setiap akses dan mutasi kasus memverifikasi `user_id` pemilik sesi, divalidasi dengan Zod, serta dilindungi *rate limiter* dan batas ukuran payload.
4. **Enkripsi Lokal & Right to Erasure di Mobile**: Penyimpanan Hive dienkripsi **AES-256** (`HiveAesCipher`) dengan kunci di Android Keystore / iOS Keychain, dukungan kunci biometrik, dan tombol hapus permanen seluruh data lokal.
5. **Penghematan Token**: *Sliding context window* (maksimal 8 pesan terakhir), kompresi riwayat lama, batas 15 giliran wawancara per sesi, serta siklus agen dibatasi maksimal 2 putaran.

---

## Quick Start (Untuk Developer & Evaluator)

### Prasyarat
- **Node.js** v20.x atau v22.x LTS & npm
- **Flutter SDK** v3.24+ & Dart v3.5+ (untuk menjalankan/membangun aplikasi Mobile)

### 1. Menjalankan HAKKU Web
```bash
cd HAKKU-WEB
cp .env.example .env.local   # Opsional: tanpa API Key/DB, tetap jalan dengan Rule Engine & In-Memory Repo
npm ci
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000). Jika memakai PostgreSQL (`DATABASE_URL`), jalankan migrasi terlebih dahulu:
```bash
npm run db:migrate
```

| Perintah (`HAKKU-WEB`) | Fungsi |
| :--- | :--- |
| `npm run dev` | Jalankan server pengembangan di port 3000 |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm run lint` | Pemeriksaan ESLint |
| `npm test` | Jalankan seluruh 91 unit test |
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
| `flutter test` | Jalankan seluruh 37 unit & widget test |
| `flutter build apk --release --split-per-abi` | Build APK rilis teroptimasi (~21–24 MB per ABI) |

---

## Keputusan Arsitektur (ADR) & Dokumen Terkait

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
