# ADR-0005 — Persetujuan per akun dan kuota PostgreSQL

Keputusan ini memperbarui ADR-0001 dan ADR-0003. Klien lama yang mengirim parameter alat perlu diperbarui bersamaan dengan server.

Model hanya mengusulkan aksi. Orkestrator memeriksa relevansi dan fakta sebelum menyusun kartu. Pengguna memeriksa dampak dan memilih keputusan. Server menyimpan parameter usulan dan membaca pemilik dari sesi. PostgreSQL menyatukan klaim usulan dan perubahan kasus dalam satu transaksi. Panggilan, unduhan dan notifikasi berjalan di perangkat setelah keputusan. Catatan server mencerminkan persiapan tindakan perangkat.

Satu UUID mengidentifikasi satu keputusan. Memproses dua percakapan terpisah dapat membuat dua usulan berbeda. Setelah koneksi putus, baca daftar kasus sebelum membuat usulan baru. Payload ditutup saat diputus atau setelah pembersihan. Operasi dan pemulihan dijelaskan dalam [panduan teknis](../technical-backlog-review.md).

Kuota per akun memakai PostgreSQL. Batas IP per proses membantu menangani lonjakan. Penghitung sesi hanya menyimpan hash ID percakapan dan jumlah giliran. Penyedia memperoleh konteks terbatas yang disamarkan dengan aturan pola. Nama dan alamat bebas masih bisa lolos. Cache respons bersama telah dihapus dari alur konsultasi.

Jalur utama menerima panggilan alat formal bila tersedia. Jalur teks mengekstrak usulan yang lolos skema. Mode lokal memiliki cakupan terbatas pada panduan awal, fakta yang eksplisit, estimasi, tenggat, dan permintaan simpan yang jelas. Pengingat memerlukan kalender atau izin lokal. Pengguna memulai panggilan darurat sendiri.
