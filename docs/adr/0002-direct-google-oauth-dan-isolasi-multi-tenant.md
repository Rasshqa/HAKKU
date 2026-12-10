# ADR-0002: Direct Google OAuth dengan PKCE dan Isolasi Data Multi-Tenant

## Status
Accepted

## Date
2026-12-08

## Context
Sebelumnya, HAKKU Web memakai `@neondatabase/auth` sebagai perantara login Google. Ada dua masalah nyata di lapangan:
1. Saat warga memilih akun Google, layar persetujuan Google menampilkan domain perantara `neon.tech`, bukan identitas HAKKU (`hakku.biz.id`). Ini menurunkan kepercayaan pengguna yang sedang membagikan masalah hukum sensitif.
2. Paket `@neondatabase/auth` memicu konflik *peer dependency* (`ERESOLVE`) dengan Next.js 15 saat proses build produksi di Vercel.

Selain itu, karena HAKKU berjalan di Web, Android, dan iOS sekaligus, kita butuh mekanisme autentikasi yang mulus di semua platform sekaligus menjamin isolasi data antar-pengguna secara ketat.

## Decision
Kami menghapus ketergantungan `@neondatabase/auth` dan menerapkan **Direct Google OAuth 2.0** langsung ke Google Cloud Console:

1. **Web (`HAKKU-WEB`)**:
   - Alur OAuth dikelola langsung melalui `/api/auth/google` dan `/api/auth/google/callback` menggunakan `state` (anti-CSRF) dan **PKCE** (`code_verifier` / `code_challenge`).
   - Sesi pengguna disimpan dalam cookie `HttpOnly`, `Secure`, `SameSite=Lax` yang ditandatangani dengan **HMAC-SHA256**.
   - Domain dinormalisasi ke `https://www.hakku.biz.id` agar callback URL konsisten dan terlindung dari *open redirect*.
2. **Mobile (`HAKKU-MOBILE`)**:
   - Menggunakan `google_sign_in` resmi (Android OAuth Client + iOS OAuth Client) dan mengirimkan Google ID Token melalui header `Authorization: Bearer <token>` ke backend HAKKU untuk sinkronisasi berkas dan konsultasi AI.
3. **Isolasi Multi-Tenant**:
   - Seluruh kueri dan mutasi berkas di `/api/cases/*` serta `/api/agent/execute` memverifikasi identitas sesi dan mencocokkan `user_id` pemilik berkas untuk mencegah akses lintas pengguna (IDOR).
4. **Persetujuan Privasi**:
   - Pengguna wajib menyetujui Kebijakan Privasi (UU PDP No. 27/2022) sebelum masuk dan memakai layanan.

## Alternatives Considered

### 1. Tetap Menggunakan Neon Auth (`@neondatabase/auth`)
- **Kelebihan**: Lebih sedikit kode OAuth yang perlu ditulis sendiri.
- **Kekurangan**: Menampilkan domain pihak ketiga `neon.tech` saat login dan memicu kegagalan build `ERESOLVE` pada Next.js 15.
- **Ditolak**: Mengganggu kepercayaan pengguna dan kestabilan deployment.

### 2. Memakai Penyedia Auth Pihak Ketiga Berbayar (Clerk / Auth0)
- **Kelebihan**: Fitur manajemen akun siap pakai.
- **Kekurangan**: Menambah biaya langganan, ketergantungan vendor, dan tambahan titik penyimpanan data pribadi warga.
- **Ditolak**: HAKKU dirancang gratis untuk masyarakat Indonesia dan meminimalkan pihak ketiga yang memegang data pengguna.

## Consequences
- Pengguna langsung melihat identitas HAKKU saat memilih akun Google, tanpa domain perantara asing.
- Build Vercel kembali bersih tanpa konflik dependensi.
- Sesi Web dan token Mobile dapat divalidasi oleh satu lapisan server (`getServerSessionUser`), sehingga data kasus di Web dan Mobile langsung sinkron pada akun yang sama.
