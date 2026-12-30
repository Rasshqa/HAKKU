# HAKKU — Hasil pemeriksaan teknis dan panduan operasi

**Verifikasi rilis masih terbuka.** Pengujian lokal mencakup transaksi persetujuan dan pemisahan kasus di PostgreSQL. Tinjauan hukum independen, uji perangkat rilis, pengujian dengan penyedia eksternal serta verifikasi produksi masih terbuka. [Rincian per butir](backlog-status.md) memuat seluruh instruksi dari daftar awal dan satu nomor untuk setiap pemeriksaan.

## Lingkungan yang diperiksa

PostgreSQL terisolasi dan Web lokal memakai data sintetis. Pemeriksaan baca publik pada domain yang tercantum di README menghasilkan HTTP 403 untuk sembilan URL termasuk beranda, direktori dan konsultasi. Hasil ini hanya menyatakan respons dari jaringan pengujian. Verifikasi versi publik serta akses pengguna di lingkungan rilis tetap diperlukan. Google OAuth dan data akun produksi belum diuji.

## Perubahan yang memengaruhi pengguna

- Usulan tindakan bertahan 15 menit. Penolakan dicatat. Persetujuan dapat digunakan sekali. Klien versi sebelumnya yang masih mengirim parameter tindakan perlu diperbarui.
- Server membatasi jumlah permintaan AI per akun di seluruh instans. Sesi baru memiliki penghitung tersendiri. Riwayat peramban memakai kunci akun, riwayat lama tanpa identitas pemilik tetap berada di penyimpanan lokal. Pengguna perangkat bersama perlu menghapus data situs melalui pengaturan peramban bila selesai.
- Tautan bukti lama membawa nama dan kronologi dalam Base64. Web berhenti mengimpor dari URL serta membersihkan parameter setelah halaman dibuka. Ganti tautan dengan file JSON yang bisa disunting atau PDF untuk dibaca. File JSON berupa teks biasa dan dapat memuat nama dan catatan sumber. Kolom khusus NIK, alamat serta kontak dikecualikan. Penghapusan riwayat, log akses, atau salinan tautan lama pada layanan pihak lain memerlukan akses operator.
- Estimasi PHK memerlukan kontrak, penyebab, upah dan masa kerja yang konsisten. Kalkulator mengasumsikan nol untuk komponen tambahan yang tidak dimasukkan. Saat ada tunjangan atau fakta yang saling bertentangan, periksa komponen upah di kalkulator. Agen meminta konfirmasi apakah jumlah bulanan sudah termasuk tunjangan tetap atau tanpa tunjangan. Pemeriksaan memakai pesan terakhir. Susunan kalimat bebas dan penafsiran komponen upah masih perlu penelaahan.
- Skor wawancara memberikan masing-masing 25 poin untuk waktu, pihak, bukti dan tujuan. Matriks web menghitung transaksi atau kontrak 30, komunikasi 25, identitas pihak 20, minimal dua peristiwa 15 dan tautan ke bukti tersedia 10. Flutter menghitung dokumen 35, digital 25, keuangan 25, saksi 15. Keduanya mengukur isian dengan metode berbeda. Keaslian, penerimaan bukti, dan peluang menang memerlukan penilaian profesional.
- Seluruh entri korpus yang menunggu pemeriksaan memiliki status tinjauan dan tanggal verifikasi kosong. Pencocokan label hanya mendeteksi sebagian format kutipan. Tautan suatu kategori dapat mencakup satu di antara beberapa aturan yang diringkas.

### Pembaruan penyimpanan Android dan iOS

Setiap profil mendapatkan ID acak untuk perkara, draf, riwayat dan konfigurasi AI. Mode lokal memakai satu ruang bersama pada perangkat. Keluar menghapus token Google dan membatalkan notifikasi. Penghapusan melalui pengaturan mengosongkan penyimpanan semua akun pada perangkat. Kunci Hive tetap tersedia untuk membuka arsip kosong. Salinan pada server serta ekspor berada di luar penghapusan lokal.

