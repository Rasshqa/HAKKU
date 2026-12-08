import '../intake/intake_engine.dart';
import '../../core/utils/formatters.dart';

/// 5 Jenis Draf Surat Formil Hukum Indonesia (100% Tata Naskah Hukum RI)
enum LegalDocumentType {
  bipartiteRequest(
    'bipartite_request',
    'Surat Permohonan Perundingan Bipartit',
    'Permohonan musyawarah wajib antara pekerja dan pengusaha sebelum mediasi Disnaker (maks. 30 hari kerja).',
    'Pasal 3 & 6 UU No. 2 Tahun 2004 tentang PPHI jo. PP No. 35/2021',
    'Perselisihan hak upah, PHK sepihak, pesangon, kompensasi PKWT',
  ),
  disnakerTripartite(
    'disnaker_tripartite',
    'Permohonan Pencatatan & Mediasi Tripartit Disnaker',
    'Diajukan ke Dinas Tenaga Kerja apabila perundingan Bipartit gagal atau perusahaan menolak berunding dalam 30 hari kerja.',
    'Pasal 4 ayat (1) UU No. 2 Tahun 2004 tentang PPHI',
    'Eskalasi perselisihan hubungan industrial ke Mediator Disnaker',
  ),
  somasiWarning(
    'somasi_warning',
    'Surat Somasi / Teguran Hukum (Ingebrekestelling)',
    'Teguran hukum tertulis resmi dengan tenggat waktu konkret sebagai syarat pembuktian wanprestasi sebelum gugatan perdata atau laporan pidana.',
    'Pasal 1238 & 1243 KUHPerdata jo. Pasal 492 KUHP Baru (UU No. 1/2023)',
    'Wanprestasi kontrak, deposit sewa tertahan, penipuan transaksi, utang-piutang',
  ),
  bpskComplaint(
    'bpsk_complaint',
    'Surat Pengaduan Sengketa Konsumen (BPSK)',
    'Permohonan penyelesaian sengketa konsumen di luar pengadilan melalui Mediasi, Konsiliasi, atau Arbitrase BPSK.',
    'Pasal 4, 7, 45 & 52 UU No. 8 Tahun 1999 tentang Perlindungan Konsumen',
    'Barang/jasa cacat, penolakan refund, klausul baku merugikan konsumen',
  ),
  legalAidChronology(
    'legal_aid_chronology',
    'Permohonan Bantuan Hukum & Kronologi Perkara (LBH/Posbankum)',
    'Surat permohonan resmi disertai kronologi fakta dan daftar alat bukti untuk advokat Posbankum Pengadilan atau LBH terakreditasi.',
    'Pasal 4 & 14 UU No. 16 Tahun 2011 tentang Bantuan Hukum',
    'Semua jenis perkara pidana/perdata untuk pendampingan advokat pro bono',
  );

  final String code;
  final String title;
  final String description;
  final String legalBasis;
  final String recommendedFor;

  const LegalDocumentType(
    this.code,
    this.title,
    this.description,
    this.legalBasis,
    this.recommendedFor,
  );
}

/// Data input untuk menghasilkan surat formil sesuai Tata Naskah Hukum RI
class DocumentCustomFields {
  final String senderName;
  final String senderNik;
  final String senderPhone;
  final String senderAddress;
  final String recipientName;
  final String recipientAddress;
  final String recipientRoleOrTitle;
  final String letterCity;
  final int responseDeadlineDays;
  final String proposedMeetingDate;

  const DocumentCustomFields({
    this.senderName = '',
    this.senderNik = '',
    this.senderPhone = '',
    this.senderAddress = '',
    this.recipientName = '',
    this.recipientAddress = '',
    this.recipientRoleOrTitle = '',
    this.letterCity = 'Jakarta',
    this.responseDeadlineDays = 7,
    this.proposedMeetingDate = '',
  });
}

/// Hasil naskah dokumen resmi yang dihasilkan
class GeneratedLegalDocument {
  final LegalDocumentType type;
  final String title;
  final String legalBasis;
  final String fullText;
  final String city;
  final String dateFormatted;
  final String senderName;
  final String recipientName;

