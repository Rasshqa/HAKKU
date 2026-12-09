import 'package:dio/dio.dart';
import '../../core/constants/api_endpoints.dart';
import '../../core/storage/local_storage.dart';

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
  final List<ClarifyingQuestion> aiQuestions;
  final bool isAiPowered;

  const CaseFactSummary({
    required this.category,
    required this.urgencyLevel,
    this.originalStory = '',
    required this.knownFacts,
    required this.unknownFacts,
    this.requiresEmergencyEscalation = false,
    this.emergencyReason,
    this.aiQuestions = const [],
    this.isAiPowered = false,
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

  /// Analisis cerita menggunakan HAKKU Cloud AI (9router Eris-Kiro -> fallback Gemini -> offline)
  /// Menghasilkan pertanyaan klarifikasi & pilihan jawaban rekomendasi yang dipersonalisasi AI.
  static Future<CaseFactSummary> analyzeStoryWithCloudAI(String story) async {
    final localResult = analyzeStory(story);

    // Triage keselamatan fisik langsung 0ms
    if (localResult.requiresEmergencyEscalation) {
      return localResult;
    }

    try {
      final token = LocalStorage.getGoogleIdToken();
      final dio = Dio(BaseOptions(
        baseUrl: ApiEndpoints.baseUrl,
        connectTimeout: const Duration(seconds: 8),
        receiveTimeout: const Duration(seconds: 25),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
        },
      ));

      final response = await dio.post<Map<String, dynamic>>(
        ApiEndpoints.intakeAnalyze,
        data: {'story': story},
      );

      final body = response.data;
      if (body == null || body['success'] != true || body['data'] is! Map) {
        return localResult;
      }

      final data = Map<String, dynamic>.from(body['data'] as Map);
      final webCategory = (data['category'] as String?) ?? '';
      final mappedCategory = _mapWebCategory(webCategory, localResult.category);

      final webUrgency = (data['urgencyLevel'] as String?) ?? 'normal';
      final isUrgentSafety = webUrgency == 'urgent_safety';
      final mappedUrgency = isUrgentSafety
          ? UrgencyLevel.critical
          : webUrgency == 'needs_attention'
              ? UrgencyLevel.urgent
              : localResult.urgencyLevel;

      final knownFacts = List<String>.from(localResult.knownFacts);
      final entities = data['extractedEntities'];
      if (entities is Map) {
        final amount = entities['monetaryAmount']?.toString().trim();
        final counterparty = entities['counterpartyName']?.toString().trim();
        final platform = entities['platformName']?.toString().trim();
        final timeframe = entities['timeframe']?.toString().trim();
        final disputedItem = entities['disputedItem']?.toString().trim();
        if (amount != null && amount.isNotEmpty) {
          knownFacts.add('Nominal terkait: $amount');
        }
        if (counterparty != null && counterparty.isNotEmpty) {
          knownFacts.add('Pihak lawan: $counterparty');
        }
        if (platform != null && platform.isNotEmpty) {
          knownFacts.add('Platform/media: $platform');
        }
        if (timeframe != null && timeframe.isNotEmpty) {
          knownFacts.add('Waktu kejadian: $timeframe');
        }
        if (disputedItem != null && disputedItem.isNotEmpty) {
          knownFacts.add('Objek sengketa: $disputedItem');
        }
      }

      final aiQuestions = <ClarifyingQuestion>[];
      final rawQuestions = data['suggestedQuestions'];
      if (rawQuestions is List) {
        for (final item in rawQuestions) {
          if (item is! Map) continue;
          final qText = item['question']?.toString().trim() ?? '';
          if (qText.isEmpty) continue;
          final rawOptions = item['options'];
          final options = <String>[];
          if (rawOptions is List) {
            for (final opt in rawOptions) {
              final s = opt?.toString().trim() ?? '';
              if (s.isNotEmpty) options.add(s);
            }
          }
          aiQuestions.add(ClarifyingQuestion(
            id: item['id']?.toString() ?? 'ai_q_${aiQuestions.length + 1}',
            question: qText,
            placeholder: item['placeholder']?.toString().trim() ??
                'Tulis jawaban atau pilih rekomendasi di atas...',
            options: options,
            helperText: item['helperText']?.toString().trim(),
            whyWeAsk: item['whyWeAsk']?.toString().trim(),
          ));
        }
      }

      final providerName = body['provider']?.toString() ?? '';
      final isAiPowered =
          providerName == '9router' || providerName == 'google-gemini';

      return CaseFactSummary(
        category: mappedCategory,
        urgencyLevel: mappedUrgency,
        originalStory: story,
        knownFacts: knownFacts.toSet().toList(),
        unknownFacts: localResult.unknownFacts,
        requiresEmergencyEscalation: isUrgentSafety,
        emergencyReason: isUrgentSafety
            ? 'Situasi darurat keselamatan terdeteksi oleh AI.'
            : localResult.emergencyReason,
        aiQuestions: aiQuestions,
        isAiPowered: isAiPowered || aiQuestions.isNotEmpty,
      );
    } catch (_) {
      return localResult;
    }
  }

  static DisputeCategory _mapWebCategory(
    String webCode,
    DisputeCategory fallback,
  ) {
    switch (webCode) {
      case 'labor':
        return DisputeCategory.labor;
      case 'criminal_safety':
        return DisputeCategory.criminalSafety;
      case 'consumer_digital':
        return DisputeCategory.digitalScam;
      case 'tenancy_contract':
        return DisputeCategory.tenancyContract;
      case 'finance_loans':
        return DisputeCategory.consumerDispute;
      case 'family_inheritance':
        return DisputeCategory.familyInheritance;
      case 'property_land':
        return DisputeCategory.propertyLand;
      case 'traffic_accident':
        return DisputeCategory.trafficAccident;
      case 'public_admin':
        return DisputeCategory.publicAdmin;
      case 'tax_business':
      case 'general_dispute':
        return DisputeCategory.generalCivil;
      default:
        return fallback;
    }
  }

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

  /// Menghasilkan pertanyaan klarifikasi + rekomendasi jawaban (opsi siap klik & placeholder) spesifik kasus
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
            options: isKidnapping
                ? const [
                    'Baru terjadi hari ini (< 24 jam)',
                    'Sudah lebih dari 1 hari lalu',
                    'Terakhir terlihat di sekitar rumah/kantor',
                  ]
                : const [
                    'Terjadi hari ini / baru saja',
                    'Terjadi dalam 1 minggu terakhir',
                    'Terjadi berulang kali di rumah/kantor',
                  ],
          ),
          ClarifyingQuestion(
            id: 'suspect_relation',
            question: 'Apakah pelaku dikenal atau ada ciri-ciri khusus?',
            placeholder: isKidnapping
                ? 'Contoh: Tidak dikenal, mengendarai mobil minibus hitam plat B...'
                : 'Contoh: Rekan kerja / tetangga / tidak dikenal, membawa senjata',
            options: const [
              'Pelaku orang yang dikenal (keluarga/rekan/tetangga)',
              'Pelaku tidak dikenal tapi ada ciri/plat nomor',
              'Pelaku tidak dikenal & belum ada ciri jelas',
            ],
          ),
          const ClarifyingQuestion(
            id: 'report_status',
            question: 'Apakah sudah melapor ke Polisi (110) atau mencari bantuan medis/visum?',
            placeholder: 'Contoh: Belum melapor, baru menyimpan bukti rekaman CCTV & chat',
            options: [
              'Belum melapor ke polisi maupun medis',
              'Sudah melapor ke Polisi / SPKT',
              'Sudah ada visum / pemeriksaan medis',
            ],
          ),
        ];
      case DisputeCategory.labor:
        return [
          const ClarifyingQuestion(
            id: 'contract_type',
            question: 'Apa status kerja Anda & berapa lama sudah bekerja?',
            placeholder: 'Contoh: Karyawan tetap (PKWTT), masa kerja 3 tahun 4 bulan',
            options: [
              'Karyawan kontrak (PKWT) < 1 tahun',
              'Karyawan kontrak (PKWT) > 1 tahun',
              'Karyawan tetap (PKWTT)',
              'Tidak pernah diberi surat kontrak tertulis',
            ],
          ),
          const ClarifyingQuestion(
            id: 'salary_impact',
            question: 'Hak kerja apa yang belum dibayarkan atau dilanggar?',
            placeholder: 'Contoh: Gaji Rp5.500.000/bulan, pesangon & gaji bulan terakhir belum dibayar',
            options: [
              'Gaji/upah ditahan atau belum dibayar',
              'PHK sepihak tanpa pesangon/kompensasi',
              'Ijazah asli ditahan perusahaan',
              'Uang lembur / THR / BPJS tidak dibayarkan',
            ],
          ),
          const ClarifyingQuestion(
            id: 'bipartite_status',
            question: 'Apakah sudah ada surat PHK tertulis atau perundingan Bipartit?',
            placeholder: 'Contoh: Hanya diberitahu lewat WhatsApp HRD, belum ada perundingan resmi',
            options: [
              'Hanya pemberitahuan lisan / WhatsApp',
              'Sudah ada surat PHK resmi tertulis',
              'Sudah coba bicara/Bipartit tapi buntu',
              'Belum pernah bicara resmi dengan HRD',
            ],
          ),
        ];
      case DisputeCategory.digitalScam:
        return [
          const ClarifyingQuestion(
            id: 'platform_channel',
            question: 'Melalui platform atau rekening bank apa transaksi terjadi?',
            placeholder: 'Contoh: Transfer BCA ke rekening a.n. Budi via penawaran Instagram',
            options: [
              'Transfer langsung antar rekening bank',
              'Dompet digital (DANA / OVO / GoPay / QRIS)',
              'Marketplace resmi (Shopee / Tokopedia)',
              'Media sosial (WhatsApp / Instagram / TikTok)',
            ],
          ),
          const ClarifyingQuestion(
            id: 'loss_amount',
            question: 'Kapan transaksi dilakukan dan apakah sudah lapor bank?',
            placeholder: 'Contoh: Rp3.500.000 pada 2 Desember 2026, belum lapor bank',
            options: [
              'Baru terjadi < 24 jam, belum lapor bank',
              'Terjadi 1–7 hari lalu, belum lapor bank',
              'Sudah lapor CS bank / platform tapi belum selesai',
              'Sudah lebih dari 1 minggu lalu',
            ],
          ),
          const ClarifyingQuestion(
            id: 'evidence_status',
            question: 'Bukti apa saja yang sudah Anda simpan?',
            placeholder: 'Contoh: Screenshot chat WhatsApp, bukti transfer m-Banking, profil akun',
            options: [
              'Bukti transfer & screenshot chat lengkap',
              'Hanya punya bukti transfer/mutasi rekening',
              'Hanya punya screenshot chat/profil akun',
              'Sebagian chat sudah terhapus pelaku',
            ],
          ),
        ];
      case DisputeCategory.tenancyContract:
        return [
          const ClarifyingQuestion(
            id: 'agreement_type',
            question: 'Apakah ada perjanjian sewa tertulis & bukti bayar deposit?',
            placeholder: 'Contoh: Ada kontrak tertulis 1 tahun, deposit Rp2.000.000 ditahan',
            options: [
              'Ada surat kontrak tertulis & bukti transfer',
              'Kesepakatan lewat chat WhatsApp + bukti transfer',
              'Hanya kesepakatan lisan tanpa kuitansi',
            ],
          ),
          const ClarifyingQuestion(
            id: 'dispute_trigger',
            question: 'Apa pelanggaran atau penyebab utama sengketa sewa?',
            placeholder: 'Contoh: Pemilik kos mengusir sepihak sebelum masa sewa berakhir',
            options: [
              'Uang deposit/jaminan tidak dikembalikan',
              'Diusir sepihak sebelum masa sewa habis',
              'Fasilitas rusak parah tapi pemilik lepas tangan',
              'Kenaikan harga sewa mendadak di luar kesepakatan',
            ],
          ),
        ];
      case DisputeCategory.consumerDispute:
        return [
          const ClarifyingQuestion(
            id: 'product_service',
            question: 'Produk, jasa, atau pinjol/fintech apa yang bermasalah?',
            placeholder: 'Contoh: Barang elektronik rusak saat diterima / penagihan pinjol ilegal',
            options: [
              'Pinjol ilegal / intimidasi & sebar data kontak',
              'Pinjol/fintech legal tapi penagihan kasar',
              'Barang diterima rusak/palsu & refund ditolak',
              'Jasa tidak sesuai perjanjian / gagal kirim',
            ],
          ),
          const ClarifyingQuestion(
            id: 'seller_response',
            question: 'Bagaimana respons pihak penjual atau penagih saat ini?',
            placeholder: 'Contoh: Sudah komplain lewat CS tapi ditolak refund tanpa alasan jelas',
            options: [
              'Tidak merespons / memblokir kontak saya',
              'Menolak refund/penyelesaian tanpa alasan jelas',
              'Terus meneror / mengancam via WA atau telepon',
              'Belum sempat menghubungi pihak lawan',
            ],
          ),
        ];
      case DisputeCategory.familyInheritance:
        return [
          const ClarifyingQuestion(
            id: 'family_issue',
            question: 'Apa pokok masalah keluarga/waris yang sedang dihadapi?',
            placeholder: 'Contoh: Pembagian harta waris / gugatan cerai & hak asuh anak',
            options: [
              'Pembagian harta warisan tidak adil / dikuasai sepihak',
              'Nafkah istri/anak tidak dipenuhi',
              'Perceraian & perebutan hak asuh anak',
              'Pembagian harta bersama (gono-gini)',
            ],
          ),
          const ClarifyingQuestion(
            id: 'legal_docs',
            question: 'Dokumen resmi apa yang sudah Anda miliki?',
            placeholder: 'Contoh: Ada Buku Nikah dan Akta Kelahiran anak, belum ke Pengadilan Agama',
            options: [
              'Buku Nikah / Akta Perkawinan & KK lengkap',
              'Akta Kematian & surat keterangan ahli waris',
              'Dokumen asli dikuasai pihak lain',
              'Belum ada dokumen resmi / nikah siri',
            ],
          ),
        ];
      case DisputeCategory.propertyLand:
        return [
          const ClarifyingQuestion(
            id: 'land_cert',
            question: 'Apa status bukti kepemilikan tanah/properti saat ini?',
            placeholder: 'Contoh: SHM atas nama orang tua, batas tanah diserobot tetangga',
            options: [
              'SHM (Sertifikat Hak Milik) resmi',
              'HGB / AJB / PPJB dari notaris atau developer',
              'Girik / Letter C / SKT belum bersertifikat',
              'Sertifikat ganda atau dikuasai pihak lain',
            ],
          ),
          const ClarifyingQuestion(
            id: 'property_action',
            question: 'Apakah sudah pernah mediasi di RT/RW, kelurahan, atau BPN?',
            placeholder: 'Contoh: Sudah mediasi di RT/RW tapi pihak lawan tidak hadir',
            options: [
              'Belum pernah mediasi sama sekali',
              'Sudah mediasi di RT/RW atau Kelurahan tapi buntu',
              'Sudah cek/lapor ke Kantor Pertanahan (BPN)',
            ],
          ),
        ];
      case DisputeCategory.trafficAccident:
        return [
          const ClarifyingQuestion(
            id: 'accident_detail',
            question: 'Bagaimana kondisi korban dan kendaraan saat kejadian?',
            placeholder: 'Contoh: Korban luka ringan di RS, pengendara lain kabur (tabrak lari)',
            options: [
              'Ada korban luka & butuh biaya pengobatan/Jasa Raharja',
              'Kerusakan kendaraan, pihak lawan menolak ganti rugi',
              'Kasus tabrak lari, pelaku melarikan diri',
              'Kendaraan/SIM ditahan saat proses tilang/polisi',
            ],
          ),
          const ClarifyingQuestion(
            id: 'police_report',
            question: 'Apakah sudah ada laporan Laka Lantas atau bukti CCTV/saksi?',
            placeholder: 'Contoh: Sudah catat plat nomor & ada saksi mata di lokasi',
            options: [
              'Sudah dibuat Laporan Polisi (LP) Laka Lantas',
              'Belum lapor polisi, ada foto/CCTV/plat nomor',
              'Belum ada bukti tertulis, hanya saksi mata',
            ],
          ),
        ];
      case DisputeCategory.publicAdmin:
        return [
          const ClarifyingQuestion(
            id: 'agency_name',
            question: 'Jenis hambatan pelayanan publik apa yang Anda alami?',
            placeholder: 'Contoh: Pengurusan izin usaha / KTP / BPJS dipersulit atau diminta pungli',
            options: [
              'Permohonan ditunda berlarut-larut tanpa kepastian',
              'Ada dugaan pungutan liar (pungli) di luar tarif resmi',
              'Keputusan pejabat/instansi merugikan hak saya',
              'Layanan KTP / BPJS / Bansos bermasalah',
            ],
          ),
          const ClarifyingQuestion(
            id: 'admin_timeline',
            question: 'Apakah Anda memiliki bukti tanda terima pengajuan berkas?',
            placeholder: 'Contoh: Sudah 2 bulan sejak berkas lengkap diserahkan, ada nomor resi',
            options: [
              'Ada tanda terima / nomor registrasi resmi',
              'Ada bukti chat/email dengan petugas instansi',
              'Tidak diberikan tanda terima saat menyerahkan berkas',
            ],
          ),
        ];
      case DisputeCategory.generalCivil:
      case DisputeCategory.other:
        return [
          const ClarifyingQuestion(
            id: 'parties_involved',
            question: 'Apakah ada perjanjian tertulis atau bukti transfer terkait perkara ini?',
            placeholder: 'Contoh: Ada surat perjanjian bermeterai & bukti transfer Rp15 juta',
            options: [
              'Ada surat perjanjian tertulis bermeterai',
              'Hanya kesepakatan lewat chat WA + bukti transfer',
              'Hanya kesepakatan lisan dengan saksi',
              'Belum punya bukti tertulis yang lengkap',
            ],
          ),
          const ClarifyingQuestion(
            id: 'timeline_event',
            question: 'Apakah batas waktu/jatuh tempo kesepakatan sudah terlewati?',
            placeholder: 'Contoh: Jatuh tempo sejak 1 November 2026 namun belum ada pembayaran',
            options: [
              'Sudah melewati jatuh tempo < 1 bulan',
              'Sudah melewati jatuh tempo > 1 bulan',
              'Tidak ditentukan tanggal jatuh tempo pasti',
            ],
          ),
          const ClarifyingQuestion(
            id: 'steps_taken',
            question: 'Langkah apa yang sudah Anda lakukan sejauh ini?',
            placeholder: 'Contoh: Sudah menagih lewat WhatsApp dan mengirim teguran lisan',
            options: [
              'Belum menegur secara resmi',
              'Sudah menagih lewat WhatsApp/lisan tapi diabaikan',
              'Sudah mengirim surat teguran / Somasi tertulis',
            ],
          ),
        ];
    }
  }
}

/// Pertanyaan klarifikasi dengan rekomendasi jawaban siap klik (options) & placeholder spesifik kasus
class ClarifyingQuestion {
  final String id;
  final String question;
  final String placeholder;
  final List<String> options;
  final String? helperText;
  final String? whyWeAsk;

  const ClarifyingQuestion({
    required this.id,
    required this.question,
    required this.placeholder,
    this.options = const [],
    this.helperText,
    this.whyWeAsk,
  });
}
