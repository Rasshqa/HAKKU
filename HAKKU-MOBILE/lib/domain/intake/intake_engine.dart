/// Kategori sengketa & hukum di Indonesia yang dideteksi otomatis
enum DisputeCategory {
  labor('labor', 'Ketenagakerjaan'),
  criminalSafety('criminal_safety', 'Pidana & Keamanan Jiwa'),
  digitalScam('digital_scam', 'Siber, ITE & Penipuan Digital'),
  tenancyContract('tenancy_contract', 'Sewa-Menyewa & Kontrak'),
  consumerDispute('consumer_dispute', 'Konsumen & Pinjol/Fintech'),
  familyInheritance('family_inheritance', 'Keluarga, Perkawinan & Waris'),
  propertyLand('property_land', 'Pertanahan & Properti'),
  trafficAccident('traffic_accident', 'Lalu Lintas & Kecelakaan'),
  publicAdmin('public_admin', 'Administrasi Negara & Layanan Publik'),
  generalCivil('general_civil', 'Perdata Umum & Bisnis'),
  other('other', 'Lainnya');

  final String code;
  final String label;
  const DisputeCategory(this.code, this.label);
}

/// Tingkat urgensi perkara
enum UrgencyLevel {
  low('low', 'Rendah', 'Situasi tidak mendesak, pelajari pilihan dengan tenang.'),
  normal('normal', 'Normal', 'Segera ambil langkah, tapi tidak darurat.'),
  urgent('urgent', 'Mendesak', 'Ada tenggat waktu atau risiko segera.'),
  critical('critical', 'Kritis', 'Butuh bantuan segera — situasi darurat.');

  final String code;
  final String label;
  final String description;
  const UrgencyLevel(this.code, this.label, this.description);
}

/// Model ringkasan fakta perkara
class CaseFactSummary {
  final DisputeCategory category;
  final UrgencyLevel urgencyLevel;
  final String originalStory;
  final List<String> knownFacts;
  final List<String> unknownFacts;
  final bool requiresEmergencyEscalation;
  final String? emergencyReason;

  const CaseFactSummary({
    required this.category,
    required this.urgencyLevel,
    this.originalStory = '',
    required this.knownFacts,
    required this.unknownFacts,
    this.requiresEmergencyEscalation = false,
    this.emergencyReason,
  });

  String get categoryLabel => category.label;
  String get urgencyLabel => urgencyLevel.label;
}

/// Mesin triage keselamatan — deteksi urgensi & kategorisasi offline
class IntakeEngine {
  IntakeEngine._();

  // Kata kunci darurat yang memerlukan eskalasi segera
  static const List<String> _emergencyKeywords = [
    'kekerasan',
    'dipukul',
    'diancam',
    'kdrt',
    'disekap',
    'diperkosa',
    'bunuh diri',
    'mau bunuh',
    'membahayakan',
    'nyawa',
    'senjata',
    'pisau',
    'dianiaya',
    'penculikan',
    'diculik',
    'culik',
    'sandera',
    'hilang',
    'pembunuhan',
    'pemerkosaan',
    'perampokan',
  ];

