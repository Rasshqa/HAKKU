# HAKKU — Status 484 pemeriksaan

Nomor mengikuti urutan daftar awal. [Pembaruan 1.2.2](p0-1.2.2.md) mencatat pengamanan tambahan dan batas verifikasinya. [Panduan teknis dan hasil](technical-backlog-review.md) menjelaskan bukti, skema, sumber dan batas pengukuran.

| Klasifikasi awal | Status pekerjaan | Jumlah |
| --- | --- | ---: |
| CONFIRMED ISSUE | Diubah dan diuji lokal | 207 |
| CONFIRMED ISSUE | Sebagian | 125 |
| ALREADY IMPLEMENTED | Tersedia, lihat lingkup | 18 |
| POTENTIAL ISSUE | Risiko terbuka | 30 |
| NEEDS VALIDATION | Perlu validasi | 93 |
| POTENTIAL ISSUE | Diubah dan diuji lokal | 3 |
| NEEDS VALIDATION | Diubah dan diuji lokal | 4 |
| NOT APPLICABLE | Cache respons dinonaktifkan | 4 |

Status lokal mengacu pada pemeriksaan tertentu di setiap kelompok. Butir yang membutuhkan pengujian lintas perangkat, penelaahan ahli atau layanan eksternal tetap terbuka. Klasifikasi POTENTIAL ISSUE mencatat dugaan awal. Kolom status menunjukkan hasil pemeriksaan terkini. NEEDS VALIDATION menunjukkan ketiadaan bukti memadai. Setiap baris mewarisi akar masalah, perubahan, berkas, hasil uji dan risiko dari kelompoknya.

Urutan kerja berikutnya dimulai dengan telaah hukum dan penanganan data sensitif, dilanjutkan pengujian kedua perangkat pada staging, lalu pengecekan rilis dan latihan juri.

Dari 17 P0 yang diperiksa kembali, tujuh memenuhi pemeriksaan lokal. Dari 99 P0, 88 diubah dan diuji lokal, satu sudah tersedia, dua masih parsial dan delapan memerlukan validasi. [Bukti, sumber dan risiko untuk 17 butir](p0-validation.md) serta [hasil regresi](technical-backlog-review.md#hasil-regresi-lokal).

## 1. Server-Side Agent Approval Gate (P0)

Kartu lama membawa parameter klien. Server kini menyimpan parameter, memeriksa sesi dan menghapus isi usulan setelah keputusan.

Berkas terkait meliputi [HAKKU-WEB/src/modules/db/approvals.ts](../HAKKU-WEB/src/modules/db/approvals.ts) · [HAKKU-WEB/src/modules/db/approvals.sql](../HAKKU-WEB/src/modules/db/approvals.sql) · [HAKKU-WEB/src/app/api/agent/execute/route.ts](../HAKKU-WEB/src/app/api/agent/execute/route.ts).

Pemeriksaan lokal mencakup approval-postgres dan uji browser. Pembersihan saat idle membutuhkan jadwal. Pastikan keputusan benar-benar tampil pada perangkat fisik.

Pemicu PostgreSQL mencatat ID usulan, pemilik, alat, peristiwa dan waktu. Isinya tidak menyalin parameter perkara. Tes [approval-postgres](../HAKKU-WEB/tests/approval-postgres.test.ts) memeriksa jejak keputusan, kegagalan dan percobaan serentak. [Web](../HAKKU-WEB/src/modules/ai/receipt.ts) dan [Flutter](../HAKKU-MOBILE/test/agent_action_test.dart) mencocokkan ID, alat dan hasil sebelum memperbarui kartu. P0-01.14 memakai [contoh hasil bersama](approval-fixtures.json) untuk lima alat. Uji PostgreSQL memeriksa keputusan lewat token seluler sintetis dan mencegah pemakaian ulang lewat sesi web. [Penyimpanan lokal](../HAKKU-MOBILE/lib/core/storage/local_storage.dart) memeriksa revisi sesi sebelum menyalin status. Uji ini belum mencakup Google langsung atau pengiriman notifikasi di perangkat.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-01.01 | Jangan mempercayai payload approval dari client. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.02 | Simpan proposal tindakan agen di database server. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.03 | Implementasikan unique approval ID. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.04 | Hubungkan setiap approval dengan user ID. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.05 | Simpan tool name dan payload asli di server. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.06 | Implementasikan expiration time untuk approval. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.07 | Implementasikan status pending, approved, rejected, expired, dan executed. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.08 | Validasi kepemilikan approval sebelum eksekusi. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.09 | Validasi status approval sebelum eksekusi. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.10 | Gunakan payload asli dari server saat eksekusi. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.11 | Cegah perubahan parameter setelah proposal dibuat. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.12 | Cegah eksekusi proposal yang sudah ditolak. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.13 | Implementasikan audit log untuk tindakan agen. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-01.14 | Pastikan approval gate bekerja konsisten di Web dan Mobile. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 2. Idempotency dan Transaction Safety (P0)

Keputusan dan mutasi berjalan terpisah. Pembaruan bersyarat dan mutasi kini memakai klien transaksi yang sama.

Berkas terkait meliputi [HAKKU-WEB/src/modules/db/approvals.ts](../HAKKU-WEB/src/modules/db/approvals.ts) · [HAKKU-WEB/src/modules/db/repository.ts](../HAKKU-WEB/src/modules/db/repository.ts).

Pengujian approval-postgres pada skema public dan legacy_v1 mencakup klaim serentak, pengecualian, respons 422 setelah mutasi, penghapusan payload serta status akhir. Uji HTTP mencakup pengulangan keputusan. Dua ID berbeda mewakili dua usulan. Respons hilang setelah commit perlu rekonsiliasi arsip.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-02.01 | Cegah eksekusi approval yang sama lebih dari sekali. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.02 | Implementasikan idempotency key. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.03 | Tambahkan unique constraint yang relevan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.04 | Gunakan database transaction untuk approval dan eksekusi tindakan yang mengubah database. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.05 | Tangani concurrent approval requests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.06 | Cegah duplikasi kasus akibat double-click. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.07 | Cegah duplikasi kasus akibat network retry. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.08 | Pastikan rollback berjalan jika eksekusi gagal. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-02.09 | Pastikan status approval konsisten dengan hasil eksekusi sebenarnya. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 3. Authorization dan Data Isolation (P0)

Beberapa pemeriksaan bergantung pada kebenaran user_id. Repositori SQL mewajibkan pemilik pada setiap kueri kasus. Klien pengembangan memisahkan penyimpanan per pengguna. Versi Flutter lama berbagi kunci arsip antarprofil. Versi ini membatasi data dengan identitas profil dan memeriksa sesi setelah operasi jaringan.

Berkas terkait meliputi [HAKKU-WEB/src/modules/db/repository.ts](../HAKKU-WEB/src/modules/db/repository.ts) · [HAKKU-WEB/src/app/api/cases](../HAKKU-WEB/src/app/api/cases) · [HAKKU-WEB/src/lib/auth/server.ts](../HAKKU-WEB/src/lib/auth/server.ts) · [HAKKU-MOBILE/lib/core/storage/local_storage.dart](../HAKKU-MOBILE/lib/core/storage/local_storage.dart) · [HAKKU-WEB/tests/approval-postgres.test.ts](../HAKKU-WEB/tests/approval-postgres.test.ts).

Pengujian approval-postgres, cases-postgres, security-hardening dan local_storage_isolation mencakup dua akun, kasus tanpa pemilik dan pergantian profil. Tes rute memakai kode dan UUID serta memeriksa ulang status dan ceklis pemilik. API lokal mengembalikan 404 pada akses lintas akun untuk detail, status, ceklis dan penghapusan. Audit peran database cloud, sesi lama dan sinkronisasi akun asli masih terbuka.

Rute sempat melewati pemeriksaan sesi dalam mode tes. [auth-guard](../HAKKU-WEB/tests/auth-guard.test.ts) menguji respons 401 untuk sepuluh operasi, termasuk audit bukti dengan pencarian eksternal. Sesi anonim mengembalikan data kosong tanpa cache. Lihat juga inventaris API pada panduan teknis. Bukti isolasi terbatas pada API di repositori dan dua akun sintetis.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-03.01 | Audit seluruh endpoint yang mengakses data pengguna. | POTENTIAL ISSUE | Diubah dan diuji lokal |
| P0-03.02 | Terapkan prinsip deny by default. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.03 | Perbaiki pemeriksaan ownership pada kasus dengan user_id bernilai null. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.04 | Tentukan kebijakan akses untuk anonymous records. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.05 | Pastikan pengguna tidak dapat mengakses kasus milik pengguna lain. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.06 | Pastikan pengguna tidak dapat mengubah status kasus milik pengguna lain. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.07 | Pastikan pengguna tidak dapat menghapus kasus milik pengguna lain. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.08 | Terapkan ownership validation langsung pada query database yang relevan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.09 | Audit potensi IDOR pada seluruh API. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-03.10 | Tambahkan integration test menggunakan dua akun pengguna berbeda. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 4. PII Protection dan AI Privacy (P0)

Konteks dan hasil alat dapat memuat identitas meski isi pesan sudah disaring. Batasi konteks dan samarkan di jalur penyedia. Riwayat web dipisah per akun.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/privacy.ts](../HAKKU-WEB/src/modules/ai/privacy.ts) · [HAKKU-WEB/src/modules/ai/openai-compatible.ts](../HAKKU-WEB/src/modules/ai/openai-compatible.ts) · [HAKKU-WEB/src/app/api/evidence/audit/route.ts](../HAKKU-WEB/src/app/api/evidence/audit/route.ts) · [HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx](../HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx) · [HAKKU-MOBILE/lib/core/network/dio_client.dart](../HAKKU-MOBILE/lib/core/network/dio_client.dart) · [HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart](../HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart) · [HAKKU-MOBILE/test/ai_consultation_test.dart](../HAKKU-MOBILE/test/ai_consultation_test.dart).

