# ADR-0003: Routing AI via 9router, Fallback Berlapis, dan Perlindungan Kuota Token

## Status
Diperbarui melalui [ADR-0005](0005-persetujuan-server.md)

## Date
2026-12-09

## Context
Sebagai platform bantuan hukum gratis untuk masyarakat luas, HAKKU menghadapi tiga tantangan operasional pada sisi AI:
1. **Ketergantungan satu penyedia**: Jika hanya bergantung pada satu API key (misalnya Gemini), gangguan kuota atau limit harian langsung membuat fitur konsultasi lumpuh.
2. **Biaya dan potensi penyalahgunaan**: Tanpa pembatasan ketat, pengguna atau bot bisa mengirim spam pesan panjang berulang kali dan menghabiskan jatah token dalam hitungan menit.
3. **Kepatuhan UU PDP No. 27/2022**: Cerita hukum warga sering mengandung NIK 16 digit, nomor HP, email, NPWP, atau nomor rekening yang tidak boleh dikirim mentah-mentah ke model AI eksternal.

## Decision
Kami menerapkan arsitektur **Multi-Tier AI Routing dengan Guardrail Privasi dan Biaya**:

1. **Rantai Penyedia Berlapis (`HAKKU-WEB/src/modules/ai/factory.ts`)**:
   - **Utama**: Gateway **9router** yang berjalan di VPS mandiri (`https://ai.hakku.biz.id/v1`, combo `Eris-Kiro`) menggunakan protokol OpenAI-compatible.
   - **Cadangan 1**: **Google Gemini API** (`gemini-2.5-flash`) otomatis aktif jika gateway utama gagal atau tidak merespons.
   - **Cadangan 2**: **Rule-Based Legal Engine** berbasis korpus lokal yang perlu ditinjau, sehingga aplikasi tetap bisa memberi analisis hukum dasar bahkan tanpa koneksi AI eksternal.
2. **PII Scrubber Otomatis Sebelum LLM (`privacy.ts`)**:
   - Menyamarkan NIK, NPWP, email, nomor HP, dan nomor rekening sebelum teks dikirim ke LLM, serta membungkus input pengguna dengan delimiter anti-*prompt injection*.
   - Mencocokkan label sitasi pasal terhadap korpus hukum agar pasal yang sudah dicabut (misalnya KUHP lama atau POJK lama) diberi catatan koreksi.
3. **Penghematan Token & Anti-Abuse (`ai-guard.ts` & `rate-limiter.ts`)**:
   - Wajib login untuk seluruh endpoint AI.
   - *Sliding context window* (maksimal 8 pesan terakhir) + kompresi riwayat lama agar ukuran prompt tetap kecil.
   - Batas maksimal 15 giliran per sesi wawancara, batas karakter per pesan, *burst/hourly rate limit*, kuota harian global, serta deteksi spam karakter berulang.

## Alternatives Considered

### 1. Memanggil Gemini API Langsung Tanpa Gateway
- **Kelebihan**: Lebih sederhana, tidak perlu mengelola VPS 9router.
- **Kekurangan**: Sulit mengganti model/combo tanpa redeploy, dan rawan berhenti total saat kuota satu penyedia habis.
- **Ditolak**: Gateway 9router memberi fleksibilitas routing model sekaligus menjaga Gemini tetap siap sebagai fallback.

### 2. Mengirim Seluruh Riwayat Chat Tanpa Batas Giliran
- **Kelebihan**: Konteks percakapan panjang terjaga penuh.
- **Kekurangan**: Biaya token tumbuh kuadratik di setiap giliran dan sangat rentan disalahgunakan.
- **Ditolak**: Untuk layanan gratis, keberlanjutan kuota jauh lebih penting; 15 giliran dengan ringkasan fakta terstruktur sudah sangat memadai untuk satu kasus.

## Consequences
- Ketersediaan layanan AI jauh lebih tangguh berkat 3 lapis fallback (9router → Gemini → Rule Engine).
- Konsumsi token terkendali dan tahan terhadap spam.
- Dibutuhkan pemeliharaan rutin pada layanan 9router di VPS serta pembaruan kredensial provider di dashboard 9router.
