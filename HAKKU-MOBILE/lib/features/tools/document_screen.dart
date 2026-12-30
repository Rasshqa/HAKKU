import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/services/pdf_service.dart';
import '../../domain/document/document_templates.dart';
import '../../domain/intake/intake_engine.dart';

class DocumentScreen extends StatefulWidget {
  final Map<String, dynamic>? prefill;
  const DocumentScreen({super.key, this.prefill});

  @override
  State<DocumentScreen> createState() => _DocumentScreenState();
}

class _DocumentScreenState extends State<DocumentScreen> {
  LegalDocumentType _selectedType = LegalDocumentType.bipartiteRequest;

  final TextEditingController _cityController = TextEditingController();
  final TextEditingController _senderNameController = TextEditingController();
  final TextEditingController _senderNikController = TextEditingController();
  final TextEditingController _senderPhoneController = TextEditingController();
  final TextEditingController _senderAddressController =
      TextEditingController();
  final TextEditingController _recipientNameController =
      TextEditingController();
  final TextEditingController _recipientAddressController =
      TextEditingController();
  final TextEditingController _fact1Controller = TextEditingController();
  final TextEditingController _fact2Controller = TextEditingController();

  int _responseDays = 7;
  bool _isGeneratingPdf = false;

  @override
  void initState() {
    super.initState();
    final p = widget.prefill;
    if (p != null) {
      final docTypeId = p['docType']?.toString();
      if (docTypeId != null) {
        for (final t in LegalDocumentType.values) {
          if (t.code == docTypeId) {
            _selectedType = t;
            break;
          }
        }
      }
      final recipient = p['recipient']?.toString().trim();
      if (recipient != null && recipient.isNotEmpty) {
        _recipientNameController.text = recipient;
      }
      final summary = p['summary']?.toString().trim();
      if (summary != null && summary.isNotEmpty) {
        _fact1Controller.text = summary;
      }
      final amount = p['amount']?.toString().trim();
      if (amount != null && amount.isNotEmpty) {
        _fact2Controller.text = 'Estimasi nilai tuntutan/hak: $amount';
      }
    }
  }

  @override
  void dispose() {
    _cityController.dispose();
    _senderNameController.dispose();
    _senderNikController.dispose();
    _senderPhoneController.dispose();
    _senderAddressController.dispose();
    _recipientNameController.dispose();
    _recipientAddressController.dispose();
    _fact1Controller.dispose();
    _fact2Controller.dispose();
    super.dispose();
  }

  GeneratedLegalDocument _getGeneratedDocument() {
    final knownFacts = <String>[];
    if (_fact1Controller.text.trim().isNotEmpty) {
      knownFacts.add(_fact1Controller.text.trim());
    }
    if (_fact2Controller.text.trim().isNotEmpty) {
      knownFacts.add(_fact2Controller.text.trim());
    }

    final factSummary = CaseFactSummary(
      category: switch (_selectedType) {
        LegalDocumentType.bipartiteRequest || LegalDocumentType.disnakerTripartite => DisputeCategory.labor,
        LegalDocumentType.bpskComplaint => DisputeCategory.consumerDispute,
        LegalDocumentType.somasiWarning => DisputeCategory.generalCivil,
        LegalDocumentType.legalAidChronology => DisputeCategory.other,
      },
      urgencyLevel: UrgencyLevel.normal,
      originalStory: knownFacts.join('\n'),
      knownFacts: knownFacts.isEmpty ? ['[Lengkapi kronologi dan bukti]'] : knownFacts,
      unknownFacts: [],
    );

    final fields = DocumentCustomFields(
      senderName: _senderNameController.text,
      senderNik: _senderNikController.text,
      senderPhone: _senderPhoneController.text,
      senderAddress: _senderAddressController.text,
      recipientName: _recipientNameController.text,
      recipientAddress: _recipientAddressController.text,
      letterCity: _cityController.text,
      responseDeadlineDays: _responseDays,
      proposedMeetingDate: '7 (tujuh) hari kerja setelah surat ini diterima',
    );

    return DocumentTemplateEngine.generate(
      type: _selectedType,
      factSummary: factSummary,
      fields: fields,
    );
  }

