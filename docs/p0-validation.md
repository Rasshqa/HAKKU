# HAKKU — Pemeriksaan 17 butir P0

Revisi 2026-12-review.7 mencakup [11 kategori web](../HAKKU-WEB/src/modules/legal/corpus.ts) dan [enam entri Flutter](../HAKKU-MOBILE/lib/domain/legal/legal_corpus.dart). Tujuh butir memenuhi pemeriksaan lokal untuk cakupan yang dijelaskan di bawah. Sepuluh masih terbuka. [Hasil regresi](technical-backlog-review.md#hasil-regresi-lokal) dan [daftar per butir](backlog-status.md) mencatat status akhir.

## Pembaruan 1.2.2

[Hasil 11 pemeriksaan, daftar sumber dan batas verifikasi](p0-1.2.2.md) memperbarui catatan 1.2.1 di bawah. P0-07.02 memenuhi pemeriksaan lokal pada jalur alat yang didukung.

## Masukan pengguna dan penyedia AI

| P0 | Masalah dan penanganan | Bukti dan risiko tersisa |
| --- | --- | --- |
| 04.10 | Angka terpotong, kode bank dan nama kolom alternatif dapat melewati penyamaran. [Web](../HAKKU-WEB/src/modules/ai/privacy.ts), [data alat](../HAKKU-WEB/src/modules/ai/openai-compatible.ts) dan [Flutter](../HAKKU-MOBILE/lib/domain/ai/ai_legal_service.dart) kini menyaring lebih banyak variasi. | [Tes penyedia](../HAKKU-WEB/tests/hardening-regression.test.ts) dan [tes Flutter](../HAKKU-MOBILE/test/ai_consultation_test.dart) memakai data sintetis. Nama bebas dan identitas dalam narasi masih mungkin terbaca. Deretan angka besar juga bisa tersamarkan. |
| 04.13 | [Ketentuan Gemini](https://ai.google.dev/gemini-api/terms) membedakan penggunaan data akun berbayar dan gratis. [Dokumentasi 9router](https://docs.9router.com/) tidak memastikan tujuan atau kebijakan log instans HAKKU. | Operator perlu mencatat paket aktif, penyedia akhir tiap rute, penyimpanan isi permintaan dan jawaban, masa retensi, akses petugas serta cara menghapus data. Periksa juga kunci pribadi Flutter. Hindari menyertakan kunci atau isi perkara dalam bukti. |
| 06.21 | Skema lama mengizinkan penyedia menyusun seluruh hasil analisis awal. [Gemini](../HAKKU-WEB/src/modules/ai/gemini.ts) dan [9router](../HAKKU-WEB/src/modules/ai/openai-compatible.ts) kini hanya memasok kategori dan urgensi. [Mesin lokal](../HAKKU-WEB/src/modules/intake/analyzer.ts) menentukan fakta, cakupan, pertanyaan dan nomor bantuan. | Kedua respons sintetis dengan nomor palsu dan pasal rekaan diabaikan di luar dua bidang klasifikasi. Sinyal bahaya lokal tetap berlaku. Konsultasi teks bebas masih dapat memuat klaim tanpa nomor aturan. |
| 07.02 | [Validasi tindakan](../HAKKU-WEB/src/modules/ai/actions.ts) menolak masa kerja yang terpotong, alasan bertentangan dan beberapa kondisi khusus. [Tenggat](../HAKKU-WEB/src/modules/legal/deadline.ts) membedakan penerimaan gugatan dari penerimaan putusan. | Pengujian mencakup tanggal undangan, penyangkalan, dua alasan PHK dan tambahan masa kerja. Perubahan maksud lintas pesan dan bahasa bebas masih perlu klarifikasi. |

### Pembaruan 1.2.1

- P0-04.10 menambahkan penyamaran nomor lintas baris, pemisah garis miring dan garis bawah, OTP berjarak, surel dengan penanda alternatif, perkenalan dan alamat. Pengenalan otomatis belum dapat menjamin anonimitas.
- P0-04.13 menonaktifkan pengalihan langsung dari 9router ke Gemini dan dari aplikasi Flutter ke Gemini secara bawaan. Hanya aktifkan `HAKKU_ALLOW_GEMINI_FALLBACK=true` pada lingkungan server atau `--dart-define=HAKKU_ALLOW_GEMINI_FALLBACK=true` saat membangun Flutter setelah meninjau akun terkait. Pemilihan Gemini sebagai penyedia utama dan rute internal 9router tetap terpisah. [Kebijakan pemantauan Gemini](https://ai.google.dev/gemini-api/docs/usage-policies) menyebut 55 hari untuk masukan, konteks dan keluaran. Konfigurasi akun aktual belum dikonfirmasi.
- P0-06.21 membatasi rujukan obrolan ke label dari kategori perkara. Jika penyaring menolak kutipan atau klaim dalam jawaban penyedia, server menggantinya dengan panduan lokal agar klaim di baris lain tidak tertinggal. Frasa bebas tanpa penanda masih memerlukan penilaian manusia.
- P0-07.02 membandingkan data pengguna yang tersedia dalam riwayat permintaan. Konflik upah, masa kerja, status kontrak, alasan PHK, tanggal, kode perkara dan penerima dapat menghentikan pemanggilan alat. Pengguna dapat mengulangi data lengkap dengan awalan “Saya konfirmasi:”. Riwayat yang tidak dikirim klien tidak dapat diperiksa. [Uji API](../HAKKU-WEB/tests/consultation-privacy.test.ts) memakai sesi sintetis dan penyedia tiruan.

## Audit korpus dan rujukan

P0-06.01 mencakup inventaris, pemeriksaan isi dan pemetaan sumber di bawah. P0-06.05 mencakup pembaruan KUHAP dan rujukan yang ditemukan berubah. [Tes korpus](../HAKKU-WEB/tests/privacy-and-legal.test.ts) menjaga versi, identitas dan beberapa perbaikan makna. Sidik isi tidak membuktikan kebenaran hukum.

| Kategori web | Hasil pemeriksaan sumber dan batas penerapan |
| --- | --- |
| Ketenagakerjaan | Tambahkan [PP 49/2025](https://jdih.kemnaker.go.id/peraturan/detail/2802/Peraturan-Pemerintah-Nomor-49-Tahun-2025) ke riwayat perubahan [PP 36/2021](https://jdih.kemnaker.go.id/asset/data_puu/PP362021.pdf#page=39). Periksa secara terpisah pasal pengupahan dan komponen PHK. |
| Transaksi konsumen | [UU 1/2024](https://jdih.komdigi.go.id/produk_hukum/view/id/884/t/undangundang%20nomor%201%20tahun%202024) memerlukan penelaahan unsur informasi dan kerugian materiil. Hapus janji pengembalian dana penuh serta kesimpulan pidana dari keterlambatan semata. |
| Sewa | [Pasal 1550 KUHPerdata](https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-perdata/download/dokumen#page=269) menjadi titik pemeriksaan kewajiban pemberi sewa. Nilai deposit dan waktu pengembalian memerlukan isi perjanjian. |
| Pinjaman | [SEOJK 19/2025](https://ojk.go.id/id/regulasi/Pages/SEOJK-19-SEOJK06-2025-Penyelenggaraan-LPBBTI.aspx) membedakan konfirmasi keberadaan dari penagihan kepada kontak darurat. Pisahkan tindakan dalam [Pasal 65 dan 67 UU PDP](https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf#page=30). Hapus ancaman tunggal untuk perbuatan berbeda. |
| Warisan | Bedakan terbukanya warisan menurut KUHPerdata dari kewajiban menurut [pembahasan Pasal 175 KHI oleh BPHN](https://literasihukum.bphn.go.id/konsultasi-hukum/31489). Periksa teks primer KHI dan rezim hukum keluarga sebelum penerapan. |
| Pertanahan | [Pasal 32 PP 24/1997](https://peraturan.bpk.go.id/Download/45772/PP%20No.%2024%20Th%201997.pdf#page=19) mengaitkan pembuktian dengan data fisik dan yuridis. Hindari jaminan kepemilikan mutlak. |
| Perdata | [Pasal 1866 KUHPerdata](https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-perdata/download/dokumen#page=335) memuat beberapa jenis bukti. Hilangkan kesan bahwa hanya saksi dan dokumen tertulis dapat dipakai. |
| Pidana | Bedakan [penculikan dan penyanderaan](https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-pidana-1/download/2023uu001.pdf#page=155). Untuk [bukti elektronik](https://literasihukum.bphn.go.id/konsultasi-hukum/30843), cek tahap proses pada 2 Januari 2026 menurut [Pasal 361 UU 20/2025](https://jdih.pu.go.id/internal/assets/assets/produk/UU/2025/12/2025uu20.pdf#page=182), termasuk pengecualian peninjauan kembali. |
| Lalu lintas | [Pasal 231 dan 312 UU 22/2009](https://berkas.dpr.go.id/perpustakaan/sipinter/files/sipinter-3735-083-20250116115016.pdf#page=139) memerlukan pemeriksaan keadaan dan alasan. Pisahkan ganti rugi dari pertanggungjawaban pidana. |
| Pelayanan publik | Rujukan pengaduan mengarah ke [Pasal 18 dan 40 UU 25/2009](https://jdih.komdigi.go.id/produk_hukum/view/id/147/t/undangundang%2Bnomor%2B25%2Btahun%2B2009%2Btanggal%2B18%2Bjuli%2B2009). Periksa kewenangan dan prosedur instansi. |
| Pajak dan usaha | Pisahkan [gugatan merek Pasal 83](https://www.dgip.go.id/unduhan/download/uu-nomor-20-tahun-2016-tentang-merek-32#page=41) dari Pasal 100 dan dari prosedur keberatan pajak. |

Enam entri Flutter mencakup PP 35/2021, UU 2/2004, UU 13/2003, KUHPerdata, UU 1/2024 dan UU 16/2011. Pembaruan membedakan dasar PHK, tenggat PHI, kelalaian menurut perikatan dan unsur kerugian transaksi elektronik. Untuk [bantuan hukum](https://jdih.kemenkeu.go.id/api/download/fulltext/2011/16TAHUN2011UU.htm), pisahkan ruang lingkup dan penerima pada Pasal 4–5, hak pada Pasal 12 dan persyaratan pada Pasal 14.

P0-06.02–04 dan P0-06.23 tetap terbuka. Mohon penelaah hukum memeriksa teks konsolidasi, status tiap instrumen tambahan, putusan dan aturan peralihan menurut tanggal perkara, termasuk penyesuaian pidana. Catat pasal, keputusan penelaah, tanggal, nama dan kualifikasi serta contoh penerapan untuk setiap revisi. Status dan tanggal verifikasi ahli tetap kosong sampai ada bukti.

## Sembilan tenggat dan pengingat

P0-05.11 dan P0-06.11 memenuhi pemeriksaan lokal atas satuan, pemicu dan dasar yang ditampilkan. [Web](../HAKKU-WEB/src/app/tenggat/page.tsx) dan [Flutter](../HAKKU-MOBILE/lib/features/tools/deadline_calculator_screen.dart) kini menjelaskan titik awal bipartit dan PTUN secara lebih spesifik. [Contoh uji bersama](deadline-fixtures.json) memeriksa aritmetika, termasuk lintas tahun. Tanggal historis dalam pengujian hanya menguji kalender.

| Jenis | Pemicu dan cakupan |
| --- | --- |
| Bipartit | 30 hari kerja sejak perundingan dimulai menurut [Pasal 3 UU 2/2004](https://peraturan.bpk.go.id/Download/30131/UU%20Nomor%202%20Tahun%202004.pdf#page=8). Tanggal undangan saja belum cukup. |
| Gugatan PHK pekerja | Satu tahun sejak mediasi atau konsiliasi gagal mencapai kesepakatan menurut [Putusan MK 132/PUU-XXIII/2025](https://www.mkri.id/perkara/persidangan/putusan?jenis=PUU&page=1&perPage=50&search=132%2FPUU-XXIII%2F2025). |
| Delik aduan | Enam bulan sejak mengetahui tindak pidana bagi pengadu yang tinggal di Indonesia menurut [Pasal 29 UU 1/2023](https://peraturan.bpk.go.id/Home/Download/287456/UU%20Nomor%201%20Tahun%202023.pdf#page=13). Periksa ketentuan luar negeri terpisah. |
| PTUN | 90 hari sejak keputusan atas upaya administratif diterima atau diumumkan dalam lingkup [Pasal 5 PERMA 6/2018](https://jdih.mahkamahagung.go.id/legal-product/perma-nomor-6-tahun-2018/download/dokumen#page=5). Periksa aturan pihak ketiga. |
| Keberatan pajak | Tiga bulan sejak pengiriman ketetapan atau pemotongan maupun pemungutan. Periksa pembetulan dan pengecualian dalam [PP 50/2022](https://www.pajak.go.id/id/peraturan/Nm3pJ7Mdj8-50-tahun-2022). |
| Putusan BPSK | 21 hari kerja setelah penerimaan gugatan konsumen menurut [Pasal 55 UU 8/1999](https://jdih.kemenkeu.go.id/api/download/fullText/1999/8TAHUN~1999UU.htm). Batas ini ditujukan kepada BPSK. |
| Somasi 7 hari, somasi 14 hari dan pengingat bukti 3 hari | Ketiganya contoh pengingat. Ikuti surat dan perjanjian serta utamakan keselamatan. |

Mesin menghitung sejak hari berikutnya. Hari kerja mengikuti Senin–Jumat dan libur nasional 2026–2027. Penanganan hari pertama, hari terakhir di luar jam layanan, cuti bersama, aturan khusus instansi dan kejadian sebelum perubahan peraturan perlu dikonfirmasi untuk perkara nyata.

## Perhitungan dan alat bantu

- P0-06.06 memenuhi pemeriksaan lokal atas skenario [PP 35/2021 Pasal 40–57](https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf#page=26). Alasan yang tidak cocok sebelumnya dapat berubah menjadi alasan pertama. [Mesin web](../HAKKU-WEB/src/modules/calculator/engine.ts) menolaknya dan membatasi uang pisah pada simulasi pengunduran diri. [Flutter](../HAKKU-MOBILE/lib/domain/calculator/calculator_models.dart) menambahkan skenario pengambilalihan dengan perubahan syarat, pailit dan pelanggaran setelah peringatan. [Sebelas contoh](severance-fixtures.json) memakai masa kerja tiga tahun dan upah Rp6 juta di kedua platform. Mohon konfirmasi dampak [Putusan MK 168/PUU-XXI/2023](https://s.mkri.id/public/content/persidangan/sinopsis/ikhtisar_3724_2192_pdf%20Ikhtisar%20Putusan%20%20168_2023.pdf#page=31) pada faktor di bawah satu, usaha mikro dan kecil, pembagi cuti dan ketentuan perjanjian.
- P0-06.07 memenuhi pemeriksaan lokal untuk satu periode PKWT berkesinambungan. [Tes web](../HAKKU-WEB/tests/calculator.test.ts) dan [Flutter](../HAKKU-MOBILE/test/statutory_calculator_test.dart) menguji 1–60 bulan penuh menurut [Pasal 15–17 PP 35/2021](https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf#page=12). Rentang uji bukan penetapan durasi kontrak yang sah. Tinjau setiap perpanjangan, pengecualian, dan kemungkinan ganti rugi sisa masa kontrak secara terpisah.
- P0-06.08 tetap terbuka. [Matriks bukti](../HAKKU-WEB/src/modules/evidence/evaluator.ts) sebelumnya menambahkan KUHAP dan dugaan penggelapan di luar ranahnya. [Tes laporan](../HAKKU-WEB/tests/evidence.test.ts) memeriksa pemisahan jenis perkara. Penilaian keabsahan tiap bukti dan tata cara penyerahan memerlukan forum yang tepat.
- P0-06.09 tetap terbuka. [Web](../HAKKU-WEB/src/modules/contract/analyzer.ts) dan [Flutter](../HAKKU-MOBILE/lib/domain/contract/contract_analyzer.dart) mengganti rujukan perda tanpa identitas dengan [SE Menaker M/5/HK.04.00/IV/2025](https://jdih.kemnaker.go.id/asset/data_puu/2025SEMenaker005.pdf#page=1) dan menyebut syarat pengecualian. [Tes kontrak](../HAKKU-WEB/tests/contract.test.ts) memeriksa rujukan ini. Tinjau seluruh klausul lain dan pengecualian PKWT.
- P0-06.10 tetap terbuka. [Web](../HAKKU-WEB/src/modules/document/generator.ts) dan [Flutter](../HAKKU-MOBILE/lib/domain/document/document_templates.dart) menghindari kesimpulan pelanggaran konsumen dan kegagalan perundingan tanpa fakta. Jadwal undangan dipisahkan dari tenggat perundingan. [Tes dokumen](../HAKKU-WEB/tests/document.test.ts) dan uji Flutter mencakup permohonan bipartit, Disnaker, BPSK, somasi dan bantuan hukum. Periksa lampiran, identitas, tuntutan dan prosedur sebelum menandatangani draf.
