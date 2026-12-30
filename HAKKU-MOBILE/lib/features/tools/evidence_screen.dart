import 'dart:io';
import 'package:confetti/confetti.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/constants/app_colors.dart';
import '../../core/services/media_service.dart';
import '../../core/services/pdf_service.dart';
import '../../core/storage/local_storage.dart';
import '../../domain/document/document_templates.dart';
import '../../domain/evidence/evidence_models.dart';
import '../../domain/evidence/evidence_evaluator.dart';
import '../../domain/intake/intake_engine.dart';

class EvidenceScreen extends StatefulWidget {
  final String? initialCaseCode;
  const EvidenceScreen({super.key, this.initialCaseCode});

  @override
  State<EvidenceScreen> createState() => _EvidenceScreenState();
}

class _EvidenceScreenState extends State<EvidenceScreen> {
  // Matriks bukti yang dipilih (default kosong — tidak terisi otomatis)
  bool _hasWritten = false;
  bool _hasDigital = false;
  bool _hasFinancial = false;
  bool _hasWitness = false;

  List<LocalCaseRecord> _savedCases = [];
  String? _selectedCaseCode;
  String _selectedCategoryCode = 'labor';

  final List<XFile> _attachedFiles = [];
  final List<Map<String, String>> _chronologyEvents = [];
  final TextEditingController _eventDateCtrl = TextEditingController();
  final TextEditingController _eventDescCtrl = TextEditingController();
  late final ConfettiController _confettiController;
  int _previousScore = 0;

  @override
  void initState() {
    super.initState();
    _confettiController = ConfettiController(duration: const Duration(seconds: 2));
    _savedCases = LocalStorage.getAllCases();
    if (widget.initialCaseCode != null) {
      final matched = _savedCases.where((c) => c.caseCode == widget.initialCaseCode);
      if (matched.isNotEmpty) {
        _selectedCaseCode = matched.first.caseCode;
        _selectedCategoryCode = matched.first.category;
      }
    } else if (_savedCases.isNotEmpty) {
      _selectedCaseCode = _savedCases.first.caseCode;
      _selectedCategoryCode = _savedCases.first.category;
    }
    _previousScore = _getResult().score;
  }