  // Kata kunci per kategori (sederhana, tanpa regex kompleks)
  static const Map<DisputeCategory, List<String>> _categoryKeywords = {
    DisputeCategory.criminalSafety: [
      'penculikan',
      'diculik',
      'culik',
      'sandera',
      'disekap',
      'kekerasan',
      'dipukul',
      'dianiaya',
      'kdrt',
      'diancam',
      'ancaman',
      'pemerasan',
      'pencurian',
      'dicuri',
      'perampokan',
      'pembunuhan',
      'penganiayaan',
      'pelecehan',
      'pidana',
      'polisi',
      'lapor polisi',
    ],
    DisputeCategory.labor: [
      'phk',
      'pecat',
      'gaji',
      'upah',
      'pesangon',
      'kontrak kerja',
      'karyawan',
      'perusahaan',
      'kerja',
      'lembur',
      'cuti',
      'bpjs',
      'disnaker',
    ],
    DisputeCategory.digitalScam: [
      'penipuan',
      'scam',
      'transfer',
      'rekening',
      'online',
      'shopee',
      'tokopedia',
      'whatsapp',
      'instagram',
      'tipu',
      'bohong',
      'palsu',
      'tidak terkirim',
    ],
    DisputeCategory.tenancyContract: [
      'kos',
      'sewa',
      'kontrakan',
      'landlord',
      'pemilik rumah',
      'deposit',
      'kamar',
      'apartemen',
      'diusir',
      'perjanjian sewa',
    ],
    DisputeCategory.consumerDispute: [
      'konsumen',
      'produk cacat',
      'barang rusak',
      'jasa',
      'toko',
      'beli',
      'refund',
      'garansi',
      'return',
      'pinjol',
      'pinjaman online',
      'ojk',
      'debt collector',
      'bunga',
      'fintech',
    ],
    DisputeCategory.familyInheritance: [
      'cerai',
      'perceraian',
      'nafkah',
      'hak asuh',
      'anak',
      'waris',
      'warisan',
      'harta gono gini',
      'nikah',
      'pernikahan',
      'suami',
      'istri',
      'talak',
    ],
    DisputeCategory.propertyLand: [
      'tanah',
      'sertifikat',
      'shm',
      'hgb',
      'sengketa tanah',
      'penyerobotan',
      'rumah',
      'properti',
      'developer',
      'ajb',
      'ppjb',
      'bpn',
    ],
    DisputeCategory.trafficAccident: [
      'kecelakaan',
      'tabrak',
      'tabrak lari',
      'tilang',
      'lalu lintas',
      'laka lantas',
      'sim',
      'stnk',
      'jasa raharja',
    ],
    DisputeCategory.publicAdmin: [
      'ptun',
      'maladministrasi',
      'ombudsman',
      'asn',
      'pns',
      'pemda',
      'izin',
      'kelurahan',
      'kecamatan',
      'pelayanan publik',
      'ktp',
      'bansos',
    ],
    DisputeCategory.generalCivil: [
      'hutang',
      'utang',
      'piutang',
      'wanprestasi',
      'perjanjian',
      'kontrak',
      'ganti rugi',
      'investasi',
      'kerjasama',
      'bisnis',
    ],
  };

  /// Alias untuk proses analisa cerita
  static CaseFactSummary processStory(String story) => analyzeStory(story);

  /// Cek apakah cerita mengandung unsur kedaruratan fisik
  static bool checkEmergency(String story) =>
      analyzeStory(story).requiresEmergencyEscalation;

  /// Analisis cerita masalah secara lokal (offline)
  static CaseFactSummary analyzeStory(String story) {
    final lowerStory = story.toLowerCase();

    // 1. Cek darurat terlebih dahulu
    final emergencyHits =
        _emergencyKeywords.where((kw) => lowerStory.contains(kw)).toList();
    final isEmergency = emergencyHits.isNotEmpty;

    // 2. Kategorisasi
    DisputeCategory detectedCategory = DisputeCategory.other;
    int maxScore = 0;
    for (final entry in _categoryKeywords.entries) {
      final score =
          entry.value.where((kw) => lowerStory.contains(kw)).length;
      if (score > maxScore) {
        maxScore = score;
        detectedCategory = entry.key;
      }
    }

    // 3. Urgensi
    final urgency = isEmergency
        ? UrgencyLevel.critical
        : _detectUrgency(lowerStory);

    // 4. Ekstrak fakta sederhana dari panjang cerita
    final knownFacts = _extractKnownFacts(story, detectedCategory);
    final unknownFacts = _suggestUnknownFacts(detectedCategory, knownFacts);

    return CaseFactSummary(
      category: detectedCategory,
      urgencyLevel: urgency,
      originalStory: story,
      knownFacts: knownFacts,
      unknownFacts: unknownFacts,
      requiresEmergencyEscalation: isEmergency,
      emergencyReason: isEmergency
          ? 'Terdeteksi indikasi kekerasan atau ancaman. Hubungi bantuan darurat.'
          : null,
    );
  }

  static UrgencyLevel _detectUrgency(String story) {
    if (story.contains('segera') ||
        story.contains('besok') ||
        story.contains('hari ini') ||
        story.contains('deadline') ||
        story.contains('mendesak')) {
      return UrgencyLevel.urgent;
    }
    if (story.contains('sudah lama') ||
        story.contains('bertahun') ||
        story.contains('belum ada') ||
        story.length < 100) {
      return UrgencyLevel.normal;
    }
    return UrgencyLevel.normal;
  }

  static List<String> _extractKnownFacts(
      String story, DisputeCategory category) {
    final facts = <String>[];
    if (story.length > 30) {
      facts.add('Pengguna menceritakan: "${story.substring(0, story.length > 120 ? 120 : story.length)}..."');
    }
    return facts;
  }

