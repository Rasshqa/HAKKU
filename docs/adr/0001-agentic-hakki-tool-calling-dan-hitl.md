# ADR-0001: Arsitektur Agentic Hakki dengan Tool Calling, Task Decomposition, dan Human-in-the-Loop

## Status
Diperbarui melalui [ADR-0005](0005-persetujuan-server.md)

## Date
2026-12-10

## Context
Di awal pengembangan, ruang konsultasi HAKKU bekerja seperti chatbot hukum pada umumnya: pengguna mengirim cerita, model bahasa mengembalikan penjelasan teks, lalu pengguna harus membuka sendiri kalkulator, generator surat, atau halaman kasus dan mengetik ulang semua datanya. Pola ini menyulitkan warga awam yang sedang panik atau menghadapi tenggat hukum singkat.

Di sisi lain, tindakan hukum memiliki konsekuensi nyata. Jika agen AI dibiarkan mengubah data kasus secara diam-diam, membuat surat somasi tanpa dicek, atau memicu panggilan darurat tanpa konfirmasi, kesalahan kecil bisa merugikan pengguna.

Kita membutuhkan arsitektur agen yang:
- Benar-benar mengeksekusi komputasi, kueri basis data, dan perangkat hukum di dalam aplikasi.
- Mampu memecah permintaan kompleks menjadi tahapan kerja yang jelas.
- Tetap hemat token agar kuota layanan tidak cepat habis.
- Menjaga manusia sebagai pemegang keputusan akhir untuk setiap aksi sensitif.

## Decision
Kami membangun **Agentic Hakki Orchestrator** (`HAKKU-WEB/src/modules/ai/agent-orchestrator.ts`) dan endpoint eksekusi terpisah (`POST /api/agent/execute`) dengan pemisahan risiko yang tegas:

1. **Formal Tool Registry (`HAKKU_AGENT_TOOLS`)**:
   - **Read-Only Tools (dijalankan otomatis)**: `query_user_cases`, `calculate_severance`, `analyze_contract`, `check_deadline`, `find_legal_aid`.
   - **Approval-Gated Tools (wajib persetujuan manusia)**: `create_case_record`, `update_case_status`, `prepare_legal_document`, `schedule_legal_reminder`, `trigger_emergency_protocol`.
2. **Siklus Terbatas Maksimal 2 Putaran**:
   - Putaran 1 memanggil LLM dengan skema `tools` (OpenAI-compatible `tool_calls`). Server langsung mengeksekusi tool baca/hitung secara deterministik, sementara tool sensitif ditahan ke daftar `approvalGates`.
   - Putaran 2 mengirimkan hasil nyata dari tool kembali ke LLM untuk menyintesis jawaban akhir yang akurat.
   - Jika penyedia AI cadangan tidak mendukung `tool_calls` native, orkestrator otomatis memakai jalur *hybrid* agar `AgentPlan` dan `approvalGates` tetap terbentuk.
3. **Gerbang Persetujuan (Human-in-the-Loop)**:
   - Setiap aksi sensitif ditampilkan di Web (`AgentWorkflowPanel.tsx`) dan Mobile (`AgentWorkflowWidget`) lengkap dengan dampak dan parameternya.
   - Eksekusi permanen baru berjalan setelah pengguna menekan **Setujui & Jalankan** dan melewati validasi autentikasi, Zod, serta proteksi kepemilikan (IDOR) di `POST /api/agent/execute`.

## Alternatives Considered

### 1. Chatbot Teks Biasa (Prompt-Response Wrapper)
- **Kelebihan**: Implementasi sangat singkat dan murah.
- **Kekurangan**: Pengguna tetap harus menghitung pesangon manual, menyalin data ke formulir surat, dan mencari berkas sendiri. Risiko halusinasi angka juga tinggi karena LLM menghitung tanpa engine deterministik.
- **Ditolak**: Tidak menyelesaikan hambatan nyata warga awam dan tidak memenuhi standar sistem Agentic AI.

### 2. Agen Otonom Penuh Tanpa Persetujuan (Full Auto-Execute)
- **Kelebihan**: Pengalaman terasa serba otomatis dalam satu klik.
- **Kekurangan**: Berisiko tinggi pada ranah hukum (salah simpan kasus, salah ubah status perkara, atau memicu tindakan eksternal yang tidak diinginkan pengguna).
- **Ditolak**: Keputusan hukum dan modifikasi data pribadi harus selalu berada di bawah kendali manusia.

### 3. Loop ReAct Tanpa Batas (Unbounded Multi-Turn Agent)
- **Kelebihan**: Bisa melakukan penalaran sangat panjang lintas banyak langkah.
- **Kekurangan**: Boros token, latensi tinggi di jaringan seluler, dan rentan terhadap penyalahgunaan kuota.
- **Ditolak**: Siklus maksimal 2 putaran dengan engine deterministik lokal sudah cukup cepat dan hemat biaya.

## Consequences
- Angka pesangon, hasil audit kontrak, dan kode kasus yang disampaikan Hakki selalu berasal dari engine resmi dan basis data nyata, bukan karangan model.
- Tampilan ruang konsultasi tetap ringkas karena rincian rencana kerja agen (*Alur Agen*) dibuat *collapsible*, sementara aksi sensitif muncul jelas sebagai kartu persetujuan.
- Web dan Mobile berbagi kontrak API yang sama (`/api/consultation/chat` dan `/api/agent/execute`), sehingga perilaku agen konsisten di semua perangkat.