Pengujian hardening-regression, privacy-and-legal dan ai_consultation_test memakai identitas sintetis. Interceptor debug Dio yang berpotensi merekam header dihapus. Pola nama, alamat bebas dan kebijakan retensi pihak ketiga memerlukan pemeriksaan lanjutan.

[Konteks konsultasi](../HAKKU-WEB/src/lib/ai-guard.ts) memilih pesan pengguna dan menyamarkan isinya sebelum diringkas. Penyedia menerima jumlah fakta dan kategori. Identitas pada JSON alat disaring per nilai. Pencarian bukti memakai daftar jenis bukti. [Uji batas penyedia](../HAKKU-WEB/tests/hardening-regression.test.ts) memeriksa isi permintaan sintetis, data alat, masukan Gemini dan log kesalahan. [Uji Flutter](../HAKKU-MOBILE/test/ai_consultation_test.dart) memeriksa format identitas rapat dan tersamar. Nama bebas, alamat tanpa penanda dan retensi akun penyedia tetap perlu diperiksa.

P0-04.10 mencakup digit non-ASCII, pemisah tersembunyi, variasi nomor rekening dan deret minimal sembilan digit tanpa label. [Flutter](../HAKKU-MOBILE/test/ai_consultation_test.dart) dan [web](../HAKKU-WEB/tests/hardening-regression.test.ts) memeriksa bahwa upah pendek tetap terbaca. Angka besar juga dapat tersamarkan. Identitas tanpa penanda dan format terpisah belum seluruhnya terdeteksi. P0-04.13 memerlukan bukti pengaturan akun dan retensi log di setiap penyedia.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-04.01 | Audit seluruh data yang dikirim ke provider AI. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.02 | Terapkan PII scrubbing pada seluruh outbound AI context. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.03 | Jangan hanya melakukan scrubbing pada pesan user. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.04 | Scrub informasi pribadi pada confirmed facts. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.05 | Scrub informasi pribadi pada assessment context. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.06 | Scrub informasi pribadi pada judul kasus tersimpan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.07 | Scrub informasi pribadi pada assistant history. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.08 | Scrub informasi pribadi pada tool results. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.09 | Scrub informasi pribadi pada fallback AI requests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.10 | Pastikan NIK, NPWP, nomor rekening, email, nomor HP, dan informasi sensitif lainnya terlindungi. | CONFIRMED ISSUE | Sebagian |
| P0-04.11 | Evaluasi perlindungan nama dan alamat pengguna. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.12 | Hindari penyimpanan data sensitif pada application logs. | POTENTIAL ISSUE | Diubah dan diuji lokal |
| P0-04.13 | Evaluasi kebijakan penyimpanan data provider AI. | NEEDS VALIDATION | Perlu validasi |
| P0-04.14 | Tambahkan automated privacy tests menggunakan data sintetis. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-04.15 | Pastikan klaim privasi sesuai implementasi sebenarnya. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 5. Legal Deadline Calculation (P0)

Penambahan jumlah hari tetap gagal pada hari kerja dan tahun kabisat. Gunakan tanggal sipil, bulan kalender, tanggal wajib, libur nasional dan fixture bersama.

Berkas terkait meliputi [HAKKU-WEB/src/modules/legal/deadline.ts](../HAKKU-WEB/src/modules/legal/deadline.ts) · [HAKKU-WEB/src/app/tenggat/page.tsx](../HAKKU-WEB/src/app/tenggat/page.tsx) · [HAKKU-MOBILE/lib/features/tools/deadline_calculator_screen.dart](../HAKKU-MOBILE/lib/features/tools/deadline_calculator_screen.dart).

Pemeriksaan lokal mencakup hardening-regression, deadline_test.dart, docs/deadline-fixtures.json. Cakupan hari libur, hari awal dan pengecualian prosedural masih perlu penelaah.

[Fixture bersama](deadline-fixtures.json) menguji sembilan jenis, termasuk 29 Februari, akhir bulan dan pergantian tahun. Enam aturan yang didukung agen memakai hasil fungsi web. Format pengingat menetapkan pukul 09.00 WIB. [Flutter](../HAKKU-MOBILE/test/deadline_test.dart) memeriksa tanggal rusak dan konversi UTC. Tampilan membedakan contoh pengingat dari hasil aturan. Kalender kerja dibatasi pada 2026–2027. Cuti bersama, aturan instansi, izin dan pengiriman notifikasi pada perangkat tetap terbuka.

P0-05.03 diuji dari 730 tanggal awal pada kalender 2026 dan 2027. Cakupan hari kerja memakai Senin–Jumat dikurangi libur nasional. Cuti bersama dan aturan instansi memerlukan konfirmasi terpisah. P0-05.11 dan P0-06.11 telah diperiksa untuk sembilan pilihan. [Rincian pemicu](p0-validation.md#sembilan-tenggat-dan-pengingat) memuat batas pengujian dan pengecualian prosedural.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-05.01 | Perbaiki perhitungan tenggat bipartit yang menggunakan 30 hari kalender untuk label 30 hari kerja. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.02 | Bedakan hari kalender dan hari kerja. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.03 | Tangani akhir pekan dan hari libur resmi sesuai aturan yang berlaku. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.04 | Jangan menyamakan satu tahun kalender dengan 365 hari. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.05 | Tangani leap year. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.06 | Tangani pergantian bulan dan tahun. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.07 | Gunakan timezone yang konsisten. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.08 | Validasi tanggal awal perhitungan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.09 | Jangan menggunakan tanggal saat ini secara diam-diam jika tanggal kejadian tidak valid atau belum diketahui. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.10 | Bedakan tenggat berdasarkan undang-undang dengan tenggat rekomendasi. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.11 | Validasi dasar hukum setiap jenis tenggat. | NEEDS VALIDATION | Diubah dan diuji lokal |
| P0-05.12 | Pastikan hasil perhitungan konsisten antara Web, Mobile, dan Agentic AI. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-05.13 | Tambahkan boundary tests untuk seluruh jenis tenggat. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 6. Legal Knowledge Verification (P0)

Kategori dan kutipan dari klien dapat berbeda dengan rujukan server. Rekonstruksi sumber saat menyimpan, tandai status tinjauan, perbarui sebagian rujukan.

Berkas terkait meliputi [HAKKU-WEB/src/modules/legal/corpus.ts](../HAKKU-WEB/src/modules/legal/corpus.ts) · [HAKKU-WEB/src/app/api/cases/route.ts](../HAKKU-WEB/src/app/api/cases/route.ts) · [HAKKU-MOBILE/lib/domain/legal/legal_corpus.dart](../HAKKU-MOBILE/lib/domain/legal/legal_corpus.dart).

Pemeriksaan lokal mencakup domain, privacy-and-legal, pemeriksaan sumber dalam panduan. Validasi independen atas semua aturan, tanggal berlaku dan kesesuaian templat masih terbuka.

[Korpus web](../HAKKU-WEB/src/modules/legal/corpus.ts) dan [daftar luring](../HAKKU-MOBILE/lib/domain/legal/legal_corpus.dart) menggunakan versi bersama. Tanggal verifikasi kosong berarti belum ada penilaian. Rujukan KUHPerdata mengarah ke dokumen MA. [Tes versi](../HAKKU-WEB/tests/privacy-and-legal.test.ts) memeriksa sidik isi kedua platform. [Tes arsip](../HAKKU-WEB/tests/approval-postgres.test.ts) membaca kembali revisi setiap kutipan dari PostgreSQL. [Panduan luring](../HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart) membedakan petunjuk praktis dan rujukan awal. Telaah peraturan, tautan setiap instrumen, tanggal berlaku, hasil AI bebas serta kelayakan materi memerlukan peninjauan lanjutan.

P0-06.14–16 memakai ID, tautan spesifik dan tanggal awal instrumen utama untuk 11 kategori web dan enam entri Flutter. [Skema pengajuan](../HAKKU-WEB/src/modules/db/types.ts) menormalkan kategori lama dan mengabaikan sumber kiriman klien. Rujukan tambahan dalam satu kategori belum seluruhnya ditinjau. P0-06.20 dan P0-06.22 memisahkan petikan, penjelasan serta saran dan menampilkan ketidakpastian. [Pemeriksaan kontrak](../HAKKU-WEB/src/modules/contract/ai-enhancer.ts) menolak petikan yang tidak ditemukan. P0-06.21 tetap parsial karena penyaringan sitasi belum menilai seluruh klaim dalam bahasa bebas. [Catatan telaah hukum](technical-backlog-review.md#peninjauan-materi-hukum) memuat sumber, perbaikan perhitungan dan batas validasi.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-06.01 | Audit seluruh korpus hukum HAKKU. | NEEDS VALIDATION | Diubah dan diuji lokal |
| P0-06.02 | Validasi peraturan menggunakan sumber resmi. | NEEDS VALIDATION | Perlu validasi |
| P0-06.03 | Periksa status keberlakuan setiap peraturan. | NEEDS VALIDATION | Perlu validasi |
| P0-06.04 | Periksa perubahan, pencabutan, dan putusan pengadilan yang memengaruhi aturan. | NEEDS VALIDATION | Perlu validasi |
| P0-06.05 | Periksa referensi KUHAP dan peraturan lain yang mengalami perubahan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.06 | Validasi ulang dasar hukum kalkulator pesangon. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.07 | Validasi ulang dasar hukum kompensasi PKWT. | NEEDS VALIDATION | Diubah dan diuji lokal |
| P0-06.08 | Validasi ulang dasar hukum matriks bukti. | NEEDS VALIDATION | Perlu validasi |
| P0-06.09 | Validasi ulang dasar hukum pemeriksaan kontrak. | NEEDS VALIDATION | Perlu validasi |
| P0-06.10 | Validasi ulang dasar hukum generator dokumen. | NEEDS VALIDATION | Perlu validasi |
| P0-06.11 | Validasi ulang dasar hukum kalkulator tenggat. | NEEDS VALIDATION | Diubah dan diuji lokal |
| P0-06.12 | Jangan memberi label "terverifikasi" pada artikel yang berasal langsung dari payload client. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.13 | Validasi artikel terhadap korpus hukum server. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.14 | Gunakan identifier sumber hukum yang konsisten. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.15 | Gunakan tautan langsung ke dokumen hukum resmi, bukan hanya homepage JDIH. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.16 | Tambahkan metadata tanggal berlaku. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.17 | Tambahkan metadata tanggal verifikasi terakhir. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.18 | Tambahkan versioning untuk korpus hukum. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.19 | Tambahkan mekanisme pembaruan korpus. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.20 | Bedakan kutipan hukum, interpretasi, dan rekomendasi. | POTENTIAL ISSUE | Diubah dan diuji lokal |
| P0-06.21 | Jangan mengarang dasar hukum ketika sumber tidak ada. | CONFIRMED ISSUE | Sebagian |
| P0-06.22 | Tampilkan ketidakpastian apabila aturan tidak jelas. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-06.23 | Lakukan validasi oleh pihak yang kompeten di bidang hukum sebelum membuat klaim akurasi hukum. | NEEDS VALIDATION | Perlu validasi |

## 7. Agentic AI Fact Validation (P0)

Upah saja dapat memicu hitung dengan fakta yang belum ada. Periksa dasar upah, kontrak, alasan, masa kerja, rentang dan kontradiksi. Hasil dirakit mesin lokal.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/actions.ts](../HAKKU-WEB/src/modules/ai/actions.ts) · [HAKKU-WEB/src/modules/ai/agent-orchestrator.ts](../HAKKU-WEB/src/modules/ai/agent-orchestrator.ts) · [HAKKU-WEB/src/app/api/calculator/route.ts](../HAKKU-WEB/src/app/api/calculator/route.ts).

Pemeriksaan lokal mencakup ai-actions, hardening-regression dan demo. Format percakapan bebas, komponen tambahan dan data lintas giliran memerlukan klarifikasi.

Nama alat saja sebelumnya cukup untuk meneruskan beberapa parameter. [Orkestrator](../HAKKU-WEB/src/modules/ai/agent-orchestrator.ts) memeriksa skema alat, batas, kecocokan tanggal, kode perkara, komponen upah dan data yang dinyatakan. [Tes regresi](../HAKKU-WEB/tests/hardening-regression.test.ts) mencakup argumen buatan, tanggal ganda, upah nol, konflik kontrak dan kegagalan penyedia. Nilai nol bawaan untuk cuti, tunggakan dan sisa kontrak dicantumkan pada simulasi. Kemampuan mengenali koreksi dan asumsi dalam percakapan lintas giliran masih terbatas.

P0-07.08 memisahkan data yang dinyatakan dari estimasi dan asumsi. [Pengujian percakapan](../HAKKU-WEB/tests/consultation.test.ts) dan [aksi Flutter](../HAKKU-MOBILE/test/agent_action_test.dart) melengkapi pengujian koreksi, contoh hipotetis dan pembatalan. P0-07.02 memeriksa skema, maksud dan fakta yang tersedia sebelum penggunaan alat. Jika fakta yang dibutuhkan tidak tersedia, pengguna harus melengkapinya. Riwayat yang tidak dikirim tidak dapat diperiksa.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P0-07.01 | Jangan menjalankan kalkulator hanya karena terdapat nominal uang atau kata "hitung". | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.02 | Validasi seluruh required facts sebelum tool execution. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.03 | Pastikan jenis hubungan kerja diketahui. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.04 | Pastikan alasan PHK diketahui jika relevan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.05 | Pastikan masa kerja diketahui. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.06 | Pastikan komponen upah yang diperlukan diketahui. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.07 | Jangan membiarkan LLM mengarang parameter yang hilang. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.08 | Bedakan fakta pengguna dengan asumsi AI. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.09 | Implementasikan clarification flow untuk data tidak lengkap. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.10 | Tampilkan asumsi perhitungan secara eksplisit. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.11 | Validasi tool arguments menggunakan schema spesifik untuk setiap tool. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.12 | Tangani parameter di luar rentang yang valid. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.13 | Pastikan hasil komputasi deterministik tidak diubah secara sembarangan oleh LLM. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.14 | Tambahkan test untuk tool invocation yang tidak relevan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P0-07.15 | Tambahkan test untuk permintaan dengan fakta tidak lengkap atau saling bertentangan. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |

## 8. AI Hallucination Mitigation (P1)

Nomor pasal yang sama dapat berada di banyak UU. Bandingkan label dan tandai pasal tanpa kecocokan, dengan peringatan atas interpretasi.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/privacy.ts](../HAKKU-WEB/src/modules/ai/privacy.ts) · [HAKKU-WEB/src/app/api/consultation/chat/route.ts](../HAKKU-WEB/src/app/api/consultation/chat/route.ts).