  static List<String> _suggestUnknownFacts(
      DisputeCategory category, List<String> knownFacts) {
    switch (category) {
      case DisputeCategory.labor:
        return [
          'Jenis kontrak (PKWT atau PKWTT)?',
          'Berapa lama masa kerja?',
          'Apakah ada surat PHK tertulis?',
          'Langkah apa yang sudah ditempuh?',
        ];
      case DisputeCategory.digitalScam:
        return [
          'Platform transaksi yang digunakan?',
          'Berapa nilai kerugian?',
          'Apakah ada bukti percakapan/transfer?',
          'Sudah melapor ke platform atau polisi?',
        ];
      case DisputeCategory.tenancyContract:
        return [
          'Apakah ada perjanjian sewa tertulis?',
          'Berapa nilai deposit?',
          'Apa penyebab sengketa?',
        ];
      case DisputeCategory.consumerDispute:
        return [
          'Apa produk/jasa yang dipersengketakan?',
          'Ada kuitansi atau bukti pembelian?',
          'Sudah menghubungi penjual?',
        ];
      default:
        return [
          'Siapa pihak yang terlibat?',
          'Kapan kejadian terjadi?',
          'Langkah apa yang sudah ditempuh?',
        ];
    }
  }

  /// Menghasilkan pertanyaan klarifikasi + rekomendasi jawaban (placeholder) yang dipersonalisasi sesuai kasus
  static List<ClarifyingQuestion> getPersonalizedQuestions(
      DisputeCategory category, String story) {
    final lower = story.toLowerCase();
    switch (category) {
      case DisputeCategory.criminalSafety:
        final isKidnapping = lower.contains('culik') ||
            lower.contains('sekap') ||
            lower.contains('hilang') ||
            lower.contains('sandera');
        return [
          ClarifyingQuestion(
            id: 'location_time',
            question: isKidnapping
                ? 'Kapan dan di mana korban terakhir terlihat atau hilang?'
                : 'Kapan dan di mana peristiwa pidana terjadi?',
            placeholder: isKidnapping
                ? 'Contoh: Terakhir terlihat di dekat Stasiun Pasar Minggu, 14.00 WIB'
                : 'Contoh: Di rumah/kantor pada 5 Des 2026 sekitar pukul 20.00 WIB',
          ),
          ClarifyingQuestion(
            id: 'suspect_relation',
            question: 'Apakah pelaku dikenal atau ada ciri-ciri khusus?',
            placeholder: isKidnapping
                ? 'Contoh: Tidak dikenal, mengendarai mobil minibus hitam plat B...'
                : 'Contoh: Rekan kerja / tetangga / tidak dikenal, membawa senjata',
          ),
          ClarifyingQuestion(
            id: 'report_status',
            question: 'Apakah sudah melapor ke Polisi (110) atau mencari bantuan medis/visum?',
            placeholder: 'Contoh: Belum melapor, baru menyimpan bukti rekaman CCTV & chat',
          ),
        ];
      case DisputeCategory.labor:
        return [
          const ClarifyingQuestion(
            id: 'contract_type',
            question: 'Apa status kerja Anda (PKWT/Kontrak atau PKWTT/Tetap) & lama bekerja?',
            placeholder: 'Contoh: Karyawan tetap (PKWTT), masa kerja 3 tahun 4 bulan',
          ),
          const ClarifyingQuestion(
            id: 'salary_impact',
            question: 'Berapa gaji terakhir dan hak apa yang belum dibayarkan?',
            placeholder: 'Contoh: Gaji Rp5.500.000/bulan, pesangon & gaji bulan terakhir belum dibayar',
          ),
          const ClarifyingQuestion(
            id: 'bipartite_status',
            question: 'Apakah sudah ada surat PHK tertulis atau perundingan Bipartit?',
            placeholder: 'Contoh: Hanya diberitahu lewat WhatsApp HRD, belum ada perundingan resmi',
          ),
        ];
      case DisputeCategory.digitalScam:
        return [
          const ClarifyingQuestion(
            id: 'platform_channel',
            question: 'Melalui platform atau rekening bank apa transaksi terjadi?',
            placeholder: 'Contoh: Transfer BCA ke rekening a.n. Budi via penawaran Instagram',
          ),
          const ClarifyingQuestion(
            id: 'loss_amount',
            question: 'Berapa total kerugian dan kapan transaksi dilakukan?',
            placeholder: 'Contoh: Rp3.500.000 pada 2 Desember 2026',
          ),
          const ClarifyingQuestion(
            id: 'evidence_status',
            question: 'Bukti apa saja yang sudah Anda simpan?',
            placeholder: 'Contoh: Screenshot chat WhatsApp, bukti transfer m-Banking, profil akun',
          ),
        ];
      case DisputeCategory.tenancyContract:
        return [
          const ClarifyingQuestion(
            id: 'agreement_type',
            question: 'Apakah ada perjanjian sewa tertulis dan berapa nilai deposit?',
            placeholder: 'Contoh: Ada kontrak tertulis 1 tahun, deposit Rp2.000.000 ditahan',
          ),
          const ClarifyingQuestion(
            id: 'dispute_trigger',
            question: 'Apa pelanggaran atau penyebab utama sengketa sewa?',
            placeholder: 'Contoh: Pemilik kos mengusir sepihak sebelum masa sewa berakhir',
          ),
        ];
      case DisputeCategory.consumerDispute:
        return [
          const ClarifyingQuestion(
            id: 'product_service',
            question: 'Produk, jasa, atau aplikasi pinjol/fintech apa yang bermasalah?',
            placeholder: 'Contoh: Barang elektronik rusak saat diterima / penagihan pinjol ilegal',
          ),
          const ClarifyingQuestion(
            id: 'seller_response',
            question: 'Bagaimana respons penjual/penyedia jasa saat Anda komplain?',
            placeholder: 'Contoh: Sudah komplain lewat CS tapi ditolak refund tanpa alasan jelas',
          ),
        ];
      case DisputeCategory.familyInheritance:
        return [
          const ClarifyingQuestion(
            id: 'family_issue',
            question: 'Apa pokok masalah keluarga/waris yang sedang dihadapi?',
            placeholder: 'Contoh: Pembagian harta waris / gugatan cerai & hak asuh anak',
          ),
          const ClarifyingQuestion(
            id: 'legal_docs',
            question: 'Dokumen resmi apa yang sudah dimiliki (Buku Nikah, Akta, Surat Wasiat)?',
            placeholder: 'Contoh: Ada Buku Nikah dan Akta Kelahiran anak, belum ke Pengadilan Agama',
          ),
        ];
      case DisputeCategory.propertyLand:
        return [
          const ClarifyingQuestion(
            id: 'land_cert',
            question: 'Apa status sertifikat tanah/properti (SHM, HGB, AJB, atau PPJB)?',
            placeholder: 'Contoh: SHM atas nama orang tua, batas tanah diserobot tetangga',
          ),
          const ClarifyingQuestion(
            id: 'property_action',
            question: 'Apakah sudah pernah mediasi di kelurahan/BPN?',
            placeholder: 'Contoh: Sudah mediasi di RT/RW tapi pihak lawan tidak hadir',
          ),
        ];
      case DisputeCategory.trafficAccident:
        return [
          const ClarifyingQuestion(
            id: 'accident_detail',
            question: 'Kapan dan di mana kecelakaan/masalah lalu lintas terjadi?',
            placeholder: 'Contoh: Kecelakaan di Jl. Sudirman, pengendara lain kabur (tabrak lari)',
          ),
          const ClarifyingQuestion(
            id: 'police_report',
            question: 'Apakah sudah ada laporan Laka Lantas atau bukti plat nomor/CCTV?',
            placeholder: 'Contoh: Sudah catat plat nomor & ada saksi mata di lokasi',
          ),
        ];
      case DisputeCategory.publicAdmin:
        return [
          const ClarifyingQuestion(
            id: 'agency_name',
            question: 'Instansi pemerintah atau layanan publik mana yang bermasalah?',
            placeholder: 'Contoh: Dinas Kependudukan / Pemda terkait izin usaha yang dipersulit',
          ),
          const ClarifyingQuestion(
            id: 'admin_timeline',
            question: 'Sudah berapa lama pengajuan Anda terhambat dan ada bukti tanda terima?',
            placeholder: 'Contoh: Sudah 2 bulan sejak berkas lengkap diserahkan, ada nomor resi',
          ),
        ];
      case DisputeCategory.generalCivil:
      case DisputeCategory.other:
        return [
          const ClarifyingQuestion(
            id: 'parties_involved',
            question: 'Siapa pihak yang terlibat dan apa hubungan hukumnya dengan Anda?',
            placeholder: 'Contoh: Rekan bisnis yang meminjam dana Rp15 juta dengan perjanjian tertulis',
          ),
          const ClarifyingQuestion(
            id: 'timeline_event',
            question: 'Kapan kejadian berlangsung dan apa kerugian yang Anda alami?',
            placeholder: 'Contoh: Jatuh tempo sejak 1 November 2026 namun belum ada pembayaran',
          ),
          const ClarifyingQuestion(
            id: 'steps_taken',
            question: 'Langkah apa yang sudah Anda lakukan sejauh ini?',
            placeholder: 'Contoh: Sudah menagih lewat WhatsApp dan mengirim teguran lisan',
          ),
        ];
    }
  }
}

/// Pertanyaan klarifikasi dengan rekomendasi jawaban (placeholder) spesifik kasus
class ClarifyingQuestion {
  final String id;
  final String question;
  final String placeholder;

  const ClarifyingQuestion({
    required this.id,
    required this.question,
    required this.placeholder,
  });
}
