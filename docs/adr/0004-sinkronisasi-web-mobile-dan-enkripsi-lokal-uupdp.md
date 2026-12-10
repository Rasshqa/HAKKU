# ADR-0004: Sinkronisasi Lintas Platform Web–Mobile dan Enkripsi Lokal UU PDP

## Status
Accepted

## Date
2026-12-08

## Context
Sebagian besar masyarakat Indonesia mengakses layanan digital melalui ponsel, sering kali di lokasi dengan sinyal internet tidak stabil (seperti kantor Disnaker, kantor polisi, atau pengadilan). Namun, untuk mengetik kronologi panjang atau mencetak surat resmi A4, banyak pengguna juga merasa lebih nyaman membuka versi Web di laptop.

Tantangannya adalah memastikan:
- Fitur di Web, Android, dan iOS setara (tidak ada versi yang terasa "setengah jadi").
- Kasus yang disimpan di Mobile langsung muncul di Web (dan sebaliknya) tanpa harus keluar-masuk akun.
- Data perkara yang tersimpan di memori HP tetap aman bila ponsel hilang atau dipinjam orang lain, sesuai amanat UU PDP No. 27/2022.

## Decision
Kami menggunakan arsitektur **Offline-First Mobile + Cloud Sync Terpusat**:

1. **Satu Sumber Data Cloud (PostgreSQL)**:
   - Seluruh kasus pengguna disimpan di PostgreSQL melalui REST API `/api/cases`.
   - Saat pengguna login dengan akun Google yang sama di Web, Android, atau iOS, daftar kasus, status perkara, dan progres ceklis bukti langsung tersinkronisasi.
2. **Penyimpanan Lokal Terenkripsi di Mobile (`LocalStorage`)**:
   - Menggunakan **Hive** yang dienkripsi penuh dengan **AES-256** (`HiveAesCipher`).
   - Kunci enkripsi disimpan di **Android Keystore / iOS Keychain** melalui `flutter_secure_storage`, tidak pernah disimpan dalam teks biasa.
   - Dilengkapi kunci **Biometrik** (`local_auth`) serta tombol **Hapus Seluruh Data Lokal** (*Right to Erasure* sesuai UU PDP).
3. **Paritas Fitur & Identitas Visual**:
   - Seluruh perangkat utama (Wawancara Agentic Hakki, Pendampingan Terstruktur, Kalkulator PP 35/2021, Generator 5 Surat A4 PDF, Pemeriksa Kontrak, Matriks Bukti, Kalkulator Tenggat, Direktori LBH, Pusat Darurat) tersedia utuh di Web maupun Mobile.
   - Palet warna seragam **Institutional Deep Navy (`#1B365D`)** dengan teks kontras tinggi (putih di atas navy) dan maskot **Hakki si Kancil** yang konsisten.
   - Mobile menambahkan keunggulan perangkat asli: notifikasi lokal pengingat tenggat (`flutter_local_notifications`), panggilan cepat `tel:110` / `tel:129`, dan ekspor PDF langsung dari HP.

## Alternatives Considered

### 1. Membungkus Web dengan WebView (Hybrid Wrapper)
- **Kelebihan**: Hanya memelihara satu basis kode UI.
- **Kekurangan**: Tidak bisa berjalan saat offline, tidak mendukung enkripsi lokal AES-256 + biometrik secara native, dan terasa lambat di ponsel kelas menengah ke bawah.
- **Ditolak**: Akses offline dan keamanan perangkat lokal sangat krusial bagi pengguna aplikasi hukum.

### 2. Mobile Murni Offline Tanpa Sinkronisasi Cloud
- **Kelebihan**: Lebih sederhana di sisi backend.
- **Kekurangan**: Jika HP hilang atau pengguna berganti ke laptop untuk mencetak surat, seluruh riwayat perkara ikut hilang.
- **Ditolak**: Sinkronisasi akun Web–Mobile menjadi kebutuhan utama pengguna.

## Consequences
- Pengguna bisa mulai mencatat kasus di HP saat kejadian berlangsung, lalu mencetak surat somasi atau bipartit format A4 dari laptop di rumah.
- Setiap penambahan fitur inti (seperti Agentic Hakki dan Gerbang Persetujuan HITL) perlu dijaga paritasnya di `HAKKU-WEB` dan `HAKKU-MOBILE`.
- Distribusi aplikasi Android (`HAKKU.apk`) dan iOS (`HAKKU.ipa`) tersedia langsung melalui halaman `/unduh` yang terhubung ke GitHub Releases.