  const GeneratedLegalDocument({
    required this.type,
    required this.title,
    required this.legalBasis,
    required this.fullText,
    required this.city,
    required this.dateFormatted,
    required this.senderName,
    required this.recipientName,
  });
}

/// Engine generator dokumen hukum Indonesia baku (EYD V & Praktik Beracara RI)
class DocumentTemplateEngine {
  DocumentTemplateEngine._();

  static String _romanMonth(int month) {
    const romans = [
      'I', 'II', 'III', 'IV', 'V', 'VI',
      'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ];
    return romans[(month - 1).clamp(0, 11)];
  }

  static GeneratedLegalDocument generate({
    required LegalDocumentType type,
    required CaseFactSummary factSummary,
    required DocumentCustomFields fields,
    DateTime? currentDate,
  }) {
    final now = currentDate ?? DateTime.now();
    final dateFormatted = HakkuFormatters.formatIndonesianDate(now);
    final city =
        fields.letterCity.trim().isEmpty ? 'Jakarta' : fields.letterCity.trim();
    final roman = _romanMonth(now.month);

    switch (type) {
      case LegalDocumentType.bipartiteRequest:
        return _generateBipartite(
            factSummary, fields, city, dateFormatted, roman, now.year);
      case LegalDocumentType.disnakerTripartite:
        return _generateDisnakerTripartite(
            factSummary, fields, city, dateFormatted, roman, now.year);
      case LegalDocumentType.somasiWarning:
        return _generateSomasi(
            factSummary, fields, city, dateFormatted, roman, now.year);
      case LegalDocumentType.bpskComplaint:
        return _generateBpsk(
            factSummary, fields, city, dateFormatted, roman, now.year);
      case LegalDocumentType.legalAidChronology:
        return _generateLegalAid(
            factSummary, fields, city, dateFormatted, roman, now.year);
    }
  }

  static String _formatFacts(CaseFactSummary factSummary, String fallback) {
    if (factSummary.knownFacts.isEmpty) {
      return '1. $fallback';
    }
    return factSummary.knownFacts
        .asMap()
        .entries
        .map((e) => '${e.key + 1}. ${e.value}')
        .join('\n');
  }

  static GeneratedLegalDocument _generateBipartite(
    CaseFactSummary factSummary,
    DocumentCustomFields fields,
    String city,
    String dateFormatted,
    String roman,
    int year,
  ) {
    final sender = fields.senderName.trim().isEmpty
        ? '[Nama Lengkap Pekerja]'
        : fields.senderName.trim();
    final nik = fields.senderNik.trim().isEmpty
        ? '[Nomor Induk Kependudukan / KTP]'
        : fields.senderNik.trim();
    final role = fields.recipientRoleOrTitle.trim().isEmpty
        ? 'Pekerja / Karyawan'
        : fields.recipientRoleOrTitle.trim();
    final phone = fields.senderPhone.trim().isEmpty
        ? '[Nomor Telepon / WhatsApp Aktif]'
        : fields.senderPhone.trim();
    final senderAddr = fields.senderAddress.trim().isEmpty
        ? '[Alamat Domisili Sesuai KTP]'
        : fields.senderAddress.trim();
    final recipient = fields.recipientName.trim().isEmpty
        ? '[Nama Perusahaan / Pengusaha]'
        : fields.recipientName.trim();
    final recipientAddr = fields.recipientAddress.trim().isEmpty
        ? '[Alamat Resmi Perusahaan]'
        : fields.recipientAddress.trim();
    final meetingDate = fields.proposedMeetingDate.trim().isEmpty
        ? '7 (tujuh) hari kerja sejak surat ini diterima'
        : fields.proposedMeetingDate.trim();
    final facts = _formatFacts(
      factSummary,
      'Terjadi perselisihan hak normatif ketenagakerjaan antara Pemohon dan Perusahaan.',
    );

    final text = '''$city, $dateFormatted

Nomor    : 001/BIPARTIT-PPHI/$roman/$year
Lampiran : 1 (satu) berkas salinan bukti pendukung
Perihal  : Permohonan Perundingan Bipartit Penyelesaian Perselisihan Hubungan Industrial

Yth.
Pimpinan / Direksi $recipient
$recipientAddr
di Tempat

Dengan hormat,

Yang bertanda tangan di bawah ini:
Nama Lengkap        : $sender
NIK (KTP)           : $nik
Jabatan / Bagian    : $role
Alamat Domisili     : $senderAddr
Nomor Kontak        : $phone

Selanjutnya disebut sebagai "PIHAK PEKERJA / PEMOHON".

I. DUDUK PERKARA DAN DASAR HUKUM (POSITA)
1. Bahwa Pemohon memiliki hubungan kerja yang sah dengan $recipient.
2. Bahwa telah timbul perselisihan hak normatif ketenagakerjaan dengan uraian fakta sebagai berikut:
$facts
3. Bahwa berdasarkan Pasal 3 ayat (1) Undang-Undang Nomor 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial (UU PPHI), setiap perselisihan hubungan industrial wajib diupayakan penyelesaiannya terlebih dahulu melalui perundingan bipartit secara musyawarah untuk mencapai mufakat dalam jangka waktu paling lama 30 (tiga puluh) hari kerja.
4. Bahwa berdasarkan Undang-Undang Nomor 13 Tahun 2003 jo. Undang-Undang Nomor 6 Tahun 2023 tentang Cipta Kerja, Peraturan Pemerintah Nomor 35 Tahun 2021, serta Peraturan Pemerintah Nomor 36 Tahun 2021 jo. PP Nomor 51 Tahun 2023, hak-hak normatif pekerja merupakan kewajiban hukum yang wajib dipenuhi oleh Pengusaha.

II. PERMOHONAN (PETITUM)
Berdasarkan uraian tersebut di atas, dengan iktikad baik Pemohon mengajukan permohonan resmi kepada Pimpinan $recipient untuk melaksanakan pertemuan Perundingan Bipartit pada:
Waktu Usulan : $meetingDate
Tempat       : Kantor $recipient atau tempat lain yang disepakati bersama
Agenda       : Musyawarah penyelesaian hak normatif pekerja dan pembuatan Risalah Perundingan Bipartit (Pasal 6 UU No. 2 Tahun 2004).

Apabila dalam jangka waktu 7 (tujuh) hari kerja sejak surat ini diterima tidak terdapat tanggapan tertulis atau pihak Perusahaan menolak berunding, maka Pemohon akan mencatatkan perselisihan ini ke Dinas Tenaga Kerja setempat untuk proses Mediasi Tripartit sebagaimana diatur dalam Pasal 4 UU No. 2 Tahun 2004.

Demikian surat permohonan ini disampaikan. Atas perhatian dan kerja sama yang baik, diucapkan terima kasih.

Hormat saya,
Pemohon,


[Meterai Rp 10.000]


$sender

Tembusan:
1. Kepala Dinas Tenaga Kerja Kabupaten/Kota setempat (sebagai laporan awal);
2. Arsip.''';

    return GeneratedLegalDocument(
      type: LegalDocumentType.bipartiteRequest,
      title: LegalDocumentType.bipartiteRequest.title,
      legalBasis: LegalDocumentType.bipartiteRequest.legalBasis,
      fullText: text,
      city: city,
      dateFormatted: dateFormatted,
      senderName: sender,
      recipientName: recipient,
    );
  }

  static GeneratedLegalDocument _generateDisnakerTripartite(
    CaseFactSummary factSummary,
    DocumentCustomFields fields,
    String city,
    String dateFormatted,
    String roman,
    int year,
  ) {
    final sender = fields.senderName.trim().isEmpty
        ? '[Nama Lengkap Pekerja]'
        : fields.senderName.trim();
    final nik = fields.senderNik.trim().isEmpty
        ? '[Nomor Induk Kependudukan / KTP]'
        : fields.senderNik.trim();
    final phone = fields.senderPhone.trim().isEmpty
        ? '[Nomor Telepon / WhatsApp Aktif]'
        : fields.senderPhone.trim();
    final senderAddr = fields.senderAddress.trim().isEmpty
        ? '[Alamat Domisili Sesuai KTP]'
        : fields.senderAddress.trim();
    final recipient = fields.recipientName.trim().isEmpty
        ? '[Nama Perusahaan Termohon]'
        : fields.recipientName.trim();
    final recipientAddr = fields.recipientAddress.trim().isEmpty
        ? '[Alamat Resmi Perusahaan Termohon]'
        : fields.recipientAddress.trim();
    final facts = _formatFacts(
      factSummary,
      'Perundingan bipartit tidak mencapai kesepakatan atau tidak ditanggapi oleh Perusahaan.',
    );

    final text = '''$city, $dateFormatted

Nomor    : 002/TRIPARTIT-PHI/$roman/$year
Lampiran : 1 (satu) bundel Risalah Bipartit & Bukti Hubungan Kerja
Perihal  : Permohonan Pencatatan Perselisihan Hubungan Industrial dan Mediasi Tripartit

Yth.
Kepala Dinas Tenaga Kerja (Bidang Hubungan Industrial)
Kota / Kabupaten $city
di Tempat

Dengan hormat,

Yang bertanda tangan di bawah ini:
Nama Lengkap        : $sender
NIK (KTP)           : $nik
Alamat Domisili     : $senderAddr
Nomor Kontak        : $phone

Selanjutnya disebut sebagai "PEMOHON / PIHAK PEKERJA", dengan ini mengajukan Permohonan Pencatatan Perselisihan Hubungan Industrial dan Mediasi Tripartit terhadap:

Nama Perusahaan     : $recipient
Alamat Perusahaan   : $recipientAddr

Selanjutnya disebut sebagai "TERMOHON / PIHAK PENGUSAHA".

I. DUDUK PERKARA DAN DASAR HUKUM (POSITA)
1. Bahwa Pemohon telah mengupayakan penyelesaian secara musyawarah melalui Perundingan Bipartit sesuai ketentuan Pasal 3 Undang-Undang Nomor 2 Tahun 2004 tentang PPHI, namun upaya tersebut gagal mencapai mufakat / tidak memperoleh tanggapan dari Termohon.
2. Bahwa pokok perselisihan hak / PHK adalah sebagai berikut:
$facts
3. Bahwa sesuai Pasal 4 ayat (1) dan ayat (2) UU Nomor 2 Tahun 2004, apabila perundingan bipartit gagal, maka salah satu atau kedua belah pihak mencatatkan perselisihannya kepada instansi yang bertanggung jawab di bidang ketenagakerjaan setempat dengan melampirkan bukti upaya bipartit.

II. PERMOHONAN (PETITUM)
Berdasarkan hal-hal tersebut di atas, Pemohon memohon kepada Kepala Dinas Tenaga Kerja Kota/Kabupaten $city cq. Mediator Hubungan Industrial agar berkenan:
1. Mencatat perselisihan hubungan industrial antara Pemohon dan Termohon;
2. Memanggil para pihak secara patut untuk melaksanakan Mediasi Tripartit;
3. Mengeluarkan Anjuran Tertulis yang adil sesuai ketentuan UU No. 13 Tahun 2003 jo. UU No. 6 Tahun 2023 dan PP No. 35 Tahun 2021 apabila tidak tercapai kesepakatan bersama.

Demikian permohonan ini disampaikan dengan sebenar-benarnya. Atas perhatian dan bantuannya, diucapkan terima kasih.

Hormat saya,
Pemohon,


[Meterai Rp 10.000]


$sender

Lampiran Daftar Bukti:
1. Fotokopi KTP Pemohon;
2. Salinan Perjanjian Kerja / Slip Gaji / Bukti Mutasi Upah;
3. Surat Permohonan Bipartit dan Tanda Terima / Risalah Bipartit.''';

    return GeneratedLegalDocument(
      type: LegalDocumentType.disnakerTripartite,
      title: LegalDocumentType.disnakerTripartite.title,
      legalBasis: LegalDocumentType.disnakerTripartite.legalBasis,
      fullText: text,
      city: city,
      dateFormatted: dateFormatted,
      senderName: sender,
      recipientName: recipient,
    );
  }

  static GeneratedLegalDocument _generateSomasi(
    CaseFactSummary factSummary,
    DocumentCustomFields fields,
    String city,
    String dateFormatted,
    String roman,
    int year,
  ) {
    final sender = fields.senderName.trim().isEmpty
        ? '[Nama Lengkap Pengirim]'
        : fields.senderName.trim();
    final nik = fields.senderNik.trim().isEmpty
        ? '[Nomor Induk Kependudukan / KTP]'
        : fields.senderNik.trim();
    final phone = fields.senderPhone.trim().isEmpty
        ? '[Nomor Telepon / WhatsApp Aktif]'
        : fields.senderPhone.trim();
    final senderAddr = fields.senderAddress.trim().isEmpty
        ? '[Alamat Domisili Sesuai KTP]'
        : fields.senderAddress.trim();
    final recipient = fields.recipientName.trim().isEmpty
        ? '[Nama Lengkap / Badan Usaha Pihak Lawan]'
        : fields.recipientName.trim();
    final recipientAddr = fields.recipientAddress.trim().isEmpty
        ? '[Alamat Lengkap Pihak Lawan]'
        : fields.recipientAddress.trim();
    final deadline = fields.responseDeadlineDays.clamp(3, 30);
    final facts = _formatFacts(
      factSummary,
      'Pihak Termohon belum memenuhi kewajiban hukum / prestasi yang telah diperjanjikan.',
    );

    final text = '''$city, $dateFormatted

Nomor    : 003/SOMASI-I/$roman/$year
Lampiran : 1 (satu) berkas salinan bukti transaksi / perjanjian
Perihal  : SOMASI I (TEGURAN HUKUM PERTAMA DAN TERAKHIR)

Yth.
$recipient
$recipientAddr
di Tempat

Dengan hormat,

Yang bertanda tangan di bawah ini:
Nama Lengkap        : $sender
NIK (KTP)           : $nik
Alamat Domisili     : $senderAddr
Nomor Kontak        : $phone

Dengan ini menyampaikan TEGURAN HUKUM (SOMASI / INGEBREKESTELLING) secara resmi kepada Saudara/i $recipient atas dugaan Cidera Janji (Wanprestasi) dan/atau Perbuatan Melawan Hukum dengan uraian sebagai berikut:

I. DUDUK PERKARA (POSITA)
$facts

II. DASAR HUKUM
1. Pasal 1238 Kitab Undang-Undang Hukum Perdata (KUHPerdata) tentang pernyataan lalai (somasi) terhadap debitur/pihak yang tidak memenuhi kewajibannya;
2. Pasal 1243 KUHPerdata tentang kewajiban penggantian biaya, kerugian, dan bunga akibat tidak dipenuhinya suatu perikatan;
3. Pasal 1365 KUHPerdata tentang kewajiban mengganti kerugian akibat Perbuatan Melawan Hukum;
4. Apabila terdapat unsur tipu muslihat atau penguasaan barang/dana secara melawan hukum, hal tersebut juga dapat memenuhi unsur pidana sebagaimana diatur dalam Pasal 492 (Penipuan) dan/atau Pasal 486 (Penggelapan) Undang-Undang Nomor 1 Tahun 2023 tentang KUHP Baru serta UU Nomor 1 Tahun 2024 tentang Perubahan Kedua UU ITE.

III. TUNTUTAN DAN TENGGAT WAKTU (PETITUM)
Berdasarkan uraian di atas, kami menuntut agar Saudara/i $recipient segera memenuhi kewajiban hukum / mengembalikan hak kami secara penuh selambat-lambatnya dalam waktu $deadline (tujuh/sesuai angka) hari kalender terhitung sejak tanggal diterimanya surat Somasi ini.

Apabila hingga berakhirnya tenggat waktu tersebut Saudara/i tetap mengabaikan Somasi ini tanpa iktikad baik, maka kami berhak menempuh seluruh upaya hukum yang tersedia berdasarkan peraturan perundang-undangan Republik Indonesia, baik Gugatan Perdata ke Pengadilan Negeri maupun Laporan Pidana ke Kepolisian Negara Republik Indonesia, dengan segala biaya dan akibat hukum ditanggung sepenuhnya oleh Saudara/i.

Demikian surat Somasi ini disampaikan untuk menjadi perhatian serius dan dilaksanakan sebagaimana mestinya.

Hormat saya,
Pengirim Somasi,


[Meterai Rp 10.000]


$sender

Tembusan:
1. Lembaga Bantuan Hukum / Penasihat Hukum terkait (apabila diperlukan);
2. Arsip.''';

    return GeneratedLegalDocument(
      type: LegalDocumentType.somasiWarning,
      title: LegalDocumentType.somasiWarning.title,
      legalBasis: LegalDocumentType.somasiWarning.legalBasis,
      fullText: text,
      city: city,
      dateFormatted: dateFormatted,
      senderName: sender,
      recipientName: recipient,
    );
  }

  static GeneratedLegalDocument _generateBpsk(
    CaseFactSummary factSummary,
    DocumentCustomFields fields,
    String city,
    String dateFormatted,
    String roman,
    int year,
  ) {
    final sender = fields.senderName.trim().isEmpty
        ? '[Nama Lengkap Konsumen]'
        : fields.senderName.trim();
    final nik = fields.senderNik.trim().isEmpty
        ? '[Nomor Induk Kependudukan / KTP]'
        : fields.senderNik.trim();
    final phone = fields.senderPhone.trim().isEmpty
        ? '[Nomor Telepon / WhatsApp Aktif]'
        : fields.senderPhone.trim();
    final senderAddr = fields.senderAddress.trim().isEmpty
        ? '[Alamat Domisili Konsumen]'
        : fields.senderAddress.trim();
    final recipient = fields.recipientName.trim().isEmpty
        ? '[Nama Pelaku Usaha / Toko / Platform]'
        : fields.recipientName.trim();
    final recipientAddr = fields.recipientAddress.trim().isEmpty
        ? '[Alamat / Domisili Pelaku Usaha]'
        : fields.recipientAddress.trim();
    final facts = _formatFacts(
      factSummary,
      'Pelaku usaha tidak memenuhi hak konsumen atas barang/jasa yang diperjanjikan.',
    );

    final text = '''$city, $dateFormatted

Nomor    : 004/PENGADUAN-BPSK/$roman/$year
Lampiran : 1 (satu) berkas bukti pembelian, kuitansi, & korespondensi
Perihal  : Permohonan Penyelesaian Sengketa Konsumen

Yth.
Ketua Badan Penyelesaian Sengketa Konsumen (BPSK)
Kota / Kabupaten $city
di Tempat

Dengan hormat,

Yang bertanda tangan di bawah ini:
Nama Lengkap        : $sender
NIK (KTP)           : $nik
Alamat Domisili     : $senderAddr
Nomor Kontak        : $phone

Selanjutnya disebut sebagai "PENGADU / KONSUMEN", dengan ini mengajukan pengaduan sengketa konsumen terhadap:

Nama Pelaku Usaha   : $recipient
Alamat / Domisili   : $recipientAddr

Selanjutnya disebut sebagai "TERADU / PELAKU USAHA".

I. KRONOLOGI DAN DASAR HUKUM PENGADUAN
1. Bahwa Pengadu telah melakukan transaksi yang sah dengan Teradu.
2. Bahwa telah terjadi pelanggaran hak konsumen dengan fakta sebagai berikut:
$facts
3. Bahwa perbuatan Teradu melanggar Pasal 4 (Hak Konsumen), Pasal 7 (Kewajiban Pelaku Usaha), dan/atau Pasal 18 (Larangan Pencantuman Klausul Baku) Undang-Undang Nomor 8 Tahun 1999 tentang Perlindungan Konsumen.

II. PERMOHONAN PENYELESAIAN
Berdasarkan Pasal 45 dan Pasal 52 UU Nomor 8 Tahun 1999, Pengadu memohon kepada BPSK Kota/Kabupaten $city agar berkenan memfasilitasi penyelesaian sengketa melalui mekanisme Mediasi / Konsiliasi / Arbitrase dan mewajibkan Teradu untuk memberikan pengembalian dana (refund), penggantian barang/jasa yang setara, dan/atau ganti rugi sesuai kerugian nyata yang dialami Pengadu.

Demikian surat pengaduan ini dibuat dengan sebenar-benarnya. Atas perhatian dan tindak lanjutnya, diucapkan terima kasih.

Hormat saya,
Pengadu / Konsumen,


[Meterai Rp 10.000]


$sender''';

    return GeneratedLegalDocument(
      type: LegalDocumentType.bpskComplaint,
      title: LegalDocumentType.bpskComplaint.title,
      legalBasis: LegalDocumentType.bpskComplaint.legalBasis,
      fullText: text,
      city: city,
      dateFormatted: dateFormatted,
      senderName: sender,
      recipientName: recipient,
    );
  }

  static GeneratedLegalDocument _generateLegalAid(
    CaseFactSummary factSummary,
    DocumentCustomFields fields,
    String city,
    String dateFormatted,
    String roman,
    int year,
  ) {
    final sender = fields.senderName.trim().isEmpty
        ? '[Nama Lengkap Pemohon]'
        : fields.senderName.trim();
    final nik = fields.senderNik.trim().isEmpty
        ? '[Nomor Induk Kependudukan / KTP]'
        : fields.senderNik.trim();
    final phone = fields.senderPhone.trim().isEmpty
        ? '[Nomor Telepon / WhatsApp Aktif]'
        : fields.senderPhone.trim();
    final senderAddr = fields.senderAddress.trim().isEmpty
        ? '[Alamat Domisili Sesuai KTP]'
        : fields.senderAddress.trim();
    final recipient = fields.recipientName.trim().isEmpty
        ? '[Nama Pihak Lawan / Instansi Terkait]'
        : fields.recipientName.trim();
    final facts = _formatFacts(
      factSummary,
      'Pemohon membutuhkan pendampingan dan konsultasi hukum atas sengketa yang dialami.',
    );

    final text = '''$city, $dateFormatted

Nomor    : 005/PBH-LBH/$roman/$year
Lampiran : 1 (satu) berkas fotokopi identitas & bukti perkara
Perihal  : Permohonan Bantuan Hukum dan Lampiran Kronologi Perkara

Yth.
Ketua / Koordinator Lembaga Bantuan Hukum (LBH) / Posbakum Pengadilan
di $city

Dengan hormat,

Yang bertanda tangan di bawah ini:
Nama Lengkap        : $sender
NIK (KTP)           : $nik
Alamat Domisili     : $senderAddr
Nomor Kontak        : $phone

Berdasarkan Undang-Undang Nomor 16 Tahun 2011 tentang Bantuan Hukum, dengan ini saya mengajukan Permohonan Bantuan Hukum (konsultasi, pendampingan non-litigasi, dan/atau litigasi) terkait permasalahan hukum dengan pihak $recipient.

I. RINGKASAN KRONOLOGI PERKARA
Kategori Perkara : ${factSummary.category.label}
Uraian Singkat   : ${factSummary.originalStory}

II. FAKTA UTAMA YANG DAPAT DIBUKTIKAN
$facts

III. PERNYATAAN PEMOHON
Saya menyatakan bahwa seluruh keterangan yang saya sampaikan dalam kronologi ini adalah benar dan sesuai fakta yang saya alami tanpa rekayasa, serta saya bersedia menunjukkan bukti asli dan/atau Surat Keterangan Tidak Mampu (SKTM) apabila dipersyaratkan sesuai Pasal 14 UU No. 16 Tahun 2011.

Demikian permohonan bantuan hukum ini saya sampaikan. Besar harapan saya untuk memperoleh jadwal konsultasi dan pendampingan hukum. Terima kasih.

Hormat saya,
Pemohon Bantuan Hukum,



$sender''';

    return GeneratedLegalDocument(
      type: LegalDocumentType.legalAidChronology,
      title: LegalDocumentType.legalAidChronology.title,
      legalBasis: LegalDocumentType.legalAidChronology.legalBasis,
      fullText: text,
      city: city,
      dateFormatted: dateFormatted,
      senderName: sender,
      recipientName: recipient,
    );
  }
}