Pemeriksaan lokal mencakup privacy-and-legal. Kecocokan teks belum membuktikan konteks. Benchmark jawaban oleh ahli masih diperlukan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-08.01 | Perkuat citation verification. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-08.02 | Deteksi kutipan hukum yang tidak ada dalam korpus. | CONFIRMED ISSUE | Sebagian |
| P1-08.03 | Deteksi penggunaan peraturan yang sudah tidak berlaku. | NEEDS VALIDATION | Perlu validasi |
| P1-08.04 | Jangan menganggap keberadaan nomor pasal sebagai bukti bahwa interpretasi AI benar. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-08.05 | Validasi kesesuaian sumber dengan konteks jawaban. | CONFIRMED ISSUE | Sebagian |
| P1-08.06 | Pastikan grounding sources benar-benar terisi apabila sumber hukum digunakan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-08.07 | Bedakan verified facts dan AI-generated analysis. | CONFIRMED ISSUE | Sebagian |
| P1-08.08 | Tampilkan keterbatasan AI secara kontekstual. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-08.09 | Tambahkan legal question benchmark dataset. | NEEDS VALIDATION | Perlu validasi |
| P1-08.10 | Uji jawaban terhadap pertanyaan ambigu. | NEEDS VALIDATION | Perlu validasi |
| P1-08.11 | Uji jawaban terhadap informasi yang bertentangan. | NEEDS VALIDATION | Perlu validasi |
| P1-08.12 | Uji jawaban terhadap kasus di luar cakupan korpus. | NEEDS VALIDATION | Perlu validasi |
| P1-08.13 | Pastikan AI dapat menyatakan bahwa informasi tidak cukup untuk memberikan kesimpulan. | CONFIRMED ISSUE | Sebagian |
| P1-08.14 | Hindari klaim bahwa HAKKU dapat menjamin hasil perkara. | CONFIRMED ISSUE | Sebagian |

## 9. Prompt Injection Protection (P1)

Teks dan riwayat berasal dari klien. Batasi konteks, bungkus data, periksa skema dan kepemilikan di luar model.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/agent-orchestrator.ts](../HAKKU-WEB/src/modules/ai/agent-orchestrator.ts) · [HAKKU-WEB/src/modules/ai/privacy.ts](../HAKKU-WEB/src/modules/ai/privacy.ts) · [HAKKU-WEB/src/lib/security.ts](../HAKKU-WEB/src/lib/security.ts).

Pemeriksaan lokal mencakup hardening-regression, security-hardening. Pertahanan terhadap perintah tersisip dan pemrosesan berkas perlu pengujian tambahan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-09.01 | Audit efektivitas prompt injection detector. | POTENTIAL ISSUE | Risiko terbuka |
| P1-09.02 | Jangan hanya mengandalkan regex sebagai perlindungan. | CONFIRMED ISSUE | Sebagian |
| P1-09.03 | Perlakukan seluruh user input sebagai untrusted data. | CONFIRMED ISSUE | Sebagian |
| P1-09.04 | Perlakukan tool results sebagai untrusted data. | CONFIRMED ISSUE | Sebagian |
| P1-09.05 | Perlakukan dokumen dan riwayat percakapan sebagai untrusted data. | CONFIRMED ISSUE | Sebagian |
| P1-09.06 | Evaluasi risiko client-supplied assistant history. | CONFIRMED ISSUE | Sebagian |
| P1-09.07 | Pisahkan instruksi sistem dan data pengguna. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-09.08 | Pastikan LLM tidak dapat mengubah authorization rules. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-09.09 | Pastikan tool execution tetap divalidasi server. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-09.10 | Tambahkan adversarial prompt tests. | CONFIRMED ISSUE | Sebagian |
| P1-09.11 | Tambahkan indirect prompt injection tests. | CONFIRMED ISSUE | Sebagian |
| P1-09.12 | Pastikan perlindungan konsisten pada seluruh provider dan fallback mode. | NEEDS VALIDATION | Perlu validasi |

## 10. Agent Orchestration Reliability (P1)

Jalur hibrida dan native bisa menyatakan keberhasilan sebelum hasil tersedia. Langkah mengikuti hasil alat dan kegagalan penyimpanan.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/agent-orchestrator.ts](../HAKKU-WEB/src/modules/ai/agent-orchestrator.ts) · [HAKKU-WEB/src/components/consultation/AgentWorkflowPanel.tsx](../HAKKU-WEB/src/components/consultation/AgentWorkflowPanel.tsx).

