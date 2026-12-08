import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../../domain/document/document_templates.dart';

/// Layanan generasi dan ekspor dokumen PDF naskah resmi formil A4
/// Mengikuti format baku surat hukum Indonesia (Times New Roman 11pt, margin 2.5cm, hitam-putih resmi)
class LegalPdfService {
  LegalPdfService._();

  static pw.Document _buildFormalLegalPdf({
    required GeneratedLegalDocument document,
  }) {
    final pdf = pw.Document(
      title: document.title,
      author: document.senderName,
    );

    final serifRegular = pw.Font.times();
    final serifBold = pw.Font.timesBold();
    final paragraphs = document.fullText.split('\n');

    pdf.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        // Margin formil standar surat hukum RI (~2.5 cm kiri/kanan, 2.5 cm atas/bawah)
        margin: const pw.EdgeInsets.fromLTRB(68, 64, 62, 60),
        footer: (pw.Context context) {
          return pw.Container(
            alignment: pw.Alignment.centerRight,
            padding: const pw.EdgeInsets.only(top: 10),
            child: pw.Text(
              'Halaman ${context.pageNumber} dari ${context.pagesCount}',
              style: pw.TextStyle(
                font: serifRegular,
                fontSize: 9,
                color: PdfColors.grey700,
              ),
            ),
          );
        },
        build: (pw.Context context) => paragraphs.map((line) {
          final trimmed = line.trim();
          final isSectionHeading = trimmed.startsWith('I. ') ||
              trimmed.startsWith('II. ') ||
              trimmed.startsWith('III. ') ||
              trimmed.startsWith('Tembusan:') ||
              trimmed.startsWith('Lampiran Daftar Bukti:');

          if (trimmed.isEmpty) {
            return pw.SizedBox(height: 8);
          }

          if (trimmed == '[Meterai Rp 10.000]') {
            return pw.Padding(
              padding: const pw.EdgeInsets.symmetric(vertical: 6),
              child: pw.Container(
                width: 96,
                height: 44,
                alignment: pw.Alignment.center,
                decoration: pw.BoxDecoration(
                  border: pw.Border.all(
                    color: PdfColors.grey600,
                    width: 0.7,
                  ),
                ),
                child: pw.Text(
                  'Meterai\nRp 10.000',
                  textAlign: pw.TextAlign.center,
                  style: pw.TextStyle(
                    font: serifRegular,
                    fontSize: 8.5,
                    color: PdfColors.grey700,
                  ),
                ),
              ),
            );
          }

          if (line == '${document.city}, ${document.dateFormatted}') {
            return pw.Align(
              alignment: pw.Alignment.centerRight,
              child: pw.Text(
                line,
                style: pw.TextStyle(
                  font: serifRegular,
                  fontSize: 11,
                  lineSpacing: 1.45,
                ),
              ),
            );
          }

          return pw.Text(
            line,
            textAlign: isSectionHeading ||
                    trimmed.startsWith('Nomor') ||
                    trimmed.startsWith('Lampiran') ||
                    trimmed.startsWith('Perihal') ||
                    trimmed.startsWith('Yth.') ||
                    trimmed.contains(' : ')
                ? pw.TextAlign.left
                : pw.TextAlign.justify,
            style: pw.TextStyle(
              font: isSectionHeading ? serifBold : serifRegular,
              fontSize: 11,
              lineSpacing: 1.45,
              color: PdfColors.black,
            ),
          );
        }).toList(),
      ),
    );

    return pdf;
  }

  /// Membuat PDF resmi A4 hitam-putih baku siap bagikan / simpan
  static Future<void> generateAndShareDocument({
    required GeneratedLegalDocument document,
    String? caseCode,
  }) async {
    final code = caseCode ?? 'HK-${DateTime.now().year}-DOK';
    final pdf = _buildFormalLegalPdf(document: document);
    await Printing.sharePdf(
      bytes: await pdf.save(),
      filename: 'HAKKU_${document.type.code}_$code.pdf',
    );
  }

  /// Mencetak dokumen PDF resmi A4 langsung ke printer perangkat
  static Future<void> printDocument({
    required GeneratedLegalDocument document,
    String? caseCode,
  }) async {
    final code = caseCode ?? 'HK-${DateTime.now().year}-DOK';
    final pdf = _buildFormalLegalPdf(document: document);
    await Printing.layoutPdf(
      name: 'HAKKU_${document.type.code}_$code.pdf',
      onLayout: (PdfPageFormat format) async => pdf.save(),
    );
  }
}