Versi lama menyimpan perkara tanpa identitas pemilik. Aplikasi mempertahankan entri tersebut dalam arsip dan menyembunyikannya dari profil baru. Untuk pembaruan perangkat lama, lindungi salinan arsip dan akses kunci perangkat sebelum instalasi. Verifikasi kepemilikan bersama pengguna pada versi lama lalu simpan salinan yang dapat dibaca pengguna dengan persetujuan pengguna di tempat penyimpanan terlindungi. Sinkronkan kembali perkara server melalui akun Google yang benar. Pemulihan otomatis perkara khusus perangkat, draf, percakapan dan konfigurasi lama masih terbuka. Uji pemulihan pada salinan terisolasi sebelum distribusi. Jika kunci hilang atau arsip gagal dibuka, pertahankan berkas asli dan periksa akses ke penyimpanan aman perangkat. Penghapusan lokal juga menghapus entri lama.

## Alur sistem

```mermaid
flowchart LR
  W[Next.js] --> A[API dan pemeriksaan sesi]
  M[Flutter] --> A
  A --> Q[(PostgreSQL kuota)]
  Q --> O[Orkestrator]
  O --> F[Fakta, skema dan alat baca]
  O --> P[Penyamaran dan batas konteks]
  P --> L[Penyedia utama dan cadangan]
  L --> F
  O --> G[(Usulan per pengguna)]
  G --> D[Keputusan pengguna]
  D --> X[Transaksi persetujuan dan kasus]
  X --> R[Hasil server atau langkah perangkat]
```

Web memakai OAuth Google dengan state dan PKCE, token yang diperiksa, kemudian sesi bertanda tangan. Mobile mengirim ID token sebagai Bearer. Kedua jalur mencari ID kanonis melalui email akun yang sudah diverifikasi. Token gagal menghentikan jalur autentikasi tersebut. Cookie sesi web memiliki batas waktu. Uji pembatalan seluruh sesi lintas perangkat masih diperlukan.

- `POST /api/consultation/chat` menerima `sessionId`, `messages` dan `mode`. Respons berhasil memuat `data.reply`, `assessment`, `actions`, `agentPlan`, `approvalGates`, `turnInfo`, `groundingSources` dan `privacyMeta`. Parameter asli tersimpan di server. Periksa kartu sebelum merespons. Jika penyimpanan gagal, usulan ditandai gagal dan akses darurat tetap tersedia.
- `POST /api/agent/execute` menerima `{"gateId":"<uuid>","decision":"approve"}` atau keputusan `reject`. Kuki atau token menentukan pemilik. Bidang tambahan menghasilkan 400. Tanpa sesi menghasilkan 401. Usulan kedaluwarsa, milik akun lain, atau sudah diputus menghasilkan 409. `data.status` menyatakan hasil keputusan server. Pengguna membuka draf, menambah pengingat atau memulai panggilan di perangkat.
- `GET /api/cases` mengembalikan daftar milik akun. `POST /api/cases` memilih sumber dari kategori server. Rute detail, status, penghapusan, dan ceklis membatasi pemilik dalam kueri. Berkas tanpa pemilik perlu penanganan manual. Uji dua akun mencakup baca, status, ceklis dan hapus.
- `POST /api/calculator` memeriksa masa kerja, alasan dan angka. Lihat skema di `HAKKU-WEB/src/app/api/calculator/route.ts`. `POST /api/evidence/audit` menyediakan skor lokal dan pencarian opsional berdasarkan jenis bukti. `POST /api/documents/generate` menyiapkan draf untuk ditinjau.
- Panggilan alat formal memerlukan penyedia yang mendukungnya. Penyedia teks memakai hasil terstruktur yang diperiksa. Saat kunci tidak tersedia atau penyedia gagal, mode lokal dapat memakai aturan, meminta penjelasan dan menampilkan kartu berdasarkan perintah yang jelas. Ketersediaan penyedia, biaya, retensi, pemrosesan lintas negara, dan perlindungan masukan bebas perlu dikonfirmasi sebelum memakai data nyata.

## Hubungan data

```mermaid
erDiagram
  users |o--o{ cases : memiliki
  cases ||--o{ case_intakes : kronologi
  cases ||--o{ case_evaluations : telaah
  cases ||--o{ case_checklists : kelengkapan
  cases ||--o{ audit_events : riwayat
  users ||..o{ agent_approvals : user_id
  agent_approvals ||..o{ agent_approval_events : approval_id
  users ||..o{ ai_usage_windows : owner_id
  users ||..o{ consultation_turns : owner_id
```