Pemeriksaan lokal mencakup agent-orchestrator, hardening-regression. Validasi keluaran sepuluh alat dan kegagalan parsial untuk tiap model masih terbuka.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-10.01 | Audit seluruh 10 formal agent tools. | NEEDS VALIDATION | Perlu validasi |
| P1-10.02 | Validasi setiap tool input dan output. | CONFIRMED ISSUE | Sebagian |
| P1-10.03 | Tangani malformed tool calls. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-10.04 | Tangani unknown tool names. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-10.05 | Tangani tool execution failure. | CONFIRMED ISSUE | Sebagian |
| P1-10.06 | Tangani partial execution failure. | CONFIRMED ISSUE | Sebagian |
| P1-10.07 | Cegah tool invocation yang tidak relevan. | CONFIRMED ISSUE | Sebagian |
| P1-10.08 | Pastikan status agent plan sesuai eksekusi sebenarnya. | CONFIRMED ISSUE | Sebagian |
| P1-10.09 | Jangan menampilkan completed jika tool gagal. | CONFIRMED ISSUE | Sebagian |
| P1-10.10 | Pastikan hasil tool tidak hilang saat synthesis gagal. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-10.11 | Pastikan approval rejection tidak mengubah database. | CONFIRMED ISSUE | Sebagian |
| P1-10.12 | Pastikan native tool calling dan hybrid orchestration memiliki perilaku yang konsisten. | CONFIRMED ISSUE | Sebagian |
| P1-10.13 | Dokumentasikan batas kemampuan setiap agent mode. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-10.14 | Bedakan tindakan yang benar-benar dieksekusi dengan tindakan yang hanya membuka halaman atau membuat draf. | CONFIRMED ISSUE | Sebagian |

## 11. AI Provider dan Fallback Reliability (P1)

Layanan eksternal bisa gagal beruntun. Batas waktu putaran, identitas model dan penanda mode lokal membantu pengguna mengenali hasil.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/openai-compatible.ts](../HAKKU-WEB/src/modules/ai/openai-compatible.ts) · [HAKKU-WEB/src/app/api/consultation/chat/route.ts](../HAKKU-WEB/src/app/api/consultation/chat/route.ts).

Pemeriksaan lokal mencakup Tes penyedia tiruan dan konsultasi mock. Perlu pengukuran penyedia di staging serta pemantauan biaya.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-11.01 | Uji kegagalan provider utama 9router. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-11.02 | Uji kegagalan Google Gemini. | CONFIRMED ISSUE | Sebagian |
| P1-11.03 | Uji kegagalan seluruh provider eksternal. | NEEDS VALIDATION | Perlu validasi |
| P1-11.04 | Uji fallback rule-based engine. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-11.05 | Pastikan fallback tidak menghasilkan klaim hukum yang tidak didukung. | CONFIRMED ISSUE | Sebagian |
| P1-11.06 | Pastikan fallback tidak berpura-pura menjalankan tool. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-11.07 | Pastikan UI menampilkan degraded mode secara jelas. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-11.08 | Implementasikan timeout budget untuk seluruh request. | CONFIRMED ISSUE | Sebagian |
| P1-11.09 | Evaluasi retry policy dan exponential backoff. | POTENTIAL ISSUE | Risiko terbuka |
| P1-11.10 | Evaluasi circuit breaker untuk provider yang gagal. | CONFIRMED ISSUE | Sebagian |
| P1-11.11 | Pastikan modelUsed menunjukkan provider dan model yang benar-benar menghasilkan respons. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-11.12 | Tambahkan monitoring keberhasilan setiap provider. | CONFIRMED ISSUE | Sebagian |
| P1-11.13 | Tambahkan fallback rate monitoring. | CONFIRMED ISSUE | Sebagian |

## 12. Rate Limiting dan AI Budget (P1)

Penghitung proses terpisah dan riwayat pendek mobile mengurangi akurasi. Tambahkan jendela kuota per akun dan hitungan percakapan atomik.

Berkas terkait meliputi [HAKKU-WEB/src/lib/ai-guard.ts](../HAKKU-WEB/src/lib/ai-guard.ts) · [HAKKU-WEB/src/modules/db/approvals.sql](../HAKKU-WEB/src/modules/db/approvals.sql) · [HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart](../HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart).

Pemeriksaan lokal mencakup approval-postgres dan ratelimit. Quota global tetap berlaku saat ID sesi berganti. Periksa proksi dan biaya tiap model.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-12.01 | Audit implementasi rate limiter. | CONFIRMED ISSUE | Sebagian |
| P1-12.02 | Pastikan rate limiter efektif pada deployment serverless. | CONFIRMED ISSUE | Sebagian |
| P1-12.03 | Pastikan quota konsisten antar-instance. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-12.04 | Gunakan shared persistent storage jika diperlukan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-12.05 | Validasi rate limit berdasarkan identitas pengguna. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-12.06 | Evaluasi rate limiting berdasarkan IP. | POTENTIAL ISSUE | Risiko terbuka |
| P1-12.07 | Pastikan batas sesi tidak hanya bergantung pada jumlah pesan yang dikirim client. | CONFIRMED ISSUE | Sebagian |
| P1-12.08 | Terapkan server-side session tracking jika diperlukan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-12.09 | Audit mekanisme global AI quota. | CONFIRMED ISSUE | Sebagian |
| P1-12.10 | Pastikan seluruh fallback menghormati token budget. | CONFIRMED ISSUE | Sebagian |
| P1-12.11 | Tangani quota exceeded dengan pesan yang jelas. | CONFIRMED ISSUE | Sebagian |
| P1-12.12 | Tambahkan rate limiter integration tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 13. Response Cache (P1)

Kunci cache masukan sebelumnya dapat dipakai ulang lintas akun. Jalur respons sensitif sekarang memakai perhitungan baru.

Berkas terkait meliputi [HAKKU-WEB/src/lib/ai-guard.ts](../HAKKU-WEB/src/lib/ai-guard.ts) · [HAKKU-WEB/src/app/api/consultation/chat/route.ts](../HAKKU-WEB/src/app/api/consultation/chat/route.ts) · [HAKKU-WEB/src/app/api/contract/analyze/route.ts](../HAKKU-WEB/src/app/api/contract/analyze/route.ts).

Pemeriksaan lokal mencakup Pencarian pemanggil, ratelimit dan keputusan unik. Penggunaan penyedia dapat meningkat. Objek konfigurasi penyedia tetap di-cache.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-13.01 | Audit cache key generation. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-13.02 | Pastikan cache terisolasi antar-user. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-13.03 | Pastikan data sensitif tidak disimpan tanpa kebutuhan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-13.04 | Evaluasi cache invalidation setelah perubahan kasus. | NOT APPLICABLE | Cache respons dinonaktifkan |
| P1-13.05 | Pastikan cached response tidak menampilkan data lama setelah perubahan database. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-13.06 | Pastikan cached response tidak menghasilkan approval atau tindakan duplikat. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-13.07 | Evaluasi konsistensi cache antar-instance. | NOT APPLICABLE | Cache respons dinonaktifkan |
| P1-13.08 | Tambahkan cache hit dan cache miss monitoring. | NOT APPLICABLE | Cache respons dinonaktifkan |
| P1-13.09 | Tambahkan cache isolation tests. | NOT APPLICABLE | Cache respons dinonaktifkan |

## 14. HTTP dan Application Security (P1)

Ada pemrosesan badan berdasarkan header, validasi token kurang lengkap dan temuan dependensi. Terapkan batas aliran, cek token, perbarui dependensi dan jalankan audit di CI.

Berkas terkait meliputi [HAKKU-WEB/src/lib/security.ts](../HAKKU-WEB/src/lib/security.ts) · [HAKKU-WEB/src/lib/auth/server.ts](../HAKKU-WEB/src/lib/auth/server.ts) · [HAKKU-WEB/package-lock.json](../HAKKU-WEB/package-lock.json) · [HAKKU-WEB/next.config.ts](../HAKKU-WEB/next.config.ts).

Pemeriksaan lokal mencakup hardening-regression, google-oauth-session, npm audit. CSP masih memuat unsafe-inline. Audit eksternal dan pemindaian rahasia terkelola belum dilakukan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-14.01 | Evaluasi penggantian unsafe-inline pada script-src dengan nonce-based atau hash-based CSP. | POTENTIAL ISSUE | Risiko terbuka |
| P1-14.02 | Pastikan perubahan CSP kompatibel dengan Next.js. | POTENTIAL ISSUE | Risiko terbuka |
| P1-14.03 | Audit Content Security Policy secara menyeluruh. | POTENTIAL ISSUE | Risiko terbuka |
| P1-14.04 | Audit Cross-Origin Resource Sharing configuration. | CONFIRMED ISSUE | Sebagian |
| P1-14.05 | Pastikan API sensitif tidak menggunakan wildcard CORS. | CONFIRMED ISSUE | Sebagian |
| P1-14.06 | Audit CSRF protection. | CONFIRMED ISSUE | Sebagian |
| P1-14.07 | Audit same-origin validation. | CONFIRMED ISSUE | Sebagian |
| P1-14.08 | Audit XSS protection. | POTENTIAL ISSUE | Risiko terbuka |
| P1-14.09 | Audit SQL injection protection. | CONFIRMED ISSUE | Sebagian |
| P1-14.10 | Audit request body size enforcement. | CONFIRMED ISSUE | Sebagian |
| P1-14.11 | Audit input validation pada seluruh endpoint. | CONFIRMED ISSUE | Sebagian |
| P1-14.12 | Audit output encoding. | POTENTIAL ISSUE | Risiko terbuka |
| P1-14.13 | Audit cookie Secure, HttpOnly, dan SameSite. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-14.14 | Audit session expiration dan session invalidation. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-14.15 | Audit OAuth state, nonce, dan PKCE. | CONFIRMED ISSUE | Sebagian |
| P1-14.16 | Audit validasi Google ID token pada Mobile. | CONFIRMED ISSUE | Sebagian |
| P1-14.17 | Audit dependency vulnerabilities. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-14.18 | Audit kemungkinan secrets masuk ke repository. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-14.19 | Pastikan environment variables tidak terekspos ke client. | NEEDS VALIDATION | Perlu validasi |
| P1-14.20 | Pastikan production error tidak membocorkan stack trace. | CONFIRMED ISSUE | Sebagian |
| P1-14.21 | Lakukan security regression testing. | NEEDS VALIDATION | Perlu validasi |

