---
format: 1080x1920
duration: 30s
message: "HAKKU bukan sekadar chatbot, tapi pendamping hukum AI gratis yang langsung menghitung hak, membuat draf surat A4, cek kontrak, dan pasang pengingat."
arc: Hook → Reveal → Magic Moment (Agentic Hakki) → CTA
audience: Warga Indonesia pengguna Reels, TikTok, dan YouTube Shorts
language: id
music: upbeat modern clean tech corporate inspiring
mode: collaborative
---

## Video direction

- **Palette system** (dari `frame.md`): Canvas bersih `#FFFFFF` / `#F8FAFC`, tinta utama `#0F172A`, teks sekunder `#475569`, aksen institusional tunggal **Deep Navy `#1B365D`** (teks di atas Deep Navy wajib putih `#FFFFFF`), highlight lembut `#E8EEF5`, merah peringatan `#B3261E` khusus kartu masalah/risiko. Font display & body `Sora`, mono `JetBrains Mono` untuk nominal/kode/pasal.
- **Motion grammar & reveal model**: Kurva mulus long-tail (`power3` default — smooth beats bouncy, tanpa bounce berlebihan). Setiap elemen muncul **tepat saat VO menyebutkannya** (VO-paced reveal, tidak pernah front-loading). Selama hold, gunakan stillness bersih atau subtle jitter minimal saja.
- **Rhythm & held-frame allocation**: Frame 1 punchy & cepat (problem tension); Frame 2 bersih & mengundang dengan typing reveal; Frame 3 paling dinamis (Agentic Hakki multi-step theater); Frame 4 tenang dan berwibawa dengan held lockup bersih di 2.5 detik terakhir.
- **Caption keep-out**: Semua konten utama diletakkan di **83% bagian atas kanvas** (`y <= 1590px` pada `1080x1920`) agar 17% bawah selalu lapang untuk caption pill.
- **Negative list**: Dilarang gradien neon biru-ungu ala "AI slop", dilarang efek screensaver/floating tak bertujuan, dilarang mengubah bentuk maskot asli Hakki si Kancil (`assets/logo-29240a7d.svg`), dilarang slide PowerPoint yang memuat semua teks di t=0.

## Frame 1 — Hook: Masalah Hukum Sehari-hari

- type: hook
- blueprint: kinetic-type-beats (Adapt)
- focal: assets/favicon.png
- roles: favicon = supporting
- sfx: notification-pop, impact-soft
- status: animated
- src: compositions/frames/01-hook.html
- duration: 7.378s
- poster: 2.5s
- transition_in: cut
- asset_candidates: favicon.png
- voiceover: "Di-PHK tanpa pesangon atau deposit kos ditahan? Jangan pasrah cuma karena nggak ngerti pasal."
- reads: Chat HRD tolak pesangon muncul (0.2-1.6s); Chat pemilik kos tahan deposit muncul (1.6-2.8s); Pernyataan tegas "Jangan pasrah cuma karena nggak ngerti pasal" mendarat (2.8-5.0s)
- sound: notifikasi pesan masuk cepat (pop) pada dua chat; impact lembut saat kalimat tegas mendarat

Adapt: pertahankan ritme kinetic-type-beats yang punchy, namun buka dengan dua kartu notifikasi chat HP yang realistis sebelum beralih ke headline typographic penuh.
Scene 1 (0.0–1.6s): Latar slate gelap `#0F172A` penuh (full-bleed clip); di upper-third muncul kartu pesan chat "HRD Perusahaan" bertuliskan penolakan pesangon ("Maaf, karena efisiensi perusahaan tidak memberi pesangon.") dengan spring-pop entrance → `spring-pop-entrance` dan badge merah `PHK SEPIHAK` — Centered stack, 3 depth layers.
Scene 2 (1.6–2.8s): Kartu pesan kedua "Pemilik Kos" ("Deposit Rp 2,5 jt tidak bisa kembali.") menyusul tepat di bawah kartu pertama saat VO menyebut deposit kos, sementara kartu pertama bergeser naik halus.
Scene 3 (2.8–5.0s): Kedua kartu meredup & mundur lembut, lalu pernyataan tegas **"Jangan pasrah cuma karena nggak ngerti pasal."** mendarat besar di tengah atas dengan kata **"pasal"** disorot aksen strip Deep Navy/putih → `kinetic-beat-slam`; hold bersih hingga akhir frame.