  Map<String, String> _getCategoryGuidance() {
    switch (_selectedCategoryCode) {
      case 'criminal_safety':
        return {
          'basis': 'Periksa tahap perkara pada 2 Januari 2026 sesuai Pasal 361 UU 20/2025 sebelum menggunakan Pasal 235. Menurut Pasal 235 ayat (3)–(5), hakim menilai autentikasi dan cara perolehan bukti. Simpan berkas asli dan riwayat perolehannya.',
          'writtenTitle': 'Visum et Repertum & Laporan Polisi (STTLP)',
          'writtenSub': 'Surat keterangan medis visum, surat laporan SPKT, bukti identitas korban',
          'digitalTitle': 'Rekaman CCTV, Chat Ancaman, & Lokasi Terakhir',
          'digitalSub': 'Rekaman video/CCTV, tangkapan layar ancaman, foto ciri pelaku/kendaraan',
          'finTitle': 'Bukti Kerugian / Tebusan / Biaya Medis',
          'finSub': 'Kuitansi perawatan rumah sakit atau bukti transfer terkait tindak pidana',
          'witnessTitle': 'Keterangan Saksi Mata di Lokasi',
          'witnessSub': 'Saksi yang melihat kejadian penculikan/kekerasan atau mendengar langsung',
        };
      case 'digital_scam':
        return {
          'basis': 'Pasal 5 dan 6 UU ITE sebagaimana diubah dengan UU 1/2024. Periksa keaslian, akses dan keutuhan dokumen. Penilaian unsur pidana terpisah.',
          'writtenTitle': 'Kronologi Tertulis & Tanda Terima Laporan',
          'writtenSub': 'Ringkasan kronologi kejadian, laporan platform/bank, atau STTLP',
          'digitalTitle': 'Screenshot Chat, Profil Pelaku & Nomor HP',
          'digitalSub': 'Bukti percakapan WhatsApp/DM, tautan toko, dan nomor rekening terduga',
          'finTitle': 'Bukti Transfer & Mutasi Rekening Bank',
          'finSub': 'Resi m-Banking/ATM dan rekening koran yang memuat nomor rekening tujuan',
          'witnessTitle': 'Saksi Transaksi / Korban Lain',
          'witnessSub': 'Pihak yang mengetahui transaksi atau sesama korban penipuan serupa',
        };
      case 'tenancy_contract':
        return {
          'basis': 'Pasal 1548–1580 & Pasal 1866 KUHPerdata.',
          'writtenTitle': 'Perjanjian Sewa & Kuitansi Deposit',
          'writtenSub': 'Kontrak sewa kos/rumah tertulis dan bukti pembayaran uang jaminan',
          'digitalTitle': 'Chat Pemilik Properti & Foto Kondisi Unit',
          'digitalSub': 'Foto kondisi kamar saat masuk/keluar, chat penolakan pengembalian deposit',
          'finTitle': 'Bukti Transfer Sewa Bulanan / Deposit',
          'finSub': 'Mutasi rekening pembayaran sewa dan biaya utilitas selama menempati',
          'witnessTitle': 'Saksi Pengurus RT / Penghuni Lain',
          'witnessSub': 'Tetangga atau pengurus lingkungan yang mengetahui pengusiran/sengketa',
        };
      case 'property_land':
        return {
          'basis': 'UUPA No. 5/1960 & PP No. 24/1997 tentang Pendaftaran Tanah.',
          'writtenTitle': 'Sertifikat Tanah (SHM/HGB), AJB, atau PPJB',
          'writtenSub': 'Dokumen kepemilikan sah, PBB, dan surat ukur batas tanah BPN',
          'digitalTitle': 'Foto Patok Batas & Dokumentasi Penyerobotan',
          'digitalSub': 'Foto/video lokasi fisik lahan serta koordinat batas bidang tanah',
          'finTitle': 'Kuitansi Jual Beli & Bukti Bayar PBB',
          'finSub': 'Bukti pembayaran transaksi tanah/developer dan pelunasan pajak bumi',
          'witnessTitle': 'Saksi Batas Tanah / Perangkat Kelurahan',
          'witnessSub': 'Tetangga berbatasan langsung atau pihak kelurahan/notaris yang tahu riwayat',
        };
      case 'family_inheritance':
        return {
          'basis': 'UU No. 1/1974 (Perkawinan), KHI, & KUHPerdata.',
          'writtenTitle': 'Buku Nikah, Akta Kelahiran, & Surat Keterangan Waris',
          'writtenSub': 'Dokumen catatan sipil, akta kematian pewaris, atau daftar harta bersama',
          'digitalTitle': 'Bukti Komunikasi / Pengakuan Tertulis',
          'digitalSub': 'Chat kesepakatan nafkah, pembagian waris, atau bukti penelantaran',
          'finTitle': 'Bukti Nafkah, Aset, & Rekening Bersama',
          'finSub': 'Slip transfer nafkah, bukti kepemilikan aset rumah/kendaraan bersama',
          'witnessTitle': 'Saksi Keluarga / Kerabat Dekat',
          'witnessSub': 'Anggota keluarga yang mengetahui kondisi rumah tangga atau silsilah ahli waris',
        };
      case 'labor':
      default:
        return {
          'basis': 'PP No. 35/2021, UU No. 2/2004 PPHI, & Pasal 1866 KUHPerdata.',
          'writtenTitle': 'Kontrak Kerja (PKWT/PKWTT) & Surat PHK',
          'writtenSub': 'Perjanjian kerja, surat pengangkatan, surat peringatan, atau surat PHK resmi',
          'digitalTitle': 'Chat HRD/Atasan, Email PHK & Absensi Digital',
          'digitalSub': 'Tangkapan layar WhatsApp/email pemutusan kerja dan bukti kehadiran kerja',
          'finTitle': 'Slip Gaji, Rekening Koran & Bukti BPJS',
          'finSub': 'Slip gaji 3 bulan terakhir, mutasi payroll, dan kartu kepesertaan BPJS TK',
          'witnessTitle': 'Keterangan Saksi Rekan Kerja',
          'witnessSub': 'Rekan kerja atau perwakilan serikat pekerja yang mengetahui kronologi PHK',
        };
    }
  }

