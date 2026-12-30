import '../intake/intake_engine.dart';
import '../../core/utils/formatters.dart';

/// 5 Jenis Draf Surat Formil Hukum Indonesia
enum LegalDocumentType {
  bipartiteRequest(
    'bipartite_request',
    'Surat Permohonan Perundingan Bipartit',
    'Permohonan musyawarah wajib antara pekerja dan pengusaha sebelum mediasi Disnaker (maks. 30 hari kerja).',
    'Pasal 3 & 6 UU No. 2 Tahun 2004 tentang PPHI',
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
    'Teguran tertulis dengan waktu tanggapan yang dipilih pengirim. Periksa ketentuan perjanjian.',
    'Pasal 1238 & 1243 KUHPerdata',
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
    'Pasal 4, 5 dan 14 UU 16/2011. Pemohon yang tidak mampu menyusun permohonan tertulis dapat mengajukan secara lisan.',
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
        ? '[Isi usulan tanggal dan jam pertemuan.]'
        : fields.proposedMeetingDate.trim();
    final facts = _formatFacts(
      factSummary,
      '[Tuliskan pokok perselisihan dan waktu kejadian.]',
    );

    final text = '''$city, $dateFormatted

Nomor    : 001/BIPARTIT-PPHI/$roman/$year
Lampiran : [Isi jumlah dan jenis lampiran, misalnya salinan bukti pendukung.]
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
1. Hubungan kerja Pemohon dengan $recipient adalah [isi status dan periode kerja].
2. Pokok perselisihan yang dimohonkan untuk dirundingkan adalah sebagai berikut.
$facts
3. Berdasarkan Pasal 3 ayat (1) dan (2) UU 2/2004, penyelesaian melalui musyawarah bipartit diupayakan paling lama 30 hari kerja sejak perundingan dimulai.
4. Hak yang dimohonkan dan dokumen pendukungnya adalah [isi sesuai perjanjian dan fakta perkara].

II. PERMOHONAN (PETITUM)
Berdasarkan uraian tersebut di atas, dengan iktikad baik Pemohon mengajukan permohonan resmi kepada Pimpinan $recipient untuk melaksanakan pertemuan Perundingan Bipartit pada:
Waktu Usulan : $meetingDate
Tempat       : Kantor $recipient atau tempat lain yang disepakati bersama
Agenda       : Musyawarah penyelesaian hak normatif pekerja dan pembuatan Risalah Perundingan Bipartit.
Setiap perundingan wajib dicatat dalam risalah yang ditandatangani para pihak sesuai Pasal 6 UU 2/2004. Cantumkan identitas dan alamat, waktu dan tempat, pokok perselisihan, pendapat para pihak, hasil serta tanggal dan tanda tangan.

Mohon konfirmasi jadwal perundingan. Jika perundingan ditolak atau gagal, Pemohon dapat mencatatkan perselisihan dengan melampirkan bukti upaya bipartit sesuai Pasal 4 UU 2/2004.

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
      '[Tuliskan pokok perselisihan dan bukti upaya bipartit.]',
    );

    final text = '''$city, $dateFormatted

Nomor    : 002/TRIPARTIT-PHI/$roman/$year
Lampiran : [Isi jumlah dan jenis lampiran, misalnya Risalah Bipartit & Bukti Hubungan Kerja.]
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
1. Upaya bipartit menurut Pasal 3 UU 2/2004 dan hasilnya adalah [isi tanggal, tanggapan atau penolakan sesuai bukti].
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

Contoh bukti untuk dilampirkan bila tersedia, hapus yang tidak sesuai.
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
      '[Uraikan kewajiban, tanggal dan bukti yang mendasari teguran.]',
    );

    final text = '''$city, $dateFormatted

Nomor    : 003/SOMASI-I/$roman/$year
Lampiran : [Isi jumlah dan jenis lampiran, misalnya salinan bukti transaksi / perjanjian.]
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

Dengan ini menyampaikan TEGURAN HUKUM (SOMASI / INGEBREKESTELLING) secara resmi kepada Saudara/i $recipient mengenai kewajiban yang menurut kami belum dipenuhi dengan uraian sebagai berikut:

I. DUDUK PERKARA (POSITA)
$facts

II. DASAR HUKUM
1. Pasal 1238 Kitab Undang-Undang Hukum Perdata (KUHPerdata) tentang pernyataan lalai (somasi) terhadap debitur/pihak yang tidak memenuhi kewajibannya;
2. Pasal 1243 KUHPerdata tentang kewajiban penggantian biaya, kerugian, dan bunga akibat tidak dipenuhinya suatu perikatan.

III. TUNTUTAN DAN TENGGAT WAKTU (PETITUM)
Berdasarkan uraian di atas, kami menuntut agar Saudara/i $recipient segera memenuhi kewajiban hukum / mengembalikan hak kami secara penuh selambat-lambatnya dalam waktu $deadline hari kalender terhitung sejak tanggal diterimanya surat Somasi ini.

Apabila ada perbedaan pendapat, kami meminta tanggapan tertulis beserta dokumen pendukung untuk membahas penyelesaiannya.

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
      '[Uraikan masalah transaksi dan kerugian yang dialami.]',
    );

    final text = '''$city, $dateFormatted

Nomor    : 004/PENGADUAN-BPSK/$roman/$year
Lampiran : [Isi jumlah dan jenis lampiran, misalnya bukti pembelian, kuitansi, & korespondensi.]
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
1. Rincian transaksi dengan Teradu adalah [isi tanggal, barang atau jasa dan bukti transaksi].
2. Pengadu memohon pemeriksaan atas fakta berikut.
$facts
3. Mohon periksa hak serta kewajiban para pihak menurut Pasal 4 dan 7 UU 8/1999 dan, bila terdapat klausul baku, relevansi Pasal 18.

II. PERMOHONAN PENYELESAIAN
Berdasarkan Pasal 45 dan 52 UU 8/1999, Pengadu memohon agar BPSK Kota/Kabupaten $city memeriksa kewenangannya dan memfasilitasi penyelesaian sesuai pilihan sukarela para pihak. Penyelesaian yang dimohon adalah [isi permintaan dan dasar perhitungannya].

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
Lampiran : [Isi jumlah dan jenis lampiran, misalnya fotokopi identitas & bukti perkara.]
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
Saya memohon pemeriksaan kelengkapan permohonan sesuai Pasal 14 UU 16/2011. Dokumen perkara dan keterangan tidak mampu yang disertakan adalah [daftar dokumen yang benar-benar dilampirkan].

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