## Frame 2 — Reveal: Kenalin HAKKU & Hakki si Kancil

- type: product_intro
- blueprint: prompt-type-submit-generate (Adapt)
- focal: assets/logo-29240a7d.svg
- roles: logo-29240a7d = cutout · favicon = supporting
- sfx: whoosh-clean, typing-soft
- status: animated
- src: compositions/frames/02-reveal.html
- duration: 8.736s
- poster: 3.5s
- transition_in: crossfade
- asset_candidates: favicon.png, svgs/logo-29240a7d.svg
- voiceover: "Kenalin HAKKU — pendamping hukum AI gratis untuk warga Indonesia. Ceritain masalahmu pakai bahasa sehari-hari."
- reads: Logo HAKKU + Hakki si Kancil menyapa di layar HP (0.3-2.5s); Badge "Gratis untuk Warga Indonesia" (2.5-4.0s); User mengetik masalah kerja/PHK pakai bahasa sehari-hari di kolom chat (4.0-7.0s)
- sound: whoosh bersih saat transisi terang; efek ketikan halus saat user mengetik cerita

Adapt: pertahankan mesin ketik-dan-kirim prompt-type-submit-generate di dalam mockup bingkai HP vertikal yang bersih dan terang.
Scene 1 (0.0–2.4s): Latar putih bersih `#F8FAFC` (full-bleed clip); di atas tengah muncul header identitas logo `assets/favicon.png` + wordmark **HAKKU**, diikuti maskot asli **Hakki si Kancil** (`assets/logo-29240a7d.svg`) muncul mulus di tengah atas dengan badge pill Deep Navy `HAKKI` → `spring-pop-entrance`. Centered hero, ≥ 45% kanvas.
Scene 2 (2.4–4.0s): Pill *"Pendamping Hukum AI Gratis · Warga Indonesia"* meluncur masuk di bawah maskot saat VO menyebutnya, lalu mockup kartu input **Ceritakan Masalahmu** naik dari bawah menuju midground.
Scene 3 (4.0–7.0s): Teks bahasa sehari-hari mengetik karakter-per-karakter dengan kursor berkedip di kolom input: *"Kerja 4 tahun gaji 6 juta, di-PHK efisiensi tanpa pesangon..."* → `discrete-text-sequence`, diakhiri tombol Deep Navy **"Tanya Hakki →"** tertekan lembut di detik 6.5.

## Frame 3 — Magic Moment: Agentic Hakki Beraksi

- type: feature_showcase
- blueprint: agent-progress-theater (Adapt)
- focal: assets/logo-29240a7d.svg
- roles: logo-29240a7d = supporting · favicon = supporting
- sfx: click-ui, notification-chime
- status: animated
- src: compositions/frames/03-magic-moment.html
- duration: 13.882s
- poster: 5.0s
- transition_in: cut
- asset_candidates: favicon.png, svgs/logo-29240a7d.svg
- voiceover: "Hakki nggak cuma jawab chat, tapi langsung hitung hakmu sesuai UU, bikin draf surat Somasi atau Bipartit siap cetak, cek kontrak, sampai pasang pengingat tenggat di HP-mu."
- reads: Kartu Pesangon PP 35/2021 muncul & terhitung Rp 30.000.000 di Kalkulator (0.4-3.2s); Kartu Draf Surat Somasi/Bipartit A4 PDF siap cetak (3.2-6.0s); Kilas badge Cek Kontrak risiko tinggi (6.0-7.8s); Tombol Pasang Pengingat diklik & notifikasi tenggat muncul di atas layar HP (7.8-10.0s)
- sound: klik UI dan pop halus di setiap kartu aksi; chime notifikasi saat pengingat tenggat aktif

