# HAKKU (Legal Consultation & Digital Paralegal Platform)

HAKKU adalah platform pendamping hukum digital dan asisten paralegal berbasis AI yang gratis untuk masyarakat Indonesia. Platform ini menyediakan wawancara & pendampingan kasus hukum berbasis korpus JDIH resmi (KUHP Baru UU No. 1/2023, PP No. 35/2021, PP No. 36/2021 jo. PP No. 51/2023, POJK No. 40/2024, UU PDP No. 27/2022), kalkulator kompensasi ketenagakerjaan deterministik, pemeriksa klausul kontrak berisiko (*contract red-flag scanner*), generator 5 surat hukum formal siap cetak A4 (Bipartit, Tripartit Disnaker, Somasi, BPSK, Kronologi LBH), audit matriks alat bukti, serta direktori bantuan hukum resmi (Posbankum, YLBHI, Kemnaker 1500-630, OJK 157, SAPA 129).

---

## Arsitektur Monorepo

```
HAKKU/
├── HAKKU-WEB/       # Next.js 15 App Router, React 19, Tailwind CSS v4, Neon Auth / PostgreSQL, Gemini 2.5 Flash
├── HAKKU-MOBILE/    # Flutter 3.x, Hive AES-256 (flutter_secure_storage), Biometric Lock, PDF Export
├── docs/            # Dokumentasi konfigurasi agent skills & domain
└── .github/         # CI/CD Workflows & Security Policies
```

---

## Quick Start (1 Menit untuk Penguji / Developer)

### 1. Prasyarat
- **Node.js**: v20.x atau v22.x LTS & npm
- **Flutter SDK**: v3.24+ & Dart v3.5+ (untuk membangun aplikasi Android/iOS)

### 2. Menjalankan HAKKU Web
```bash
cd HAKKU-WEB
cp .env.example .env.local   # Opsional: tanpa API Key / DB, otomatis jalan dengan Rule Engine & In-Memory Repo
npm ci
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000).

Migrasi database PostgreSQL (jika menggunakan `DATABASE_URL`):
```bash
npm run db:migrate
```

Pengujian, linting, dan build produksi:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### 3. Menjalankan HAKKU Mobile
```bash
cd HAKKU-MOBILE
flutter pub get
flutter run
```

Build APK teroptimasi (split-per-ABI, ~18-22 MB per arsitektur):
```bash
flutter build apk --release --split-per-abi
```

Pengujian & analisis mobile:
```bash
flutter analyze
flutter test
```

---

## Kebijakan Keamanan & Privasi (UU PDP No. 27/2022)

1. **Zero Hardcoded Secrets & Strict TLS**: Seluruh kredensial dimuat dari `.env.local` (lihat `HAKKU-WEB/.env.example`), dan koneksi PostgreSQL jarak jauh memverifikasi sertifikat TLS (`rejectUnauthorized: true`).
2. **PII Scrubber Otomatis Sebelum LLM**: Data pribadi sensitif (NIK 16 digit, NPWP, email, nomor HP, nomor rekening) disamarkan otomatis sebelum dikirim ke Google Gemini API (`gemini-2.5-flash`).
3. **Isolasi Multi-Tenant & Enkripsi Lokal**:
   - Web: Endpoint `/api/cases/*` menerapkan autentikasi dan isolasi ketat berdasarkan `user_id` pemilik sesi, serta validasi input Zod dengan batas ukuran dan rate limiting.
   - Mobile: Penyimpanan Hive dienkripsi dengan **AES-256** (`HiveAesCipher` + kunci di Android Keystore / iOS Keychain via `flutter_secure_storage`), proteksi biometrik (`FlutterFragmentActivity`), dan tombol **Hapus Seluruh Data Lokal (Right to Erasure)**.

---

## Panduan & Berkas Resmi

- [Panduan Desain & UI Token (Institutional Deep Navy Modern)](./HAKKU-WEB/DESIGN.md)
- [Arsitektur Web](./HAKKU-WEB/docs/ARCHITECTURE.md)
- [Kebijakan Pelaporan Kerentanan (Security Policy)](./SECURITY.md)
- [Kode Etik (Code of Conduct)](./CODE_OF_CONDUCT.md)
- [Panduan Kontribusi (Contributing Guide)](./CONTRIBUTING.md)