Relasi putus-putus memakai identitas aplikasi agar skema lama dan baru bisa memakai tabel persetujuan yang sama. Tabel kasus dipilih berdasar kolom yang tersedia dan nama skema ditulis eksplisit. Berkas lama dapat memiliki pemilik kosong. Cek migrasi terhadap struktur yang berlaku pada lingkungan tujuan. Perubahan kasus, klaim persetujuan dan status eksekusi memakai koneksi yang sama. Riwayat minimal mencakup alat, pemilik, status dan waktu. Persetujuan berlaku per proposal. Permintaan konsultasi baru dapat membentuk proposal lain. Konfirmasi kalender atau panggilan di perangkat berada di luar transaksi.

Rute sesi mengembalikan profil pemilik atau nilai kosong dengan `no-store`. OAuth dan logout menangani sesi. Kalkulator, pembuatan dokumen, audit bukti dasar dan pemeriksaan kontrak dasar mengolah masukan langsung. Kontrak anonim memakai pemeriksaan lokal. Audit bukti dengan pencarian, konsultasi, analisis awal, arsip dan eksekusi agen memerlukan identitas. Pengujian [auth-guard](../HAKKU-WEB/tests/auth-guard.test.ts) dan [approval-postgres](../HAKKU-WEB/tests/approval-postgres.test.ts) mencakup penolakan sebelum penggunaan alat berbayar, akses pemilik dan percobaan akun kedua.

## Pengembangan dan pengujian