## 15. Sensitive Data in URLs (P1)

URL lama menyimpan kronologi dan identitas di parameter. Isian sementara memakai sessionStorage. Ekspor JSON dibatasi skema.

Berkas terkait meliputi [HAKKU-WEB/src/components/evidence/EvidenceAuditWorkspace.tsx](../HAKKU-WEB/src/components/evidence/EvidenceAuditWorkspace.tsx) · [HAKKU-WEB/src/modules/evidence/schema.ts](../HAKKU-WEB/src/modules/evidence/schema.ts) · [HAKKU-WEB/src/components/document/LegalDocumentGenerator.tsx](../HAKKU-WEB/src/components/document/LegalDocumentGenerator.tsx).

Pemeriksaan lokal mencakup Uji unggah dan unduh JSON Chromium, hardening-regression. File ekspor tetap sensitif. Riwayat dan log tautan lama memerlukan penanganan operator.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-15.01 | Audit penggunaan query parameters pada tool actions. | CONFIRMED ISSUE | Sebagian |
| P1-15.02 | Audit prefill generator dokumen. | CONFIRMED ISSUE | Sebagian |
| P1-15.03 | Hindari menempatkan kronologi hukum sensitif pada URL. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-15.04 | Hindari menempatkan nama pihak dan informasi pribadi pada URL apabila tidak diperlukan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-15.05 | Evaluasi risiko browser history, analytics, dan logs. | CONFIRMED ISSUE | Sebagian |
| P1-15.06 | Gunakan mekanisme prefill yang lebih aman jika ditemukan data sensitif dalam URL. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-15.07 | Pastikan URL yang dibagikan tidak membocorkan data kasus. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 16. Database Quality (P1)

Skema lama bisa tersembunyi dan transaksi baru bisa keluar dari koneksi keputusan. Kualifikasi skema, periksa tabel lama saat migrasi, dan dukung transaksi bersama.

Berkas terkait meliputi [HAKKU-WEB/src/modules/db/client.ts](../HAKKU-WEB/src/modules/db/client.ts) · [HAKKU-WEB/src/modules/db/migrate.ts](../HAKKU-WEB/src/modules/db/migrate.ts) · [HAKKU-WEB/src/modules/db/repository.ts](../HAKKU-WEB/src/modules/db/repository.ts).

Pemeriksaan lokal mencakup Integrasi PostgreSQL terpisah dengan dua struktur. Uji cadangan, pemulihan dan performa pada volume produksi masih diperlukan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-16.01 | Audit database schema. | POTENTIAL ISSUE | Risiko terbuka |
| P1-16.02 | Audit foreign key constraints. | NEEDS VALIDATION | Perlu validasi |
| P1-16.03 | Audit unique constraints. | NEEDS VALIDATION | Perlu validasi |
| P1-16.04 | Audit nullable fields. | NEEDS VALIDATION | Perlu validasi |
| P1-16.05 | Audit indexes pada query yang sering digunakan. | NEEDS VALIDATION | Perlu validasi |
| P1-16.06 | Audit transaction boundaries. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-16.07 | Audit database migration consistency. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-16.08 | Audit connection pooling untuk serverless. | CONFIRMED ISSUE | Sebagian |
| P1-16.09 | Audit query performance. | NEEDS VALIDATION | Perlu validasi |
| P1-16.10 | Audit pagination. | NEEDS VALIDATION | Perlu validasi |
| P1-16.11 | Audit potensi N+1 queries. | NEEDS VALIDATION | Perlu validasi |
| P1-16.12 | Audit data deletion dan retention policy. | NEEDS VALIDATION | Perlu validasi |
| P1-16.13 | Audit backup dan recovery strategy. | POTENTIAL ISSUE | Risiko terbuka |
| P1-16.14 | Pastikan fallback in-memory repository tidak aktif secara tidak sengaja pada production. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-16.15 | Pastikan data production tidak hilang ketika deployment mengalami restart. | NEEDS VALIDATION | Perlu validasi |
| P1-16.16 | Tambahkan database integration tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-16.17 | Dokumentasikan Entity Relationship Diagram. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 17. Cross-Platform Consistency (P1)

Kontrak keputusan dan hitungan hari berbeda antarplatform. Kedua klien memakai API keputusan yang sama dan fixture tanggal bersama. Arsip Flutter kini dipisahkan per akun dan dikunci jika kunci lama hilang. Penghapusan lokal berlaku untuk seluruh profil di perangkat.

Berkas terkait meliputi [docs/deadline-fixtures.json](../docs/deadline-fixtures.json) · [HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart](../HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart) · [HAKKU-WEB/src/modules/legal/deadline.ts](../HAKKU-WEB/src/modules/legal/deadline.ts) · [HAKKU-MOBILE/lib/core/storage/local_storage.dart](../HAKKU-MOBILE/lib/core/storage/local_storage.dart) · [HAKKU-MOBILE/lib/core/services/case_sync_service.dart](../HAKKU-MOBILE/lib/core/services/case_sync_service.dart) · [HAKKU-MOBILE/test/local_storage_isolation_test.dart](../HAKKU-MOBILE/test/local_storage_isolation_test.dart).

Pengujian deadline_test.dart, hardening-regression dan local_storage_isolation_test.dart mencakup contoh tanggal, pergantian akun, pembukaan ulang, penghapusan data dan kehilangan kunci. Tes memakai penyimpanan aman tiruan. Sinkronisasi konflik nyata, kunci lokal dan biometrik memerlukan perangkat.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-17.01 | Audit kesetaraan fitur Web dan Mobile. | CONFIRMED ISSUE | Sebagian |
| P1-17.02 | Audit konsistensi business logic TypeScript dan Dart. | CONFIRMED ISSUE | Sebagian |
| P1-17.03 | Gunakan shared test fixtures. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-17.04 | Pastikan kalkulator menghasilkan nilai yang sama. | CONFIRMED ISSUE | Sebagian |
| P1-17.05 | Pastikan tenggat menghasilkan tanggal yang sama. | CONFIRMED ISSUE | Sebagian |
| P1-17.06 | Pastikan klasifikasi hukum konsisten. | CONFIRMED ISSUE | Sebagian |
| P1-17.07 | Pastikan status kasus konsisten. | CONFIRMED ISSUE | Sebagian |
| P1-17.08 | Pastikan approval workflow konsisten. | CONFIRMED ISSUE | Sebagian |
| P1-17.09 | Uji sinkronisasi Web ke Mobile. | NEEDS VALIDATION | Perlu validasi |
| P1-17.10 | Uji sinkronisasi Mobile ke Web. | NEEDS VALIDATION | Perlu validasi |
| P1-17.11 | Tangani konflik perubahan data. | POTENTIAL ISSUE | Risiko terbuka |
| P1-17.12 | Tangani network interruption. | CONFIRMED ISSUE | Sebagian |
| P1-17.13 | Tangani expired authentication. | CONFIRMED ISSUE | Sebagian |
| P1-17.14 | Tangani stale local cache. | POTENTIAL ISSUE | Risiko terbuka |
| P1-17.15 | Audit local encryption pada Mobile. | CONFIRMED ISSUE | Sebagian |
| P1-17.16 | Audit pengelolaan encryption keys. | CONFIRMED ISSUE | Sebagian |
| P1-17.17 | Audit biometric authentication. | NEEDS VALIDATION | Perlu validasi |
| P1-17.18 | Pastikan fitur penghapusan data lokal bekerja. | CONFIRMED ISSUE | Sebagian |
| P1-17.19 | Bedakan penghapusan data lokal dan data server. | CONFIRMED ISSUE | Sebagian |

## 18. Performance Optimization (P1)

Halaman utama memuat sumber daya sebelum dibutuhkan. Perubahan pemuatan dan konteks diukur pada server Next lokal.

Berkas terkait meliputi [HAKKU-WEB/src/app/page.tsx](../HAKKU-WEB/src/app/page.tsx) · [HAKKU-WEB/src/modules/ai/agent-orchestrator.ts](../HAKKU-WEB/src/modules/ai/agent-orchestrator.ts).

Pemeriksaan lokal mencakup Lighthouse, ukuran build dan waktu API di laporan. Variasi TBT besar. Profil lapangan, INP dan penyedia eksternal masih terbuka.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-18.01 | Ukur performa production sebelum optimasi. | NEEDS VALIDATION | Perlu validasi |
| P1-18.02 | Jalankan Lighthouse audit. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.03 | Ukur Largest Contentful Paint. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.04 | Ukur Interaction to Next Paint. | NEEDS VALIDATION | Perlu validasi |
| P1-18.05 | Ukur Cumulative Layout Shift. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.06 | Ukur Time to First Byte. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.07 | Ukur API response time p50, p95, dan p99. | CONFIRMED ISSUE | Sebagian |
| P1-18.08 | Ukur AI response latency. | CONFIRMED ISSUE | Sebagian |
| P1-18.09 | Ukur tool execution latency. | NEEDS VALIDATION | Perlu validasi |
| P1-18.10 | Evaluasi timeout AI round 1 sebesar 18 detik. | CONFIRMED ISSUE | Sebagian |
| P1-18.11 | Evaluasi timeout AI round 2 sebesar 15 detik. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.12 | Kurangi risiko waktu tunggu akibat sequential calls. | CONFIRMED ISSUE | Sebagian |
| P1-18.13 | Evaluasi parallel execution untuk independent tools. | POTENTIAL ISSUE | Risiko terbuka |
| P1-18.14 | Optimalkan ukuran context AI. | CONFIRMED ISSUE | Sebagian |
| P1-18.15 | Optimalkan token consumption. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-18.16 | Audit JavaScript bundle size. | CONFIRMED ISSUE | Sebagian |
| P1-18.17 | Audit unnecessary client-side components. | CONFIRMED ISSUE | Sebagian |
| P1-18.18 | Optimalkan image loading. | CONFIRMED ISSUE | Sebagian |
| P1-18.19 | Optimalkan font loading. | POTENTIAL ISSUE | Risiko terbuka |
| P1-18.20 | Evaluasi lazy loading untuk modul berat. | POTENTIAL ISSUE | Risiko terbuka |
| P1-18.21 | Audit unnecessary React re-renders. | POTENTIAL ISSUE | Risiko terbuka |
| P1-18.22 | Audit database bottlenecks. | CONFIRMED ISSUE | Sebagian |
| P1-18.23 | Audit serverless cold starts. | NEEDS VALIDATION | Perlu validasi |
| P1-18.24 | Uji performa pada koneksi internet lambat. | NEEDS VALIDATION | Perlu validasi |
| P1-18.25 | Uji performa pada perangkat berspesifikasi rendah. | NEEDS VALIDATION | Perlu validasi |
| P1-18.26 | Dokumentasikan benchmark sebelum dan sesudah optimasi. | CONFIRMED ISSUE | Sebagian |