  @override
  void dispose() {
    _confettiController.dispose();
    _eventDateCtrl.dispose();
    _eventDescCtrl.dispose();
    super.dispose();
  }

  Future<void> _exportEvidenceReportPdf() async {
    final g = _getCategoryGuidance();
    final res = _getResult();
    final evidenceLines = <String>[
      if (_hasWritten) '- [P-1] ${g['writtenTitle']} (${g['writtenSub']})',
      if (_hasDigital) '- [P-2] ${g['digitalTitle']} (${g['digitalSub']})',
      if (_hasFinancial) '- [P-3] ${g['finTitle']} (${g['finSub']})',
      if (_hasWitness) '- [P-4] ${g['witnessTitle']} (${g['witnessSub']})',
    ];
    final chronoLines = _chronologyEvents
        .asMap()
        .entries
        .map((e) => '${e.key + 1}. [${e.value['date']}] ${e.value['desc']}')
        .toList();

    final body = '''
MATRIKS BUKTI & KRONOLOGI PENGADUAN HUKUM
Kode Perkara: ${_selectedCaseCode ?? 'Mandiri'}
Dasar Hukum: ${g['basis']}
Skor Kesiapan Pembuktian: ${res.score}% (${res.label})

I. DAFTAR ALAT BUKTI TERHIMPUN
${evidenceLines.isEmpty ? '- Belum ada alat bukti yang ditandai.' : evidenceLines.join('\n')}
Jumlah Lampiran Media Digital: ${_attachedFiles.length} berkas

II. KRONOLOGI KEJADIAN
${chronoLines.isEmpty ? '- Belum ada catatan kronologi.' : chronoLines.join('\n')}

III. CATATAN KELENGKAPAN
${res.missingItems.isEmpty ? 'Seluruh unsur pembuktian utama telah terpenuhi.' : res.missingItems.map((m) => '- $m').join('\n')}
''';

    final now = DateTime.now();
    final dateFormatted = '${now.day}/${now.month}/${now.year}';
    final doc = GeneratedLegalDocument(
      type: LegalDocumentType.legalAidChronology,
      title: 'Matriks Bukti & Kronologi Hukum',
      legalBasis: g['basis']!,
      fullText: body.trim(),
      city: 'Indonesia',
      dateFormatted: dateFormatted,
      senderName: LocalStorage.getUserDisplayName() ?? 'Pengguna HAKKU',
      recipientName: 'Instansi / Lembaga Berwenang',
    );

    await LegalPdfService.generateAndShareDocument(
      document: doc,
      caseCode: _selectedCaseCode,
    );
  }

  EvidenceAuditResult _getResult() {
    final items = <EvidenceItem>[];
    if (_hasWritten) {
      items.add(const EvidenceItem(
        id: 'written_1',
        description: 'Dokumen Tertulis',
        type: EvidenceType.writtenDocument,
      ));
    }
    if (_hasDigital) {
      items.add(const EvidenceItem(
        id: 'digital_1',
        description: 'Bukti Elektronik',
        type: EvidenceType.digitalProof,
      ));
    }
    if (_hasFinancial) {
      items.add(const EvidenceItem(
        id: 'financial_1',
        description: 'Bukti Finansial',
        type: EvidenceType.financialProof,
      ));
    }
    if (_hasWitness) {
      items.add(const EvidenceItem(
        id: 'witness_1',
        description: 'Keterangan Saksi',
        type: EvidenceType.witnessStatement,
      ));
    }
    return StatutoryEvidenceEvaluator.evaluateReadiness(items);
  }

