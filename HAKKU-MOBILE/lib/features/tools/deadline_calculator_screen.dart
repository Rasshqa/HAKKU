import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../core/constants/app_colors.dart';

class LegalDeadlineRule {
  final String id;
  final String title;
  final String category;
  final int days;
  final bool isWorkingDays;
  final String statutoryBasis;
  final String summary;

  const LegalDeadlineRule({
    required this.id,
    required this.title,
    required this.category,
    required this.days,
    this.isWorkingDays = false,
    required this.statutoryBasis,
    required this.summary,
  });
}

const List<LegalDeadlineRule> kIndonesianLegalDeadlines = [
  LegalDeadlineRule(
    id: 'bipartite',
    title: 'Perundingan Bipartit PHK / Upah',
    category: 'Ketenagakerjaan',
    days: 30,
    isWorkingDays: true,
    statutoryBasis: 'Pasal 3 ayat (2) UU No. 2 Tahun 2004 (PPHI)',
    summary:
        'Batas maksimal penyelesaian perundingan bipartit antara pekerja dan pengusaha sebelum dicatatkan ke Disnaker.',
  ),
  LegalDeadlineRule(
    id: 'phi_phk',
    title: 'Daluwarsa Gugatan PHK ke PHI',
    category: 'Ketenagakerjaan',
    days: 365,
    statutoryBasis: 'Pasal 82 UU No. 2 Tahun 2004 (PPHI)',
    summary:
        'Gugatan pekerja atas pemutusan hubungan kerja hanya dapat diajukan dalam tenggang waktu 1 tahun sejak keputusan PHK diterima.',
  ),
  LegalDeadlineRule(
    id: 'somasi',
    title: 'Tenggat Somasi / Teguran Wanprestasi',
    category: 'Perdata & Kontrak',
    days: 14,
    statutoryBasis: 'Pasal 1238 KUHPerdata',
    summary:
        'Tenggat waktu lazim (7–14 hari kalender) bagi pihak lawan untuk memenuhi prestasi sebelum dinyatakan lalai secara hukum.',
  ),
  LegalDeadlineRule(
    id: 'delik_aduan',
    title: 'Daluwarsa Delik Aduan Pidana',
    category: 'Pidana & ITE',
    days: 180,
    statutoryBasis: 'Pasal 24 ayat (1) UU No. 1 Tahun 2023 (KUHP Baru)',
    summary:
        'Pengaduan tindak pidana delik aduan (seperti pencemaran nama baik) wajib diajukan paling lambat 6 bulan sejak korban mengetahui.',
  ),
  LegalDeadlineRule(
    id: 'ptun',
    title: 'Batas Gugatan ke PTUN',
    category: 'Administrasi Negara',
    days: 90,
    statutoryBasis: 'Pasal 55 UU No. 5/1986 jo. UU No. 51/2009',
    summary:
        'Gugatan terhadap Keputusan Pejabat Tata Usaha Negara diajukan paling lambat 90 hari sejak keputusan diterima atau diumumkan.',
  ),
  LegalDeadlineRule(
    id: 'pajak',
    title: 'Batas Keberatan Pajak (DJP)',
    category: 'Pajak & Usaha',
    days: 90,
    statutoryBasis: 'Pasal 25 ayat (3) UU KUP jo. UU HPP No. 7/2021',
    summary:
        'Surat keberatan pajak wajib diajukan dalam jangka waktu 3 bulan sejak tanggal Surat Ketetapan Pajak dikirim.',
  ),
  LegalDeadlineRule(
    id: 'bpsk',
    title: 'Batas Putusan BPSK (Konsumen)',
    category: 'Konsumen',
    days: 21,
    isWorkingDays: true,
    statutoryBasis: 'Pasal 55 UU No. 8 Tahun 1999 (Perlindungan Konsumen)',
    summary:
        'BPSK wajib mengeluarkan putusan paling lambat dalam waktu 21 hari kerja setelah gugatan konsumen diterima.',
  ),
];

class DeadlineCalculatorScreen extends StatefulWidget {
  const DeadlineCalculatorScreen({super.key});

  @override
  State<DeadlineCalculatorScreen> createState() =>
      _DeadlineCalculatorScreenState();
}

class _DeadlineCalculatorScreenState extends State<DeadlineCalculatorScreen> {
  LegalDeadlineRule _selectedRule = kIndonesianLegalDeadlines.first;
  DateTime? _eventDate;

  DateTime _computeDeadline(DateTime start, LegalDeadlineRule rule) {
    if (!rule.isWorkingDays) {
      return start.add(Duration(days: rule.days));
    }
    var current = start;
    var added = 0;
    while (added < rule.days) {
      current = current.add(const Duration(days: 1));
      if (current.weekday != DateTime.saturday &&
          current.weekday != DateTime.sunday) {
        added++;
      }
    }
    return current;
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _eventDate ?? DateTime.now(),
      firstDate: DateTime(2015),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      locale: const Locale('id', 'ID'),
    );
    if (picked != null) {
      setState(() => _eventDate = picked);
    }
  }

  @override
  Widget build(BuildContext context) {
    final df = DateFormat('d MMMM yyyy', 'id_ID');
    final deadline =
        _eventDate != null ? _computeDeadline(_eventDate!, _selectedRule) : null;
    final daysRemaining = deadline != null
        ? deadline.difference(DateTime.now()).inDays
        : null;

    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        title: const Text('Tenggat & Daluwarsa Hukum'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/perangkat'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: HakkuColors.cardSurface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Pilih Jenis Tenggat Hukum Indonesia',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  value: _selectedRule.id,
                  isExpanded: true,
                  items: kIndonesianLegalDeadlines
                      .map((r) => DropdownMenuItem(
                            value: r.id,
                            child: Text(
                              '${r.title} (${r.category})',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ))
                      .toList(),
                  onChanged: (id) {
                    if (id == null) return;
                    setState(() {
                      _selectedRule = kIndonesianLegalDeadlines
                          .firstWhere((r) => r.id == id);
                    });
                  },
                ),
                const SizedBox(height: 14),
                const Text(
                  'Tanggal Kejadian / Surat Diterima',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _pickDate,
                  icon: const Icon(Icons.calendar_today_outlined, size: 18),
                  label: Text(
                    _eventDate == null
                        ? 'Pilih Tanggal Kejadian'
                        : df.format(_eventDate!),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: HakkuColors.cardSurface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: HakkuColors.primary, width: 1.5),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _selectedRule.statutoryBasis,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: HakkuColors.primary,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _selectedRule.summary,
                  style: const TextStyle(
                    fontSize: 13,
                    color: HakkuColors.textMuted,
                    height: 1.45,
                  ),
                ),
                const Divider(height: 24),
                if (deadline == null)
                  const Text(
                    'Pilih tanggal kejadian di atas untuk menghitung batas waktu hukum resmi.',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: HakkuColors.textMain,
                    ),
                  )
                else ...[
                  const Text(
                    'Batas Waktu / Jatuh Tempo Resmi:',
                    style: TextStyle(fontSize: 12, color: HakkuColors.textMuted),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    df.format(deadline),
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      color: HakkuColors.primary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    daysRemaining! < 0
                        ? 'Tenggat telah lewat ${daysRemaining.abs()} hari. Segera konsultasikan opsi hukum alternatif.'
                        : 'Tersisa $daysRemaining hari kalender dari hari ini.',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: daysRemaining < 0
                          ? HakkuColors.danger
                          : HakkuColors.success,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