## 19. Automated Testing (P1)

Tes DB bergantung pada konfigurasi terpisah. Tambahkan pengujian persetujuan dan batas tanggal, jalankan dua DB serta tes browser lokal.

Berkas terkait meliputi [HAKKU-WEB/tests/approval-postgres.test.ts](../HAKKU-WEB/tests/approval-postgres.test.ts) · [HAKKU-WEB/tests/hardening-regression.test.ts](../HAKKU-WEB/tests/hardening-regression.test.ts) · [HAKKU-MOBILE/test/deadline_test.dart](../HAKKU-MOBILE/test/deadline_test.dart).

Pemeriksaan lokal mencakup Rincian hasil di laporan teknis. Uji Google nyata, operasi jaringan buruk dan sinkronisasi perangkat masih terbuka.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-19.01 | Jalankan seluruh Web unit tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.02 | Jalankan seluruh Mobile unit dan widget tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.03 | Verifikasi jumlah test aktual. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.04 | Ukur test coverage. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.05 | Tambahkan coverage untuk critical business logic. | CONFIRMED ISSUE | Sebagian |
| P1-19.06 | Tambahkan approval gate tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.07 | Tambahkan idempotency tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.08 | Tambahkan authorization tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.09 | Tambahkan privacy tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.10 | Tambahkan legal calculation tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.11 | Tambahkan deadline boundary tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.12 | Tambahkan agent orchestration tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.13 | Tambahkan provider fallback tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.14 | Tambahkan API integration tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.15 | Tambahkan database integration tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.16 | Tambahkan cross-platform consistency tests. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.17 | Tambahkan end-to-end tests. | CONFIRMED ISSUE | Sebagian |
| P1-19.18 | Uji login hingga penyimpanan kasus. | CONFIRMED ISSUE | Sebagian |
| P1-19.19 | Uji approval dan rejection. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.20 | Uji pembuatan dokumen. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.21 | Uji sinkronisasi Web dan Mobile. | NEEDS VALIDATION | Perlu validasi |
| P1-19.22 | Uji kondisi network failure. | NEEDS VALIDATION | Perlu validasi |
| P1-19.23 | Uji kondisi provider AI unavailable. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-19.24 | Pastikan regression tests berjalan di CI. | CONFIRMED ISSUE | Sebagian |

## 20. CI/CD dan Deployment (P1)

Pengujian persetujuan membutuhkan database terisolasi. Tambahkan database sementara kedua dan pemeriksaan advisori di alur web.

Berkas terkait meliputi [.github/workflows/ci.yml](../.github/workflows/ci.yml) · [HAKKU-WEB/src/modules/db/migrate.ts](../HAKKU-WEB/src/modules/db/migrate.ts).

Pemeriksaan lokal mencakup Pemeriksaan YAML dan ekuivalen lokal. Status GitHub Actions, rollback hosting dan lingkungan target memerlukan akses operator.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-20.01 | Audit GitHub Actions workflows. | CONFIRMED ISSUE | Sebagian |
| P1-20.02 | Pastikan typecheck berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.03 | Pastikan lint berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.04 | Pastikan unit tests berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.05 | Pastikan production build berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.06 | Pastikan Flutter analyze berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.07 | Pastikan Flutter tests berjalan otomatis. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-20.08 | Evaluasi dependency security scanning. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-20.09 | Evaluasi secret scanning. | NEEDS VALIDATION | Perlu validasi |
| P1-20.10 | Pisahkan development, staging, dan production. | NEEDS VALIDATION | Perlu validasi |
| P1-20.11 | Pastikan staging menggunakan data sintetis. | NEEDS VALIDATION | Perlu validasi |
| P1-20.12 | Pastikan deployment dapat di-rollback. | NEEDS VALIDATION | Perlu validasi |
| P1-20.13 | Pastikan database migration aman saat deployment. | CONFIRMED ISSUE | Sebagian |
| P1-20.14 | Dokumentasikan deployment procedure. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-20.15 | Dokumentasikan recovery procedure. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 21. Monitoring dan Observability (P1)

Kegagalan penyedia sulit dikorelasikan. Tambahkan ID permintaan dan durasi alat di log konsultasi tanpa narasi.

Berkas terkait meliputi [HAKKU-WEB/src/app/api/consultation/chat/route.ts](../HAKKU-WEB/src/app/api/consultation/chat/route.ts) · [HAKKU-WEB/src/lib/security.ts](../HAKKU-WEB/src/lib/security.ts).

Pemeriksaan lokal mencakup Log sesi demo sintetis. Pelacakan biaya, alarm dan pemantauan aktif memerlukan infrastruktur.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-21.01 | Implementasikan structured logging. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-21.02 | Implementasikan request correlation ID. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-21.03 | Implementasikan error tracking. | CONFIRMED ISSUE | Sebagian |
| P1-21.04 | Implementasikan API latency monitoring. | CONFIRMED ISSUE | Sebagian |
| P1-21.05 | Implementasikan AI provider latency monitoring. | CONFIRMED ISSUE | Sebagian |
| P1-21.06 | Implementasikan tool execution monitoring. | CONFIRMED ISSUE | Sebagian |
| P1-21.07 | Implementasikan token usage monitoring. | NEEDS VALIDATION | Perlu validasi |
| P1-21.08 | Implementasikan AI cost monitoring. | NEEDS VALIDATION | Perlu validasi |
| P1-21.09 | Implementasikan database health monitoring. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-21.10 | Implementasikan uptime monitoring. | NEEDS VALIDATION | Perlu validasi |
| P1-21.11 | Implementasikan alert untuk critical failures. | NEEDS VALIDATION | Perlu validasi |
| P1-21.12 | Pastikan monitoring tidak merekam data hukum sensitif. | CONFIRMED ISSUE | Sebagian |
| P1-21.13 | Dokumentasikan incident response procedure. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 22. Code Quality dan Maintainability (P1)

Validasi, penyimpanan dan UI bercampur pada jalur tertentu. Pisahkan skema, modul persetujuan dan ruang konsultasi. Hapus cache respons lama.

Berkas terkait meliputi [HAKKU-WEB/src/modules/db/approvals.ts](../HAKKU-WEB/src/modules/db/approvals.ts) · [HAKKU-WEB/src/modules/evidence/schema.ts](../HAKKU-WEB/src/modules/evidence/schema.ts) · [HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx](../HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx).

Pemeriksaan lokal mencakup Typecheck, lint, build, ADR-0005. Orkestrator dan komponen bukti masih besar. Audit mendalam lintas modul terbuka.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P1-22.01 | Audit penggunaan TypeScript strict mode. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.02 | Audit penggunaan any dan unsafe type assertions. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.03 | Audit duplicated business logic. | CONFIRMED ISSUE | Sebagian |
| P1-22.04 | Audit dead code. | CONFIRMED ISSUE | Sebagian |
| P1-22.05 | Audit unused dependencies. | NEEDS VALIDATION | Perlu validasi |
| P1-22.06 | Audit naming conventions. | NEEDS VALIDATION | Perlu validasi |
| P1-22.07 | Audit module boundaries. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.08 | Audit separation of concerns. | NEEDS VALIDATION | Perlu validasi |
| P1-22.09 | Audit oversized functions. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.10 | Audit oversized components. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.11 | Pisahkan validation, authorization, dan business logic apabila masih tercampur secara berlebihan. | CONFIRMED ISSUE | Sebagian |
| P1-22.12 | Evaluasi pemecahan agent orchestrator menjadi modul yang lebih mudah diuji dan dipelihara. | CONFIRMED ISSUE | Sebagian |
| P1-22.13 | Standarisasi API response format. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.14 | Standarisasi error handling. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.15 | Standarisasi logging. | CONFIRMED ISSUE | Sebagian |
| P1-22.16 | Hindari hardcoded values yang seharusnya configurable. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.17 | Tambahkan komentar untuk keputusan teknis kompleks. | POTENTIAL ISSUE | Risiko terbuka |
| P1-22.18 | Jangan menambahkan komentar yang hanya mengulang kode. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P1-22.19 | Perbarui Architecture Decision Records. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P1-22.20 | Pastikan dokumentasi sesuai implementasi aktual. | CONFIRMED ISSUE | Sebagian |

## 23. Product Positioning (P2)

Sejumlah teks memberi kesan pasti. Ubah klaim produk dan jelaskan batas penilaian.

Berkas terkait meliputi [README.md](../README.md) · [HAKKU-WEB/src/app/tentang/page.tsx](../HAKKU-WEB/src/app/tentang/page.tsx) · [HAKKU-WEB/src/components/layout/Footer.tsx](../HAKKU-WEB/src/components/layout/Footer.tsx).