Adapt: pertahankan working-state theater agent-progress-theater dalam mockup HP vertikal; 4 bukti fitur Agentic Hakki tampil berurutan sinkron tepat dengan frasa VO.
Scene 1 (0.0–3.2s): Latar `#F8FAFC` dengan bingkai mockup HP besar di tengah (top 82% safe zone). Header mini Hakki (`assets/logo-29240a7d.svg`) tampil di atas; **Kartu Aksi 1 — KALKULATOR PP 35/2021** meluncur masuk, angka total hak menghitung naik cepat `Rp 0 → Rp 30.000.000` (`counting-dynamic-scale`) dengan tombol Deep Navy **"Buka di Kalkulator"** tertekan.
Scene 2 (3.2–6.0s): Saat VO menyebut draf surat, kartu berpindah mulus ke **Kartu Aksi 2 — DRAF SURAT FORMIL A4** yang menampilkan pratinjau surat resmi *"Surat Permohonan Perundingan Bipartit / Somasi"* lengkap dengan badge `SIAP CETAK PDF` dan garis tata naskah resmi.
Scene 3 (6.0–7.8s): Saat VO menyebut cek kontrak, **Kartu Aksi 3 — PEMERIKSA KONTRAK** muncul menyorot klausul berisiko dengan pill merah `2 Risiko Tinggi · Batal Demi Hukum` dan bar kepatuhan.
Scene 4 (7.8–10.0s): Saat VO menyebut pasang pengingat, **Kartu Aksi 4 — TENGGAT HUKUM (30 Hari Bipartit)** menampakkan tombol **"Pasang Pengingat"** tertekan (`press-release-spring`), memicu banner notifikasi HP turun di bagian atas layar: *"Pengingat Dijadwalkan · Batas Bipartit"* — hold bersih di 0.8s akhir.

## Frame 4 — CTA: Privasi Aman & Unduh Gratis

- type: cta
- blueprint: logo-assemble-lockup (Adapt)
- focal: assets/favicon.png
- roles: favicon = cutout · logo-29240a7d = supporting
- sfx: whoosh-soft, chime-resolve
- status: animated
- src: compositions/frames/04-cta.html
- duration: 12.003s
- poster: 5.5s
- transition_in: crossfade
- asset_candidates: favicon.png, svgs/logo-29240a7d.svg
- voiceover: "Privasi aman sesuai UU PDP, sinkron di Web, Android, dan iOS. Coba gratis sekarang di hakku.biz.id. Pahami hakmu!"
- reads: Pill "Privasi Aman · UU PDP No. 27/2022" & "Sinkron Web · Android · iOS" (0.3-3.0s); Lockup Logo HAKKU + Hakki si Kancil + kartu unduh aplikasi (3.0-5.5s); URL besar "hakku.biz.id" + tagline "Pahami Hakmu!" (5.5-8.0s)
- sound: musik mencapai puncak hangat; chime penutup bersih lalu fade out

Adapt: pertahankan lockup bersih logo-assemble-lockup di atas kanvas Deep Navy `#1B365D` dengan kontras putih tinggi untuk penutup yang berwibawa.
Scene 1 (0.0–3.0s): Latar Deep Navy `#1B365D` penuh (full-bleed clip) dengan glow lembut di belakang pusat. Dua kartu trust putih-transparan masuk berurutan saat VO menyebutnya: **"Privasi Aman · UU PDP No. 27/2022"** (ikon perisai + `[NIK DISAMARKAN]`) lalu **"Sinkron · Web · Android · iOS"**.
Scene 2 (3.0–5.5s): Kartu trust bergeser rapi ke atas, memberi ruang bagi lockup utama di tengah: logo resmi `assets/favicon.png`, maskot asli **Hakki si Kancil** (`assets/logo-29240a7d.svg`), dan wordmark besar putih **HAKKU** → `spring-pop-entrance`.
Scene 3 (5.5–8.0s): Pill putih solid besar **`hakku.biz.id`** (teks Deep Navy `#1B365D` tebal) bersama sub-label *"Unduh Gratis Android & iOS"* dan tagline penutup **"Pahami Hakmu."** mendarat tajam di bawah lockup → `kinetic-beat-slam`, lalu hold bersih dan tenang hingga detik 8.0.