  void _checkAndCelebrateScore(int newScore) {
    if (newScore >= 75 && _previousScore < 75) {
      _confettiController.play();
      HapticFeedback.mediumImpact();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Berkas Anda telah memenuhi standar formil pelaporan.'),
          duration: Duration(seconds: 3),
          backgroundColor: HakkuColors.success,
        ),
      );
    }
    _previousScore = newScore;
  }

  Future<void> _takeCameraPhoto() async {
    HapticFeedback.lightImpact();
    final photo = await MediaService.takeEvidencePhoto();
    if (photo != null) {
      setState(() {
        _attachedFiles.add(photo);
        _hasWritten = true;
      });
      _checkAndCelebrateScore(_getResult().score);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Foto bukti fisik berhasil dilampirkan!')),
        );
      }
    }
  }

  Future<void> _pickGalleryMedia() async {
    HapticFeedback.lightImpact();
    final media = await MediaService.pickEvidenceFromGallery();
    if (media != null) {
      setState(() {
        _attachedFiles.add(media);
        _hasDigital = true;
      });
      _checkAndCelebrateScore(_getResult().score);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Screenshot / berkas bukti berhasil dilampirkan!')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _getResult();

    Color scoreColor;
    if (result.score >= 75) {
      scoreColor = HakkuColors.success;
    } else if (result.score >= 45) {
      scoreColor = HakkuColors.accent;
    } else {
      scoreColor = HakkuColors.danger;
    }

    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        title: const Text('Matriks Alat Bukti'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.canPop() ? context.pop() : context.go('/perangkat'),
        ),
      ),
      body: Stack(
        children: [
          ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Pemilih Konteks Kasus / Kategori Perkara
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: HakkuColors.cardSurface,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: HakkuColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Matriks Bukti untuk Kasus',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    if (_savedCases.isNotEmpty) ...[
                      DropdownButtonFormField<String>(
                        initialValue: _selectedCaseCode,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Pilih dari Kasus Saya',
                          contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                        items: _savedCases
                            .map((c) => DropdownMenuItem(
                                  value: c.caseCode,
                                  child: Text(
                                    '${c.caseCode} • ${c.categoryLabel}',
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ))
                            .toList(),
                        onChanged: (code) {
                          if (code == null) return;
                          final picked = _savedCases.firstWhere((c) => c.caseCode == code);
                          setState(() {
                            _selectedCaseCode = picked.caseCode;
                            _selectedCategoryCode = picked.category;
                          });
                        },
                      ),
                      const SizedBox(height: 10),
                    ],
                    DropdownButtonFormField<String>(
                      initialValue: DisputeCategory.values.any((d) => d.code == _selectedCategoryCode)
                          ? _selectedCategoryCode
                          : DisputeCategory.labor.code,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Ranah Hukum Indonesia',
                        contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      ),
                      items: DisputeCategory.values
                          .where((d) => d != DisputeCategory.other)
                          .map((d) => DropdownMenuItem(
                                value: d.code,
                                child: Text(d.label, overflow: TextOverflow.ellipsis),
                              ))
                          .toList(),
                      onChanged: (cat) {
                        if (cat == null) return;
                        setState(() => _selectedCategoryCode = cat);
                      },
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Banner Status Skor Kesiapan Interaktif
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: HakkuColors.cardSurface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: scoreColor.withValues(alpha: 0.4), width: 1.5),
                  boxShadow: [
                    BoxShadow(
                      color: scoreColor.withValues(alpha: 0.08),
                      blurRadius: 12,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Kekuatan Berkas Hukum',
                              style: TextStyle(
                                fontSize: 13,
                                color: HakkuColors.textMuted,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              result.label,
                              style: TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.bold,
                                color: scoreColor,
                              ),
                            ),
                          ],
                        ),
                        // Animated Score Badge
                        TweenAnimationBuilder<double>(
                          key: ValueKey(result.score),
                          tween: Tween<double>(begin: 0, end: result.score.toDouble()),
                          duration: const Duration(milliseconds: 500),
                          curve: Curves.easeOutCubic,
                          builder: (context, val, child) {
                            return Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 8,
                              ),
                              decoration: BoxDecoration(
                                color: scoreColor.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                '${val.round()}%',
                                style: TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  color: scoreColor,
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'Kelengkapan berkas dihitung dari dokumen tertulis (35), '
                      'bukti digital (25), bukti keuangan (25), dan saksi (15). '
                      'Periksa keaslian dan relevansinya bersama pendamping hukum.',
                      style: TextStyle(fontSize: 12),
                    ),
                    const SizedBox(height: 8),
                    // Animated Progress Bar
                    TweenAnimationBuilder<double>(
                      tween: Tween<double>(begin: 0, end: result.score / 100.0),
                      duration: const Duration(milliseconds: 550),
                      curve: Curves.easeOutCubic,
                      builder: (context, progressVal, child) {
                        return ClipRRect(
                          borderRadius: BorderRadius.circular(6),
                          child: LinearProgressIndicator(
                            value: progressVal,
                            minHeight: 10,
                            backgroundColor: HakkuColors.border.withValues(alpha: 0.5),
                            valueColor: AlwaysStoppedAnimation<Color>(scoreColor),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ).animate().fadeIn(duration: 250.ms),

              const SizedBox(height: 16),

              // Checklist Alat Bukti KUHAP & KUHPerdata 1866
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: HakkuColors.cardSurface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: HakkuColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Daftar Bukti yang Anda Miliki',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _getCategoryGuidance()['basis']!,
                      style: TextStyle(fontSize: 12, color: HakkuColors.textMuted),
                    ),
                    const SizedBox(height: 12),

                    _EvidenceCheckbox(
                      title: _getCategoryGuidance()['writtenTitle']!,
                      subtitle: _getCategoryGuidance()['writtenSub']!,
                      value: _hasWritten,
                      onChanged: (val) {
                        HapticFeedback.lightImpact();
                        setState(() => _hasWritten = val ?? false);
                        _checkAndCelebrateScore(_getResult().score);
                      },
                    ),
                    const Divider(),
                    _EvidenceCheckbox(
                      title: _getCategoryGuidance()['digitalTitle']!,
                      subtitle: _getCategoryGuidance()['digitalSub']!,
                      value: _hasDigital,
                      onChanged: (val) {
                        HapticFeedback.lightImpact();
                        setState(() => _hasDigital = val ?? false);
                        _checkAndCelebrateScore(_getResult().score);
                      },
                    ),
                    const Divider(),
                    _EvidenceCheckbox(
                      title: _getCategoryGuidance()['finTitle']!,
                      subtitle: _getCategoryGuidance()['finSub']!,
                      value: _hasFinancial,
                      onChanged: (val) {
                        HapticFeedback.lightImpact();
                        setState(() => _hasFinancial = val ?? false);
                        _checkAndCelebrateScore(_getResult().score);
                      },
                    ),
                    const Divider(),
                    _EvidenceCheckbox(
                      title: _getCategoryGuidance()['witnessTitle']!,
                      subtitle: _getCategoryGuidance()['witnessSub']!,
                      value: _hasWitness,
                      onChanged: (val) {
                        HapticFeedback.lightImpact();
                        setState(() => _hasWitness = val ?? false);
                        _checkAndCelebrateScore(_getResult().score);
                      },
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 16),

              // Integrasi Kamera & Galeri (Native Hardware)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: HakkuColors.cardSurface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: HakkuColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Lampiran Bukti Nyata',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Foto dokumen fisik atau unggah screenshot percakapan dari perangkat ini.',
                      style: TextStyle(fontSize: 12, color: HakkuColors.textMuted),
                    ),
                    const SizedBox(height: 14),

                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _takeCameraPhoto,
                            icon: const Icon(Icons.camera_alt_outlined),
                            label: const Text('Foto Kamera'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _pickGalleryMedia,
                            icon: const Icon(Icons.photo_library_outlined),
                            label: const Text('Pilih Galeri'),
                          ),
                        ),
                      ],
                    ),

                    if (_attachedFiles.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      Text(
                        '${_attachedFiles.length} Berkas Bukti Terlampir:',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 80,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: _attachedFiles.length,
                          separatorBuilder: (_, __) => const SizedBox(width: 8),
                          itemBuilder: (context, idx) {
                            final file = _attachedFiles[idx];
                            return Stack(
                              children: [
                                Container(
                                  width: 80,
                                  height: 80,
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: HakkuColors.border),
                                    image: DecorationImage(
                                      image: FileImage(File(file.path)),
                                      fit: BoxFit.cover,
                                    ),
                                  ),
                                ),
                                Positioned(
                                  top: 2,
                                  right: 2,
                                  child: GestureDetector(
                                    onTap: () {
                                      HapticFeedback.lightImpact();
                                      setState(() => _attachedFiles.removeAt(idx));
                                    },
                                    child: Container(
                                      padding: const EdgeInsets.all(2),
                                      decoration: const BoxDecoration(
                                        color: Colors.black54,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Icon(
                                        Icons.close,
                                        color: Colors.white,
                                        size: 14,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            );
                          },
                        ),
                      ),
                    ],
                  ],
                ),
              ),

              const SizedBox(height: 16),

              // Kronologi Kejadian & Ekspor PDF Laporan Pengaduan (paritas Web /bukti)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: HakkuColors.cardSurface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: HakkuColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Kronologi Kejadian',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Susun urutan tanggal peristiwa untuk melengkapi laporan resmi.',
                      style: TextStyle(fontSize: 12, color: HakkuColors.textMuted),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _eventDateCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Tanggal / Waktu',
                        hintText: 'Contoh: 5 Des 2026, 14.00 WIB',
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _eventDescCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Uraian Peristiwa',
                        hintText: 'Contoh: Menerima surat PHK sepihak melalui WhatsApp HRD',
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        onPressed: () {
                          final d = _eventDateCtrl.text.trim();
                          final desc = _eventDescCtrl.text.trim();
                          if (desc.isEmpty) return;
                          setState(() {
                            _chronologyEvents.add({
                              'date': d.isEmpty ? 'Tanpa tanggal' : d,
                              'desc': desc,
                            });
                            _eventDateCtrl.clear();
                            _eventDescCtrl.clear();
                          });
                        },
                        icon: const Icon(Icons.add, size: 18),
                        label: const Text('Tambah ke Kronologi'),
                      ),
                    ),
                    if (_chronologyEvents.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      ..._chronologyEvents.asMap().entries.map((entry) {
                        return ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          leading: CircleAvatar(
                            radius: 12,
                            backgroundColor: HakkuColors.primaryLight,
                            child: Text(
                              '${entry.key + 1}',
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: HakkuColors.primary,
                              ),
                            ),
                          ),
                          title: Text(
                            entry.value['date']!,
                            style: const TextStyle(
                                fontSize: 12, fontWeight: FontWeight.bold),
                          ),
                          subtitle: Text(
                            entry.value['desc']!,
                            style: const TextStyle(fontSize: 12),
                          ),
                          trailing: IconButton(
                            icon: const Icon(Icons.close, size: 16),
                            onPressed: () => setState(
                                () => _chronologyEvents.removeAt(entry.key)),
                          ),
                        );
                      }),
                    ],
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _exportEvidenceReportPdf,
                        icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                        label: const Text('Ekspor Laporan Matriks Bukti (PDF A4)'),
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 16),

              // Rekomendasi Kekurangan Bukti
              if (result.missingItems.isNotEmpty)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: HakkuColors.dangerLight,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: HakkuColors.danger.withValues(alpha: 0.3),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(
                            Icons.info_outline,
                            color: HakkuColors.danger,
                            size: 18,
                          ),
                          const SizedBox(width: 8),
                          const Text(
                            'Kekurangan Bukti Utama',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.bold,
                              color: HakkuColors.danger,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      ...result.missingItems.map(
                        (item) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 2),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('• ',
                                  style: TextStyle(color: HakkuColors.danger)),
                              Expanded(
                                child: Text(
                                  item,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: HakkuColors.danger.withValues(alpha: 0.9),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

              const SizedBox(height: 24),
            ],
          ),

          // Confetti Celebration Overlay
          Align(
            alignment: Alignment.topCenter,
            child: ConfettiWidget(
              confettiController: _confettiController,
              blastDirectionality: BlastDirectionality.explosive,
              shouldLoop: false,
              colors: const [
                HakkuColors.primary,
                HakkuColors.accent,
                HakkuColors.success,
                Colors.amber,
                Colors.lightBlue,
              ],
              numberOfParticles: 25,
              gravity: 0.2,
            ),
          ),
        ],
      ),
    );
  }
}

class _EvidenceCheckbox extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool?> onChanged;

  const _EvidenceCheckbox({
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: () => onChanged(!value),
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Checkbox(
              value: value,
              onChanged: onChanged,
              activeColor: HakkuColors.primary,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: TextStyle(
                      fontSize: 11,
                      color: HakkuColors.textMuted,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