Pemeriksaan lokal mencakup Telaah teks dan pemuatan halaman. Tinjau materi pemasaran dan rilis eksternal.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-23.01 | Pastikan HAKKU tidak diposisikan sebagai pengganti advokat atau pengacara. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-23.02 | Gunakan positioning sebagai Digital Legal Companion. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-23.03 | Jelaskan batas kemampuan AI. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-23.04 | Jelaskan kapan pengguna membutuhkan bantuan profesional. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-23.05 | Hindari klaim jaminan kemenangan perkara. | CONFIRMED ISSUE | Sebagian |
| P2-23.06 | Hindari klaim akurasi hukum absolut. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-23.07 | Hindari klaim kepatuhan UU PDP tanpa validasi. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-23.08 | Pastikan disclaimer mudah dipahami pengguna. | CONFIRMED ISSUE | Sebagian |
| P2-23.09 | Pastikan seluruh klaim produk memiliki bukti implementasi. | NEEDS VALIDATION | Perlu validasi |

## 24. Case Assessment dan Evidence Scoring (P2)

Skor lama menggabungkan isian dengan kesiapan hukum. Tampilkan faktor dan periksa kode bukti tersedia saat memberi poin.

Berkas terkait meliputi [HAKKU-WEB/src/modules/ai/consultation.ts](../HAKKU-WEB/src/modules/ai/consultation.ts) · [HAKKU-WEB/src/modules/evidence/evaluator.ts](../HAKKU-WEB/src/modules/evidence/evaluator.ts) · [HAKKU-MOBILE/lib/domain/evidence/evidence_evaluator.dart](../HAKKU-MOBILE/lib/domain/evidence/evidence_evaluator.dart).

Pemeriksaan lokal mencakup consultation, evidence dan tes Flutter. Skor bukti kedua platform memakai taksonomi berbeda.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-24.01 | Audit metode perhitungan strength score. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.02 | Dokumentasikan formula penilaian. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.03 | Dokumentasikan faktor yang memengaruhi skor. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.04 | Jangan menyamakan kelengkapan bukti dengan peluang memenangkan perkara. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.05 | Pertimbangkan mengganti istilah strength score menjadi Skor Kelengkapan Berkas jika sesuai fungsi sebenarnya. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.06 | Jelaskan alasan skor kepada pengguna. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-24.07 | Tampilkan bukti atau fakta yang masih diperlukan. | CONFIRMED ISSUE | Sebagian |
| P2-24.08 | Hindari false confidence dari skor numerik. | CONFIRMED ISSUE | Sebagian |

## 25. UI/UX (P2)

Sejumlah kontrol bergerak dan layar memerlukan verifikasi. Sesuaikan alur konsultasi dan uji lebar pada sepuluh rute.

Berkas terkait meliputi [HAKKU-WEB/src/app/page.tsx](../HAKKU-WEB/src/app/page.tsx) · [HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx](../HAKKU-WEB/src/app/konsultasi/ConsultationWorkspace.tsx) · [HAKKU-MOBILE/lib/features/home/home_screen.dart](../HAKKU-MOBILE/lib/features/home/home_screen.dart).

Pemeriksaan lokal mencakup Chromium dan Lighthouse pada halaman utama. Audit keyboard, pembaca layar, tampilan kosong dan jaringan buruk masih perlu diperluas.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-25.01 | Lakukan audit visual seluruh halaman. | CONFIRMED ISSUE | Sebagian |
| P2-25.02 | Lakukan audit responsivitas seluruh halaman. | CONFIRMED ISSUE | Sebagian |
| P2-25.03 | Lakukan audit navigasi Web dan Mobile. | POTENTIAL ISSUE | Risiko terbuka |
| P2-25.04 | Evaluasi kompleksitas navigasi perangkat hukum. | POTENTIAL ISSUE | Risiko terbuka |
| P2-25.05 | Jadikan konsultasi sebagai entry point yang jelas. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-25.06 | Pastikan pengguna dapat menemukan perangkat hukum secara langsung jika diperlukan. | CONFIRMED ISSUE | Sebagian |
| P2-25.07 | Audit konsistensi design system. | POTENTIAL ISSUE | Risiko terbuka |
| P2-25.08 | Audit typography. | NEEDS VALIDATION | Perlu validasi |
| P2-25.09 | Audit spacing. | NEEDS VALIDATION | Perlu validasi |
| P2-25.10 | Audit color contrast. | CONFIRMED ISSUE | Sebagian |
| P2-25.11 | Audit iconography. | NEEDS VALIDATION | Perlu validasi |
| P2-25.12 | Audit button hierarchy. | NEEDS VALIDATION | Perlu validasi |
| P2-25.13 | Audit form validation feedback. | CONFIRMED ISSUE | Sebagian |
| P2-25.14 | Audit loading states. | CONFIRMED ISSUE | Sebagian |
| P2-25.15 | Audit skeleton states. | NEEDS VALIDATION | Perlu validasi |
| P2-25.16 | Audit empty states. | NEEDS VALIDATION | Perlu validasi |
| P2-25.17 | Audit error states. | CONFIRMED ISSUE | Sebagian |
| P2-25.18 | Audit success states. | CONFIRMED ISSUE | Sebagian |
| P2-25.19 | Audit offline states. | NEEDS VALIDATION | Perlu validasi |
| P2-25.20 | Audit disabled states. | CONFIRMED ISSUE | Sebagian |
| P2-25.21 | Audit responsive layout. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-25.22 | Audit keyboard navigation. | NEEDS VALIDATION | Perlu validasi |
| P2-25.23 | Audit focus indicators. | NEEDS VALIDATION | Perlu validasi |
| P2-25.24 | Audit screen reader compatibility. | NEEDS VALIDATION | Perlu validasi |
| P2-25.25 | Audit touch target sizes. | NEEDS VALIDATION | Perlu validasi |
| P2-25.26 | Audit reduced-motion support. | CONFIRMED ISSUE | Sebagian |
| P2-25.27 | Pastikan animasi tidak mengganggu performa. | CONFIRMED ISSUE | Sebagian |
| P2-25.28 | Pastikan bahasa hukum mudah dipahami masyarakat. | CONFIRMED ISSUE | Sebagian |
| P2-25.29 | Hindari information overload. | POTENTIAL ISSUE | Risiko terbuka |

## 26. Agentic AI User Experience (P2)

Status persetujuan di klien sebelumnya dapat mendahului keputusan server. Tombol menunggu jawaban dan menampilkan dampak serta hasil.

Berkas terkait meliputi [HAKKU-WEB/src/components/consultation/AgentWorkflowPanel.tsx](../HAKKU-WEB/src/components/consultation/AgentWorkflowPanel.tsx) · [HAKKU-MOBILE/lib/features/consultation/widgets/agent_workflow_widget.dart](../HAKKU-MOBILE/lib/features/consultation/widgets/agent_workflow_widget.dart).

Pemeriksaan lokal mencakup Skenario browser, tes agen dan analisis Dart. Uji persetujuan riil Flutter dan pemulihan sinyal terputus masih terbuka.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-26.01 | Tampilkan status proses AI dengan jelas. | CONFIRMED ISSUE | Sebagian |
| P2-26.02 | Tampilkan progres tool execution. | CONFIRMED ISSUE | Sebagian |
| P2-26.03 | Tampilkan tool yang benar-benar digunakan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.04 | Tampilkan hasil komputasi secara terstruktur. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.05 | Tampilkan sumber hukum yang dapat dibuka. | CONFIRMED ISSUE | Sebagian |
| P2-26.06 | Tampilkan alasan AI membutuhkan klarifikasi. | CONFIRMED ISSUE | Sebagian |
| P2-26.07 | Tampilkan detail tindakan sebelum approval. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.08 | Tampilkan dampak tindakan sebelum approval. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.09 | Sediakan opsi menolak tindakan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.10 | Pastikan approval button tidak dapat diklik berulang. | CONFIRMED ISSUE | Sebagian |
| P2-26.11 | Tampilkan status eksekusi setelah approval. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.12 | Tampilkan error jika eksekusi gagal. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.13 | Sediakan retry yang aman. | CONFIRMED ISSUE | Sebagian |
| P2-26.14 | Tampilkan indikator fallback mode. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-26.15 | Bedakan fakta, asumsi, dan rekomendasi AI. | CONFIRMED ISSUE | Sebagian |
| P2-26.16 | Jangan menampilkan proses atau hasil tool palsu. | CONFIRMED ISSUE | Sebagian |
| P2-26.17 | Pastikan pengguna tetap memiliki kontrol terhadap tindakan yang dilakukan agen. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 27. Legal Document Generator (P2)

Isian rahasia dan fakta contoh memerlukan pemeriksaan sebelum ekspor. Perbarui instruksi draf dan pemeriksaan cetak.

Berkas terkait meliputi [HAKKU-WEB/src/components/document/LegalDocumentGenerator.tsx](../HAKKU-WEB/src/components/document/LegalDocumentGenerator.tsx) · [HAKKU-WEB/src/app/api/documents/generate/route.ts](../HAKKU-WEB/src/app/api/documents/generate/route.ts).

Pemeriksaan lokal mencakup document dan unduh PDF A4. Periksa surat panjang, pemisahan halaman, templat, persyaratan instansi dan pencetakan riil.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-27.01 | Audit seluruh template surat. | NEEDS VALIDATION | Perlu validasi |
| P2-27.02 | Validasi format dan isi dokumen. | NEEDS VALIDATION | Perlu validasi |
| P2-27.03 | Validasi required fields. | CONFIRMED ISSUE | Sebagian |
| P2-27.04 | Hindari pengisian fakta yang tidak diberikan pengguna. | POTENTIAL ISSUE | Risiko terbuka |
| P2-27.05 | Tampilkan preview sebelum export. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-27.06 | Pastikan pengguna dapat mengedit dokumen. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-27.07 | Pastikan hasil PDF sesuai format A4. | CONFIRMED ISSUE | Sebagian |
| P2-27.08 | Audit page breaks. | NEEDS VALIDATION | Perlu validasi |
| P2-27.09 | Audit margin dan typography. | NEEDS VALIDATION | Perlu validasi |
| P2-27.10 | Audit dokumen dengan teks panjang. | NEEDS VALIDATION | Perlu validasi |
| P2-27.11 | Audit konsistensi hasil Web dan Mobile. | NEEDS VALIDATION | Perlu validasi |
| P2-27.12 | Pastikan dokumen ditandai sebagai draf apabila relevan. | CONFIRMED ISSUE | Sebagian |
| P2-27.13 | Jelaskan bahwa dokumen perlu diperiksa sebelum digunakan. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 28. Emergency Protocol dan Referral Directory (P2)