  Future<void> _sharePdf(GeneratedLegalDocument doc) async {
    setState(() => _isGeneratingPdf = true);
    try {
      await LegalPdfService.generateAndShareDocument(document: doc);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal membuat PDF: $e')),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isGeneratingPdf = false);
      }
    }
  }

  Future<void> _printDoc(GeneratedLegalDocument doc) async {
    try {
      await LegalPdfService.printDocument(document: doc);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal mencetak: $e')),
        );
      }
    }
  }

  void _showTemplatePicker() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: HakkuColors.border,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Pilih Jenis Surat',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, size: 20),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              ...LegalDocumentType.values.map((type) {
                final isSelected = type == _selectedType;
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(
                    color: isSelected
                        ? HakkuColors.primaryLight
                        : HakkuColors.background,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isSelected
                          ? HakkuColors.primary
                          : HakkuColors.border,
                      width: isSelected ? 1.5 : 1,
                    ),
                  ),
                  child: ListTile(
                    dense: true,
                    leading: Icon(
                      isSelected
                          ? Icons.check_circle
                          : Icons.description_outlined,
                      color: isSelected
                          ? HakkuColors.primary
                          : HakkuColors.textMuted,
                    ),
                    title: Text(
                      type.title,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: isSelected
                            ? HakkuColors.primary
                            : HakkuColors.textMain,
                      ),
                    ),
                    subtitle: Text(
                      type.legalBasis,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: HakkuColors.textMuted,
                      ),
                    ),
                    onTap: () {
                      HapticFeedback.lightImpact();
                      setState(() => _selectedType = type);
                      Navigator.pop(ctx);
                    },
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final doc = _getGeneratedDocument();

    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        title: const Text('Draf Surat Formil'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.canPop() ? context.pop() : context.go('/perangkat'),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.print_outlined),
            tooltip: 'Cetak Dokumen',
            onPressed: () => _printDoc(doc),
          ),
          IconButton(
            icon: const Icon(Icons.share_outlined),
            tooltip: 'Bagikan PDF',
            onPressed: _isGeneratingPdf ? null : () => _sharePdf(doc),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Selector Jenis Surat (Card + Modal Picker)
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: _showTemplatePicker,
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: HakkuColors.cardSurface,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: HakkuColors.primary, width: 1.5),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: HakkuColors.primary,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(
                      Icons.description_outlined,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Jenis Surat Dipilih',
                          style: TextStyle(
                            fontSize: 11,
                            color: HakkuColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _selectedType.title,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: HakkuColors.primary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _selectedType.legalBasis,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            color: HakkuColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.keyboard_arrow_down_rounded,
                      color: HakkuColors.primary),
                ],
              ),
            ),
          ),

          const SizedBox(height: 16),

          // Form Input Fields (Expandable)
          ExpansionTile(
            initiallyExpanded: false,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: HakkuColors.border),
            ),
            collapsedShape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: HakkuColors.border),
            ),
            backgroundColor: HakkuColors.cardSurface,
            collapsedBackgroundColor: HakkuColors.cardSurface,
            title: const Text(
              'Isi Data Surat',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
            ),
            childrenPadding: const EdgeInsets.all(16),
            children: [
              _buildField('Kota Surat', _cityController),
              const SizedBox(height: 10),
              _buildField('Nama Lengkap Anda', _senderNameController),
              const SizedBox(height: 10),
              _buildField('Nomor Kontak / WhatsApp', _senderPhoneController),
              const SizedBox(height: 10),
              _buildField('Alamat Domisili', _senderAddressController),
              const SizedBox(height: 10),
              _buildField('Nama Pihak Dituju / Perusahaan', _recipientNameController),
              const SizedBox(height: 10),
              _buildField('Alamat Pihak Dituju', _recipientAddressController),
              const SizedBox(height: 10),
              _buildField('Poin Fakta 1', _fact1Controller),
              const SizedBox(height: 10),
              _buildField('Poin Fakta 2', _fact2Controller),
              if (_selectedType == LegalDocumentType.somasiWarning)
                DropdownButtonFormField<int>(
                  initialValue: _responseDays,
                  decoration: const InputDecoration(
                    labelText: 'Waktu tanggapan pilihan pengirim',
                    helperText: 'Sesuaikan dengan perjanjian.',
                  ),
                  items: [
                    for (final days in [3, 7, 14])
                      DropdownMenuItem(value: days, child: Text('$days hari kalender')),
                  ],
                  onChanged: (value) {
                    if (value != null) setState(() => _responseDays = value);
                  },
                ),
            ],
          ),

          const SizedBox(height: 16),

          // Document Preview Header
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 4,
            children: [
              const Text(
                'Pratinjau Cetak (Kertas A4)',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
              ),
              TextButton.icon(
                onPressed: () {
                  HapticFeedback.lightImpact();
                  Clipboard.setData(ClipboardData(text: doc.fullText));
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Naskah surat disalin.'),
                      duration: Duration(seconds: 3),
                      showCloseIcon: true,
                    ),
                  );
                },
                icon: const Icon(Icons.copy, size: 16),
                label: const Text('Salin'),
              ),
            ],
          ),

          const SizedBox(height: 8),

          // Authentic A4 Print-Ratio Paper Preview (210 x 297 mm, pinch-to-zoom)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFE2E8F0),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Column(
              children: [
                const Padding(
                  padding: EdgeInsets.only(bottom: 8),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Format A4 (210 × 297 mm)',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                          color: HakkuColors.textMuted,
                        ),
                      ),
                      Text(
                        'Cubit layar untuk perbesar',
                        style: TextStyle(
                          fontSize: 10,
                          color: HakkuColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                InteractiveViewer(
                  minScale: 1.0,
                  maxScale: 3.0,
                  child: AspectRatio(
                    aspectRatio: 210 / 297,
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 22,
                        vertical: 26,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.14),
                            blurRadius: 12,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: SingleChildScrollView(
                        child: SelectableText(
                          doc.fullText,
                          style: const TextStyle(
                            fontFamily: 'serif',
                            fontSize: 8.8,
                            height: 1.55,
                            color: Colors.black,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ).animate().fadeIn(duration: 250.ms),

          const SizedBox(height: 20),

          // Export PDF Button
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton.icon(
              onPressed: _isGeneratingPdf ? null : () => _sharePdf(doc),
              icon: _isGeneratingPdf
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.picture_as_pdf),
              label: Text(
                _isGeneratingPdf
                    ? 'Sedang Memproses PDF...'
                    : 'Unduh / Bagikan PDF Resmi A4',
              ),
            ),
          ),

          const SizedBox(height: 32),
        ],
      ),
    );
  }

  Widget _buildField(String label, TextEditingController controller) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(fontSize: 12, color: HakkuColors.textMuted),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: controller,
          decoration: const InputDecoration(
            isDense: true,
            contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          ),
          onChanged: (_) => setState(() {}),
        ),
      ],
    );
  }
}