CI memakai Node 22. Pengukuran terakhir memakai Node 26.15.0 di mesin lokal. Gunakan Flutter dan PostgreSQL untuk uji integrasi. Isi variabel melalui penyimpanan rahasia lingkungan. Gunakan `NEXT_PUBLIC_APP_URL` hanya untuk origin publik, `DATABASE_URL` untuk basis data aplikasi, `AUTH_SECRET` acak untuk sesi, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_MOBILE_CLIENT_ID` dan `GOOGLE_IOS_CLIENT_ID` sesuai platform. Gunakan `LLM_PROVIDER=mock` untuk simulasi internal. Kunci AI server disetel lewat konfigurasi penyedia. Jaga variabel rahasia di luar bundel klien dan log. Untuk integrasi, aktifkan PostgreSQL dan OAuth. Mode memori hanya untuk pengembangan.

Dari HAKKU-WEB, jalankan `npm ci`, `npm run db:migrate`, `npm run typecheck`, `npm run lint`, `npm test`, `npm audit`, `npm run build`. Migrasi membaca variabel shell. Dari HAKKU-MOBILE, jalankan `flutter pub get`, `flutter analyze` dan `flutter test --coverage`. Kedua proyek membaca [vektor tenggat bersama](deadline-fixtures.json).

Gunakan **dua database PostgreSQL sementara terpisah**. `TEST_DATABASE_URL` menunjuk database kosong untuk tes arsip. Pengujian persetujuan memerlukan `DATABASE_URL` dan `HAKKU_TEST_DB` yang sama dan skema dari `schema.sql` serta `approvals.sql`. CI membuat database khusus. Jika ada tes dilewati, periksa nama variabel dan URL. Ulangi dari database baru untuk tes arsip. Perintah pengukuran lokal memakai `node --import tsx --test --experimental-test-coverage --test-coverage-include='src/**/*.ts' tests/*.test.ts`.

## Pemeliharaan data

Di PostgreSQL, setiap penghapusan arsip memanfaatkan relasi anak ON DELETE CASCADE. Riwayat keputusan dan kuota memakai ID aplikasi tersendiri. Saat memproses permintaan penghapusan akun, periksa juga kedua tabel kuota, keputusan, cadangan, penyimpanan lokal di Web dan Flutter, serta izin retensi yang berlaku. Pemeriksaan retensi dan pemulihan cadangan memerlukan operator lingkungan target.

## Hasil regresi lokal

| Pemeriksaan | Hasil dan lingkup |
| --- | --- |
| Node | 141 lulus, 0 gagal, 0 dilewati. Termasuk dua pengujian PostgreSQL nyata di klaster sementara. Cakupan file TypeScript yang termuat 87,02% baris, 76,10% cabang, 89,66% fungsi. TSX dan modul yang tidak dimuat berada di luar pengukuran. |
| PostgreSQL | Uji dua akun, perubahan parameter, penolakan, percobaan bersamaan, kedaluwarsa, kegagalan dalam transaksi, kuota dan hitungan giliran. Uji persetujuan lulus pada skema public dan legacy_v1. Uji terpisah membaca arsip ketika public.cases berbeda. Pengujian berdasarkan kode dan UUID mencakup detail, perubahan status, ceklis serta penghapusan. Pengguna kedua tetap dapat membuka berkasnya setelah seluruh percobaan akun pertama. Dua migrasi berulang di database lokal berhasil. |
| Web | Lint, pemeriksaan tipe dan build produksi lokal berhasil. Instalasi bersih dan pemeriksaan dependensi dilakukan pada putaran sebelumnya. Next.js menghasilkan 36 halaman statis. Hasil npm audit mencatat 0 temuan dari registri saat uji setelah pembaruan jsPDF, Zod, Next dan PostCSS. |
| Flutter | Analisis bersih dan 65 pengujian lulus. LCOV mencatat 2.527 dari 6.505 baris. APK debug Android berhasil dibangun. Uji instalasi, notifikasi dan penyimpanan rahasia pada perangkat fisik masih terbuka. |
| API lokal pada putaran terdahulu | Dua sesi sintetis pada build saat pengujian. Data upah yang belum dikonfirmasi memicu klarifikasi. Setelah konfirmasi, kartu estimasi dan satu usulan muncul. Akun kedua ditolak saat mengambil keputusan (409) serta membaca, mengubah status, memperbarui daftar periksa dan menghapus arsip (404). Pemilik berhasil menyimpan, membaca dan menghapus. Pengulangan persetujuan mendapat 409. |
| Chromium | Dua putaran sebelum pengetatan validasi upah memakai data sintetis, sesi lokal bertanda tangan, PostgreSQL dan penyedia mock. Estimasi muncul, penolakan menjaga jumlah kasus, persetujuan menambah satu, pengulangan keduanya menghasilkan 409. Kode kasus tampak di arsip. Impor dan ekspor JSON tanpa parameter URL, unduhan PDF diawali %PDF-. Perjalanan terakhir sekitar 14,1 detik termasuk akses alat dan PDF. |
| Responsivitas | Sepuluh rute pada 390 dan 1440 piksel menghasilkan HTTP 200 dan selisih lebar dokumen 0. Cakupan meliputi beranda, konsultasi, darurat, tenggat, kalkulator, kasus, rujukan, kontrak, bukti dan dokumen. Uji ini mengukur batas lebar. Pembaca layar memerlukan uji interaksi tersendiri. |

### Bukti lanjutan untuk P0

Tes memakai klaster PostgreSQL lokal dengan dua database sementara. Eksekusi ulang DDL persetujuan di skema uji berhasil. Sebelum menggunakan server baru pada instalasi yang sudah berjalan, terapkan [approvals.sql](../HAKKU-WEB/src/modules/db/approvals.sql) sesuai bagian migrasi. Pastikan peran pemilik bisa memasang pemicu dan peran aplikasi bisa menulis kejadian. Sertakan `public.agent_approval_events` dalam kebijakan akses, retensi dan penghapusan akun. Kejadian dibatasi ke metadata keputusan. ID pemilik tetap dapat dikaitkan dengan akun.

Konsultasi mengirim pesan pengguna yang disaring, kategori dan petunjuk tindak lanjut. Penilaian bukti mengirim jenis bukti yang tersedia. Analisis cerita dan kontrak dapat mengirim cuplikan setelah penyamaran. Aplikasi seluler dapat memakai Gemini dengan kunci pribadi. Tes mencegat permintaan sintetis dan tidak mengukur retensi pihak luar. Periksa [ketentuan Gemini](https://ai.google.dev/gemini-api/terms) untuk paket yang digunakan. Dokumentasikan operator, penyedia lanjutan, masa penyimpanan, pelatihan, akses petugas dan mekanisme penghapusan pada akun 9router dan Gemini yang digunakan sebelum menutup P0-04.13. [Dokumentasi 9router](https://docs.9router.com/) menjelaskan pemilihan rute. Tujuan akhir permintaan bergantung pada konfigurasi operator.

Menurut [ketentuan penggunaan data Gemini](https://ai.google.dev/gemini-api/terms), masukan dan jawaban pada layanan gratis dapat digunakan untuk pengembangan produk dan ditinjau manusia. Hindari mengirim informasi pribadi, sensitif atau rahasia melalui layanan gratis. Pada layanan berbayar, Google menyatakan bahwa masukan dan jawaban tidak dipakai untuk peningkatan produk, tetapi pencatatan untuk pencegahan penyalahgunaan tetap berlaku. [Kebijakan pemantauan](https://ai.google.dev/gemini-api/docs/usage-policies) menyebut masa 55 hari untuk data yang dicakup kebijakan itu. Jangan menganggap angka tersebut berlaku untuk log perantara atau semua konfigurasi. Catat jenis paket dan tujuan akhir tiap rute tanpa menyertakan kunci atau isi kasus.

## Performa

Lighthouse 13 pada build produksi lokal untuk halaman utama. Simulasi Chromium dengan konfigurasi telepon serta desktop. Angka bervariasi dengan beban mesin dan proses lain. Pengukuran pertama sudah memuat beberapa perubahan. LCP dan TBT dalam milidetik. TBT mengukur waktu pemblokiran. INP masih memerlukan pengukuran interaksi.

| Pengukuran | Performa | Aksesibilitas | LCP | CLS | TBT | Respons server ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Awal telepon | 71 | 100 | 1308 | 0 | 2288 | 20 |
| Awal desktop | 100 | 100 | 262 | 0 | 9 | 11 |
| Akhir telepon | 83 | 100 | 918 | 0 | 699 | 8 |
| Akhir desktop saat kompilasi Android | 55 | 100 | 1273 | 0 | 1579 | 204 |
| Ulang desktop setelah kompilasi | 100 | 100 | 304 | 0 | 6 | 59 |

Kueri berurutan dengan sesi sintetis pada localhost menghasilkan p50, p95, p99 sebesar 7, 13, 214 ms untuk 20 GET daftar kasus dan 10, 28, 28 ms untuk empat POST chat aturan lokal. Sampel ini terlalu kecil untuk mengukur p99 layanan publik. Hasil penyedia AI eksternal, INP, beban serentak, cold start dan jaringan lapangan masih perlu diukur. Skor rendah perlu diuji ulang pada mesin khusus dengan pengulangan yang sama.

## Migrasi dan pemulihan

Untuk revisi 2026-12-review.5, rilis API kasus lebih dulu. Server menormalkan kategori Flutter lama, mengabaikan sitasi dari klien dan menentukan sumber dari kategori. Klien baru tidak mengirim sumber pengisi yang diwajibkan server lama. Jika perlu kembali ke server lama, pulihkan klien yang kompatibel terlebih dahulu. Tidak ada migrasi ulang arsip lama dalam perubahan ini.

1. Pisahkan database, peran, OAuth, dan rahasia tiap lingkungan. Pulihkan salinan sintetis di staging. Periksa skema kasus aktif dan hak akses peran aplikasi. Ambil cadangan dan buktikan pemulihan ke database baru.
2. Uji DDL dua kali dengan peran pemilik tabel. Untuk instalasi baru jalankan `npm run db:migrate`. Pada skema kasus yang sudah ada, periksa kompatibilitas lalu terapkan `psql -v ON_ERROR_STOP=1 --single-transaction -f src/modules/db/approvals.sql` dengan variabel PG lingkungan tujuan. Pastikan tiga tabel terbaca dan dapat ditulis hanya dari peran aplikasi. Periksa koneksi TLS dan pool.
3. Rilis server yang sesuai, kemudian klien web dan Flutter. Verifikasi keputusan, kuota, arsip dan kontak darurat memakai akun sintetis staging. Kontrol persetujuan memerlukan PostgreSQL pada semua lingkungan. Saat proposal gagal disimpan, antarmuka menyatakan layanan persetujuan tidak tersedia. Periksa migrasi dan hak akses.
4. Jalankan pembersihan usulan setiap lima menit, termasuk saat sepi. Gunakan perintah berikut dengan peran aplikasi. Terapkan masa retensi yang telah disetujui untuk catatan keputusan dan penghitung. PostgreSQL juga menolak klaim setelah waktu kedaluwarsa meski jadwal terhenti.

Dari direktori HAKKU-WEB, atur koneksi PG untuk peran aplikasi dan jalankan perintah ini melalui penjadwal internal.

```sh
psql -X -v ON_ERROR_STOP=1 -f src/modules/db/expire-proposals.sql
```

5. Jika keputusan berulang mendapat 409, muat ulang arsip. Untuk kontensi atau kegagalan transaksi, korelasikan status dengan UUID permintaan dan waktu. Periksa lonjakan 5xx, latensi, mode lokal, alat gagal dan kuota. Hindari mencatat narasi, token, isi dokumen dan parameter tindakan. Isolasi layanan terdampak, batasi akses ke log, identifikasi lingkup, libatkan penanggung jawab insiden dan catat waktu pemulihan.
6. Untuk pemulihan, hentikan sementara mutasi, gunakan versi server terakhir yang menerapkan persetujuan server, dan pertahankan tabel tambahan. Jika data rusak, pulihkan cadangan ke instans baru, cocokkan jumlah kasus dan keputusan, uji isolasi serta kuota, kemudian alihkan koneksi. Staging, pemulihan cadangan dan pemantauan publik membutuhkan akses operator.

## Batas kemampuan perangkat agen

| Perangkat | Batas tindakan |
| --- | --- |
| query_user_cases | Mengambil ringkasan arsip pemilik sesi. Daftar dibatasi. |
| calculate_severance | Simulasi jika data jelas dan didukung aturan lokal. |
| analyze_contract | Menandai potongan yang perlu diperiksa dalam cuplikan kontrak. |
| check_deadline | Estimasi berdasarkan peristiwa dan tanggal awal yang dinyatakan. |
| find_legal_aid | Menampilkan direktori menurut kategori dan catatan pemeriksaan kontak. |
| create_case_record | Penyimpanan data yang diperiksa pengguna setelah persetujuan. |
| update_case_status | Memeriksa kode milik akun dan nilai status baru yang tersedia. |
| prepare_legal_document | Membuka isian draf. Pengguna meninjau dan mengirim secara terpisah. |
| schedule_legal_reminder | Menyiapkan file kalender atau permintaan notifikasi ke perangkat. |
| trigger_emergency_protocol | Membuka informasi keselamatan. Pengguna memilih layanan dan memulai panggilan. |

## Peninjauan materi hukum

### Hasil pemeriksaan 17 P0

[Bukti per butir, sumber dan batas pengujian](p0-validation.md) mencakup revisi 2026-12-review.7. Setelah [pembaruan 1.2.2](p0-1.2.2.md), tujuh butir memenuhi pemeriksaan lokal termasuk P0-07.02. P0-04.10 dan P0-06.21 masih parsial. P0-04.13, P0-06.02–04, P0-06.08–10 dan P0-06.23 memerlukan validasi lebih lanjut.

Pada analisis awal, Gemini dan 9router hanya menentukan kategori dan tingkat urgensi. Aplikasi menyusun pertanyaan, fakta dan nomor bantuan secara lokal. Pengujian memakai respons buatan untuk memeriksa bahwa nomor dan pasal dari penyedia tidak ditampilkan. Untuk konsultasi bebas, penyaringan pola masih dapat melewatkan klaim tanpa sitasi. Penyaringan angka panjang dapat menyamarkan nominal besar.

### Asal tanggal awal instrumen

Revisi 2026-12-review.5 mencatat tanggal awal instrumen utama pada 11 kategori web dan enam entri Flutter, terpisah dari tanggal telaah ahli. Tanggal historis BW mengikuti [kajian pada JDIH Tanjung Jabung Timur](https://jdih.tanjabtimkab.go.id/storage/documents/tZcUcegB6E1rKChABVohbCVdgcevdpsq2edIREw0.pdf#page=1). Penerapan per pasal dan golongan pada waktu tertentu perlu ditinjau terpisah.

- Rujukan ketenagakerjaan dan bantuan hukum mencakup [penundaan UU 2/2004](https://jdih.kemnaker.go.id/asset/data_puu/peraturan_file_314.pdf), [UU 13/2003](https://jdih.kemenkeu.go.id/api/download/fulltext/2003/13TAHUN2003UU.htm), [PP 35/2021](https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf) dan [UU 16/2011](https://peraturan.bpk.go.id/Details/39234/uu-no-16-tahun-2011).
- Untuk kategori lain, lihat [UU 5/1960](https://peraturan.bpk.go.id/Details/51310/uu-no-5-tahun-1960), [UU 22/2009](https://peraturan.bpk.go.id/Details/38654/uu-no-22-tahun-2009), [UU 25/2009](https://peraturan.bpk.go.id/Details/38748/uu-no-25-tahun-2009), [UU 20/2016](https://peraturan.bpk.go.id/Details/37595/uu-no-20-tahun-2016) dan [UU 20/2025](https://jdih.pu.go.id/internal/assets/assets/produk/UU/2025/12/2025uu20.pdf#page=183).
- Kalender nasional dibandingkan dengan pengumuman Sekretariat Negara untuk [2026](https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2026) dan [2027](https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027).

### Proses pembaruan

Untuk pembaruan P0-06.19, ubah rujukan serta catatan ketidakpastian pada web dan Flutter. Cocokkan ID instrumen, tautan dan tanggal yang dapat dibuktikan. Perbarui CORPUS_VERSION dan corpusVersion bersama. Jalankan `node --import tsx --test tests/privacy-and-legal.test.ts` dari HAKKU-WEB. Tinjau perbedaan sebelum menambahkan sidik SHA-256 yang dilaporkan ke daftar versi pada tes. Pertahankan versi lama. Uji arsip PostgreSQL dan fixture tenggat. Kutipan baru menyimpan sourceRevision di articles_cited. Kutipan lama tanpa metadata tetap terbaca dan versi asalnya tidak diketahui.

Rujukan yang diperiksa untuk pembaruan ini meliputi [KUHPerdata pada JDIH MA](https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-perdata/download/dokumen), [UU 1/2024](https://peraturan.go.id/files/uu-no-1-tahun-2024.pdf) dan [POJK 40/2024](https://ojk.go.id/id/regulasi/Pages/POJK-40-Tahun-2024-Layanan-Pendanaan-Bersama-Berbasis-Teknologi-Informasi.aspx). Pertanyaan luring terkait transaksi, penagihan dan PHK meminta pengguna memeriksa fakta, tanggal dan dokumen. Tanggal peninjauan ahli tetap kosong.


Perubahan hukum mengikuti alur pencatatan sumber primer, pemeriksaan pasal dan tanggal berlaku, penelusuran perubahan dan putusan, persetujuan penelaah, pembaruan versi dan fixture bersama, lalu pengujian dua platform. Simpan tanggal verifikasi hanya setelah tinjauan. Periksa kembali sebelum rilis dan saat ada perubahan. Versi saat ini masih memerlukan tinjauan profesional atas pesangon, PKWT, transisi KUHAP, dokumen, kontrak, matriks bukti, dan pemicu setiap tenggat.

- Periksa [UU 2/2004](https://www.peraturan.go.id/files/uu2-2004.pdf) dan [ikhtisar Putusan MK 132/PUU-XXIII/2025](https://s.mkri.id/public/content/persidangan/sinopsis/ikhtisar_4683_2730_%5B10%5D%20Ikhtisar%20132%20PUU%202025_UU%20PHI%20-ETRA%20%28ACC%20PM%20III%29.pdf) untuk pemicu sengketa kerja dan PHK.
- Simulasi kompensasi membutuhkan peninjauan bersama [PP 35/2021](https://www.peraturan.go.id/files/pp35-2021pjl.pdf) dan [ikhtisar putusan MK 168/PUU-XXI/2023](https://s.mkri.id/public/content/persidangan/sinopsis/ikhtisar_3724_2192_pdf%20Ikhtisar%20Putusan%20%20168_2023.pdf#page=31).
- Rujukan kalender meliputi [SKB 2026](https://www2.kemenkopmk.go.id/sites/default/files/pengumuman/2025-09/SKB%20Libur%20Nasional%20dan%20Cuti%20Bersama%20Tahun%202026.pdf) dan [SKB 2027](https://www2.kemenkopmk.go.id/sites/default/files/pengumuman/2026-09/SKB%20Libur%20Nasional%20dan%20Cuti%20Bersama%20Tahun%202027.pdf). Rumus memakai Senin–Jumat dan libur nasional untuk 2026–2027. Periksa cuti bersama, jadwal instansi, daerah dan tahun lain secara terpisah.
- Pemeriksaan awal administrasi dan pajak memakai [PERMA 6/2018](https://jdih.mahkamahagung.go.id/legal-product/perma-nomor-6-tahun-2018/download/dokumen#page=5) dan [UU 7/2021](https://jdih.kemenkeu.go.id/api/download/a9faab97-aca7-4f87-9fdc-faa8123d1454/7TAHUN2021UU.pdf#page=122). Periksa tanggal penerimaan dan upaya administratif yang sesuai dengan peristiwa.
- Tinjau alat bukti menurut tahap perkara dan masa peralihan bersama [UU 20/2025](https://www.peraturan.go.id/id/uu-no-20-tahun-2025). Periksa konteks layanan pada [Polri](https://www.polri.go.id/layanan-polisi-110), [SAPA](https://laporsapa129.kemenpppa.go.id/), [Kemnaker](https://lapormenaker.kemnaker.go.id/index.html), dan [OJK](https://ojk.go.id/id/berita-dan-kegiatan/publikasi/Pages/Jadwal-Operasional-Kontak-157.aspx). Pemeriksaan situs hanya mengonfirmasi informasi publik. Nomor darurat digunakan untuk kebutuhan nyata.

## Naskah demo dan batas klaim

Gunakan akun sintetis pada lingkungan lokal dan satu perusahaan fiktif. [Video cadangan 32 detik](demo/HAKKU-demo.mp4) menyusun delapan tangkapan layar pengujian dan keterangan. Tangkapan layar mendahului pengetatan validasi upah. Gunakan contoh dengan tunjangan di bawah untuk versi terkini. Durasi video mengikuti penyuntingan. Uji peramban kedua selesai dalam 14,1 detik. Siapkan koneksi kedua dan akun Google demo terpisah untuk latihan di tempat.

1. Masuk ke konsultasi. Sebutkan “Saya di-PHK PKWTT efisiensi karena perusahaan mengalami kerugian, upah 6 juta termasuk tunjangan tetap masa kerja 5 tahun. Hitung pesangon. Tolong simpan kasus PHK saya.” Buka Alur Agen. Periksa kartu kalkulasi dan tujuan penyimpanan. Tolak lalu periksa bahwa arsip kosong.
2. Ulangi dengan masa kerja empat tahun. Lihat `src/modules/calculator/engine.ts`. Mesin mengubah masa kerja menjadi bulan, mencari tingkat pesangon dan penghargaan masa kerja, menerapkan faktor alasan, lalu menjumlahkan komponen. PKWT memakai jalur proporsional dan komponen akhir kontrak bila tersedia. Angka simulasi perlu ditelaah. Setujui dan buka arsip.
3. Periksa kode yang sama di perangkat lain dengan akun yang sama saat pengujian sinkronisasi. Pada jalur terpisah buka Dokumen, periksa draf dan unduh PDF. Gunakan `LLM_PROVIDER=mock` untuk menunjukkan panduan lokal. Uji mode formal dengan penyedia yang mendukungnya di staging.
4. Jelaskan fungsi model dalam mengenali maksud dan menyusun jawaban. Validasi dan kalkulasi dilakukan aplikasi. Persetujuan pengguna mengontrol perubahan. AI membantu pengembangan melalui pemeriksaan kode, perubahan implementasi, dan penulisan tes. Pengujian lokal dan ulasan manusia diperlukan sebelum mengandalkan hasilnya.

Sebelum presentasi, cocokkan klaim dengan hasil uji. Bukti lanjutan yang diperlukan meliputi sinkronisasi perangkat dua arah, penanganan koneksi putus, SSO Google, peninjauan ahli, uji login baru hingga penyimpanan, audit aksesibilitas manual, dan latihan jaringan lokasi. Laporan ini mencatat pengujian lokal. Basis data dan deployment produksi berada di luar lingkungan uji ini.