Kontak web dan mobile berbeda serta tanggal pemeriksaan menyiratkan kepastian. Perbarui sumber, tampilkan tanggal terkonfirmasi, hapus nomor yang meragukan.

Berkas terkait meliputi [HAKKU-WEB/src/modules/referral/directory.ts](../HAKKU-WEB/src/modules/referral/directory.ts) · [HAKKU-WEB/src/app/darurat/page.tsx](../HAKKU-WEB/src/app/darurat/page.tsx) · [HAKKU-MOBILE/lib/domain/referral/referral_directory.dart](../HAKKU-MOBILE/lib/domain/referral/referral_directory.dart).

Pemeriksaan lokal mencakup domain, referral_directory_test.dart dan tautan lembaga. YLBHI, pos bantuan, pengaduan siber, BPSK dan pertanahan memerlukan pemeriksaan lanjutan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-28.01 | Validasi nomor layanan darurat. | CONFIRMED ISSUE | Sebagian |
| P2-28.02 | Validasi kontak instansi bantuan hukum. | CONFIRMED ISSUE | Sebagian |
| P2-28.03 | Validasi tautan direktori. | CONFIRMED ISSUE | Sebagian |
| P2-28.04 | Tambahkan tanggal verifikasi terakhir. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-28.05 | Pastikan protokol darurat dapat diakses tanpa hambatan yang tidak diperlukan. | ALREADY IMPLEMENTED | Tersedia, lihat lingkup |
| P2-28.06 | Pastikan kegagalan AI tidak menghalangi akses darurat. | CONFIRMED ISSUE | Sebagian |
| P2-28.07 | Jangan mengklaim panggilan telah dilakukan jika sistem hanya membuka halaman atau dialer. | CONFIRMED ISSUE | Sebagian |
| P2-28.08 | Audit kesesuaian rekomendasi layanan dengan konteks. | NEEDS VALIDATION | Perlu validasi |
| P2-28.09 | Pastikan pengguna mendapatkan instruksi keselamatan yang jelas ketika menghadapi keadaan darurat. | CONFIRMED ISSUE | Diubah dan diuji lokal |

## 29. Documentation (P2)

README dan ADR mengandung hitungan serta klaim terdahulu. Perbarui alur keputusan, keterbatasan dan panduan migrasi.

Berkas terkait meliputi [README.md](../README.md) · [docs/adr/0005-persetujuan-server.md](../docs/adr/0005-persetujuan-server.md) · [docs/technical-backlog-review.md](../docs/technical-backlog-review.md).

Pemeriksaan lokal mencakup Cocokkan kode, pengujian lokal, rekaman dan referensi. Tangkapan layar historis dan dokumentasi platform lama masih perlu pemeriksaan.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-29.01 | Perbarui README berdasarkan fitur aktual. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.02 | Hapus klaim yang belum dapat dibuktikan. | CONFIRMED ISSUE | Sebagian |
| P2-29.03 | Dokumentasikan system architecture. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.04 | Dokumentasikan agent orchestration flow. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.05 | Dokumentasikan approval gate architecture. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.06 | Dokumentasikan database schema. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.07 | Dokumentasikan API contracts. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.08 | Dokumentasikan authentication flow. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.09 | Dokumentasikan security model. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.10 | Dokumentasikan privacy model. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.11 | Dokumentasikan AI fallback architecture. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.12 | Dokumentasikan legal knowledge lifecycle. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.13 | Dokumentasikan local development setup. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.14 | Dokumentasikan environment variables tanpa secrets. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.15 | Dokumentasikan testing procedure. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.16 | Dokumentasikan benchmark results. | CONFIRMED ISSUE | Sebagian |
| P2-29.17 | Dokumentasikan known limitations. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.18 | Dokumentasikan troubleshooting. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-29.19 | Pastikan screenshot dokumentasi sesuai versi terbaru. | NEEDS VALIDATION | Perlu validasi |

## 30. Production Verification (P2)

Pengujian rilis perlu bukti lingkungan sebenarnya. Pengujian akun sintetis dan PostgreSQL terbatas pada server lokal.

Berkas terkait meliputi [docs/technical-backlog-review.md](../docs/technical-backlog-review.md) · [.github/workflows/ci.yml](../.github/workflows/ci.yml).

Pemeriksaan lokal mencakup Build web dan pemeriksaan URL lokal. Seluruh pemeriksaan produksi memerlukan versi yang dirilis dan izin operasi target.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-30.01 | Verifikasi seluruh fitur yang diklaim dalam README. | NEEDS VALIDATION | Perlu validasi |
| P2-30.02 | Verifikasi seluruh fitur Web production. | NEEDS VALIDATION | Perlu validasi |
| P2-30.03 | Verifikasi seluruh fitur Mobile release. | NEEDS VALIDATION | Perlu validasi |
| P2-30.04 | Verifikasi login Google. | NEEDS VALIDATION | Perlu validasi |
| P2-30.05 | Verifikasi database persistence. | NEEDS VALIDATION | Perlu validasi |
| P2-30.06 | Verifikasi approval dan rejection. | NEEDS VALIDATION | Perlu validasi |
| P2-30.07 | Verifikasi sinkronisasi Web dan Mobile. | NEEDS VALIDATION | Perlu validasi |
| P2-30.08 | Verifikasi generator dokumen. | NEEDS VALIDATION | Perlu validasi |
| P2-30.09 | Verifikasi calculator accuracy. | NEEDS VALIDATION | Perlu validasi |
| P2-30.10 | Verifikasi deadline accuracy. | NEEDS VALIDATION | Perlu validasi |
| P2-30.11 | Verifikasi AI fallback. | NEEDS VALIDATION | Perlu validasi |
| P2-30.12 | Verifikasi privacy protection. | NEEDS VALIDATION | Perlu validasi |
| P2-30.13 | Verifikasi application security. | NEEDS VALIDATION | Perlu validasi |
| P2-30.14 | Pastikan tidak ada critical console errors. | NEEDS VALIDATION | Perlu validasi |
| P2-30.15 | Pastikan tidak ada broken routes. | NEEDS VALIDATION | Perlu validasi |
| P2-30.16 | Pastikan tidak ada broken assets. | NEEDS VALIDATION | Perlu validasi |
| P2-30.17 | Pastikan tidak ada placeholder yang tidak disengaja. | NEEDS VALIDATION | Perlu validasi |
| P2-30.18 | Pastikan tidak ada fitur yang berpura-pura berfungsi. | NEEDS VALIDATION | Perlu validasi |
| P2-30.19 | Pastikan installer Mobile dapat digunakan. | NEEDS VALIDATION | Perlu validasi |

## 31. Competition Demo (P2)

Materi presentasi harus sesuai dengan alur yang dapat dijalankan. Siapkan skenario sintetis, video cadangan, diagram dan angka pengujian.

Berkas terkait meliputi [docs/demo/HAKKU-demo.mp4](../docs/demo/HAKKU-demo.mp4) · [docs/technical-backlog-review.md](../docs/technical-backlog-review.md).

Pemeriksaan lokal mencakup Putaran lokal, PDF dan pemeriksaan HTTP. Google nyata, pemanggilan alat formal eksternal, koneksi kedua dan perangkat fisik memerlukan latihan terpisah.

| ID | Masalah atau permintaan awal | Klasifikasi | Hasil |
| --- | --- | --- | --- |
| P2-31.01 | Siapkan satu skenario demo end-to-end. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.02 | Gunakan data kasus sintetis. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.03 | Demonstrasikan legal consultation. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.04 | Demonstrasikan task decomposition. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.05 | Demonstrasikan deterministic calculation. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.06 | Demonstrasikan formal tool calling. | NEEDS VALIDATION | Perlu validasi |
| P2-31.07 | Demonstrasikan human-in-the-loop approval. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.08 | Demonstrasikan penolakan tindakan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.09 | Demonstrasikan database persistence. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.10 | Demonstrasikan document generation. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.11 | Demonstrasikan cross-platform synchronization. | NEEDS VALIDATION | Perlu validasi |
| P2-31.12 | Demonstrasikan AI fallback. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.13 | Siapkan backup video demo. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.14 | Siapkan backup internet connection. | NEEDS VALIDATION | Perlu validasi |
| P2-31.15 | Siapkan akun khusus demo. | NEEDS VALIDATION | Perlu validasi |
| P2-31.16 | Lakukan rehearsal berulang. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.17 | Ukur durasi demo. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.18 | Siapkan bukti hasil automated testing. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.19 | Siapkan bukti hasil performance benchmark. | CONFIRMED ISSUE | Sebagian |
| P2-31.20 | Siapkan bukti implementasi security. | CONFIRMED ISSUE | Sebagian |
| P2-31.21 | Siapkan architecture diagram. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.22 | Siapkan database ERD. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.23 | Siapkan penjelasan algoritma kalkulator. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.24 | Siapkan penjelasan source code inti. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.25 | Siapkan jawaban mengenai penggunaan AI dalam proses pengembangan. | CONFIRMED ISSUE | Diubah dan diuji lokal |
| P2-31.26 | Pastikan seluruh klaim presentasi dapat dibuktikan. | NEEDS VALIDATION | Perlu validasi |
