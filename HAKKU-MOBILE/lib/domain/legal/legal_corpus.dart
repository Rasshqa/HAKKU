/// Korpus peraturan perundang-undangan RI untuk tinjauan — tersedia offline
class LegalCorpus {
  LegalCorpus._();

  static const List<LegalSource> sources = [
    // Ketenagakerjaan
    LegalSource(
      id: 'pp35-2021',
      effectiveFrom: '2021-02-02',
      title: 'PP No. 35 Tahun 2021',
      fullTitle:
          'Peraturan Pemerintah Nomor 35 Tahun 2021 tentang Perjanjian Kerja Waktu Tertentu, Alih Daya, Waktu Kerja dan Waktu Istirahat, dan Pemutusan Hubungan Kerja',
      category: LegalCategory.labor,
      summary:
          'Mengatur kompensasi PKWT, hak pesangon, UPMK, UPH, dan multiplier alasan PHK.',
      keyArticles: [
        'Pasal 15 dan 16 — Syarat dan simulasi kompensasi PKWT',
        'Pasal 17 — Periksa kompensasi PKWT menurut masa kerja yang telah dijalani saat kontrak berakhir lebih awal',
        'Pasal 40 — Uang Pesangon (UP), UPMK, UPH',
        'Pasal 43-52 — Multiplier alasan PHK',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf',
    ),
    LegalSource(
      id: 'uu2-2004',
      effectiveFrom: '2006-01-14',
      title: 'UU No. 2 Tahun 2004',
      fullTitle:
          'Undang-Undang Nomor 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial',
      category: LegalCategory.labor,
      summary:
          'Mengatur prosedur penyelesaian PHI: bipartit (30 hari kerja), mediasi, konsiliasi, arbitrase, dan gugatan ke PHI.',
      keyArticles: [
        'Pasal 3 — Perundingan Bipartit (30 hari kerja)',
        'Pasal 4 — Pencatatan ke Disnaker jika perundingan gagal',
        'Pasal 82 jo. Putusan MK 132/PUU-XXIII/2025 — Hitung satu tahun sejak mediasi atau konsiliasi gagal untuk gugatan PHK.',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://www.peraturan.go.id/files/uu2-2004.pdf',
    ),
    LegalSource(
      id: 'uu13-2003',
      effectiveFrom: '2003-03-25',
      title: 'UU No. 13 Tahun 2003',
      fullTitle: 'Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan',
      category: LegalCategory.labor,
      summary:
          'Undang-undang induk ketenagakerjaan Indonesia. Sebagian pasal diubah oleh UU Cipta Kerja.',
      keyArticles: [
        'Pasal 79 — Periksa ketentuan cuti tahunan dan perubahan undang-undang',
        'Pasal 156 — Periksa perubahan serta Putusan MK 168/PUU-XXI/2023 mengenai batas minimum pesangon',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://jdih.kemenkeu.go.id/api/download/fulltext/2003/13TAHUN2003UU.htm',
    ),
    // Perdata
    LegalSource(
      id: 'kuhperdata-1238',
      // Awal berlakunya BW secara historis, bukan validasi pasal saat ini.
      effectiveFrom: '1848-05-01',
      title: 'KUHPerdata Pasal 1238',
      fullTitle:
          'Kitab Undang-Undang Hukum Perdata, Pasal 1238 tentang Somasi (Teguran Hukum Tertulis)',
      category: LegalCategory.civil,
      summary:
          'Periksa teguran dan isi perjanjian. Kelalaian juga dapat timbul setelah lewatnya waktu bila perikatan mengaturnya.',
      keyArticles: [
        'Pasal 1238 — Dasar somasi tertulis',
        'Pasal 1243 — Ganti rugi akibat kelalaian',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-perdata/download/dokumen',
    ),
    // ITE & Digital
    LegalSource(
      id: 'uu1-2024-ite',
      effectiveFrom: '2024-01-02',
      title: 'UU No. 1 Tahun 2024 (ITE)',
      fullTitle:
          'Undang-Undang Nomor 1 Tahun 2024 tentang Perubahan Kedua atas UU ITE',
      category: LegalCategory.digital,
      summary:
          'Mengatur informasi dan transaksi elektronik, termasuk pembuktian bukti digital dan penipuan online.',
      keyArticles: [
        'Pasal 5 — Kedudukan dokumen/informasi elektronik sebagai alat bukti',
        'Pasal 28 ayat (1) — Periksa informasi bohong atau menyesatkan dan kerugian materiil konsumen dalam transaksi elektronik',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://peraturan.go.id/files/uu-no-1-tahun-2024.pdf',
    ),
    // Bantuan Hukum
    LegalSource(
      id: 'uu16-2011-lbh',
      effectiveFrom: '2011-11-02',
      title: 'UU No. 16 Tahun 2011 (Bantuan Hukum)',
      fullTitle:
          'Undang-Undang Nomor 16 Tahun 2011 tentang Bantuan Hukum',
      category: LegalCategory.access,
      summary:
          'Menjamin hak warga negara tidak mampu untuk mendapatkan bantuan hukum cuma-cuma dari LBH terakreditasi.',
      keyArticles: [
        'Pasal 1 — Definisi bantuan hukum',
        'Pasal 4 dan 5 — Ruang lingkup dan penerima bantuan hukum',
        'Pasal 12 — Hak penerima bantuan hukum',
        'Pasal 14 — Syarat permohonan',
      ],
      verifiedDate: null,
      isActive: null,
      url: 'https://peraturan.bpk.go.id/Details/39234/uu-no-16-tahun-2011',
    ),
  ];

  /// Cari sumber hukum berdasarkan kategori
  static List<LegalSource> byCategory(LegalCategory category) {
    return sources.where((s) => s.category == category).toList();
  }

  /// Cari sumber hukum berdasarkan ID
  static LegalSource? byId(String id) {
    try {
      return sources.firstWhere((s) => s.id == id);
    } catch (_) {
      return null;
    }
  }
}

enum LegalCategory {
  labor('Ketenagakerjaan'),
  civil('Perdata'),
  digital('Digital & ITE'),
  criminal('Pidana'),
  access('Akses Hukum');

  final String label;
  const LegalCategory(this.label);
}

class LegalSource {
  final String id;
  final String title;
  final String fullTitle;
  final LegalCategory category;
  final String summary;
  final List<String> keyArticles;
  // Publication and enactment dates cannot establish a review date.
  final String? verifiedDate;
  final String? effectiveFrom;
  final String reviewStatus;
  static const String corpusVersion = '2026-12-review.7';
  String? get lastReviewedAt => verifiedDate;
  final bool? isActive;
  final String url;

  const LegalSource({
    required this.id,
    required this.title,
    required this.fullTitle,
    required this.category,
    required this.summary,
    required this.keyArticles,
    required this.verifiedDate,
    this.effectiveFrom,
    this.reviewStatus = 'needs_review',
    required this.isActive,
    required this.url,
  });
}
