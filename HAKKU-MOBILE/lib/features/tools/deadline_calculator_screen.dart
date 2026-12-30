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
        'Pilih tanggal perundingan bipartit dimulai. Tanggal PHK atau pengiriman undangan belum tentu sama dengan tanggal mulai perundingan.',
  ),
  LegalDeadlineRule(
    id: 'phi_phk',
    title: 'Daluwarsa Gugatan PHK ke PHI',
    category: 'Ketenagakerjaan',
    days: 0,
    statutoryBasis: 'Pasal 82 UU 2/2004 jo. Putusan MK 132/PUU-XXIII/2025',
    summary:
        'Hitung satu tahun sejak mediasi atau konsiliasi berakhir tanpa kesepakatan. Periksa tanggal risalah bersama penasihat hukum.',
  ),
  LegalDeadlineRule(
    id: 'somasi_7d',
    title: 'Contoh tanggapan somasi 7 hari',
    category: 'Perdata & Kontrak',
    days: 7,
    statutoryBasis: 'Rekomendasi, sesuaikan isi teguran',
    summary: 'Ikuti waktu respons yang tertulis pada surat.',
  ),
  LegalDeadlineRule(
    id: 'police_report',
    title: 'Pengingat pengamanan bukti 3 hari',
    category: 'Pidana & ITE',
    days: 3,
    statutoryBasis: 'Saran praktis',
    summary: 'Segera cari bantuan bila terancam.',
  ),
  LegalDeadlineRule(
    id: 'somasi',
    title: 'Contoh tanggapan somasi 14 hari',
    category: 'Perdata & Kontrak',
    days: 14,
    statutoryBasis: 'Rekomendasi, sesuaikan isi teguran',
    summary: 'Contoh 14 hari. Ikuti ketentuan dan tanggal dalam surat Anda.',
  ),
  LegalDeadlineRule(
    id: 'delik_aduan',
    title: 'Daluwarsa Delik Aduan Pidana',
    category: 'Pidana & ITE',
    days: 0,
    statutoryBasis: 'Pasal 29 ayat (1) huruf a UU 1/2023',
    summary:
        'Bagi pengadu di Indonesia, hitung 6 bulan sejak mengetahui tindak pidana. Untuk pengadu yang tinggal di luar Indonesia, periksa aturan 9 bulan.',
  ),
  LegalDeadlineRule(
    id: 'ptun',
    title: 'Batas Gugatan ke PTUN',
    category: 'Administrasi Negara',
    days: 90,
    statutoryBasis: 'Pasal 55 UU 5/1986 dan Pasal 5 PERMA 6/2018',
    summary:
        'Setelah upaya administratif, gunakan tanggal keputusan atas upaya tersebut diterima atau diumumkan. Untuk pihak ketiga atau prosedur khusus, periksa titik awal dengan pendamping hukum.',
  ),
  LegalDeadlineRule(
    id: 'pajak',
    title: 'Batas Keberatan Pajak (DJP)',
    category: 'Pajak & Usaha',
    days: 0,
    statutoryBasis: 'Pasal 25 ayat (3) UU KUP jo. UU HPP No. 7/2021',
    summary:
        'Pilih tanggal pengiriman ketetapan atau tanggal pemotongan maupun pemungutan. Periksa pengecualian sebelum memakai estimasi tiga bulan.',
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

// SKB 1497/2025 and 1205/2026. Collective leave varies by workplace.
const nationalHolidays = <String>{
  '2026-01-01',
  '2026-01-16',
  '2026-02-17',
  '2026-03-19',
  '2026-03-21',
  '2026-03-22',
  '2026-04-03',
  '2026-04-05',
  '2026-05-01',
  '2026-05-14',
  '2026-05-27',
  '2026-05-31',
  '2026-06-01',
  '2026-06-16',
  '2026-08-17',
  '2026-08-25',
  '2026-12-25',
  '2027-01-01',
  '2027-01-05',
  '2027-02-06',
  '2027-03-08',
  '2027-03-10',
  '2027-03-11',
  '2027-03-26',
  '2027-03-28',
  '2027-05-01',
  '2027-05-06',
  '2027-05-17',
  '2027-05-20',
  '2027-06-01',
  '2027-06-06',
  '2027-08-15',
  '2027-08-17',
  '2027-12-25',
  '2027-12-26',
};

DateTime? computeDeadline(DateTime start, LegalDeadlineRule rule) {
  var date = DateTime.utc(start.year, start.month, start.day);
  const months = {'phi_phk': 12, 'delik_aduan': 6, 'pajak': 3};
  final offset = months[rule.id];
  if (offset != null) {
    final end = DateTime.utc(start.year, start.month + offset + 1, 0);
    return DateTime.utc(end.year, end.month, start.day.clamp(1, end.day));
  }
  var remaining = rule.days;
  while (remaining > 0) {
    date = date.add(const Duration(days: 1));
    if (rule.isWorkingDays && (start.year < 2026 || date.year > 2027)) {
      return null;
    }
    if (rule.isWorkingDays &&
        (date.weekday > 5 ||
            nationalHolidays
                .contains(date.toIso8601String().substring(0, 10)))) {
      continue;
    }
    remaining--;
  }
  return date;
}

DateTime todayJakarta() {
  final now = DateTime.now().toUtc().add(const Duration(hours: 7));
  return DateTime.utc(now.year, now.month, now.day);
}

class DeadlineCalculatorScreen extends StatefulWidget {
  final Map<String, dynamic>? prefill;
  const DeadlineCalculatorScreen({super.key, this.prefill});

  @override
  State<DeadlineCalculatorScreen> createState() =>
      _DeadlineCalculatorScreenState();
}

class _DeadlineCalculatorScreenState extends State<DeadlineCalculatorScreen> {
  LegalDeadlineRule _selectedRule = kIndonesianLegalDeadlines.first;
  DateTime? _eventDate;

  @override
  void initState() {
    super.initState();
    final data = widget.prefill;
    if (data == null) return;
    const ids = {
      'bipartite_30d': 'bipartite',
      'phk_lawsuit_1y': 'phi_phk',
      'somasi_7d': 'somasi_7d',
      'somasi_14d': 'somasi',
      'consumer_bpsk': 'bpsk',
      'police_report': 'police_report',
    };
    final id = ids[data['kind']];
    if (id == null) return;
    _selectedRule =
        kIndonesianLegalDeadlines.singleWhere((rule) => rule.id == id);
    final raw = data['startDate'];
    if (raw is! String || !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(raw)) return;
    final date = DateTime.tryParse('${raw}T00:00:00Z');
    if (date == null || !date.toIso8601String().startsWith(raw)) return;
    if (date.year < 2015 || date.year > todayJakarta().year + 1) return;
    _eventDate = date;
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _eventDate ?? todayJakarta(),
      firstDate: DateTime(2015),
      lastDate: DateTime.utc(todayJakarta().year + 1, 12, 31),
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
        _eventDate != null ? computeDeadline(_eventDate!, _selectedRule) : null;
    final daysRemaining = deadline?.difference(todayJakarta()).inDays;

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
                  initialValue: _selectedRule.id,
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
                  'Tanggal awal sesuai keterangan',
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
                  '${_selectedRule.summary} Estimasi sejak hari berikutnya. Hari kerja memakai Senin–Jumat dan libur nasional 2026–2027 saja. Periksa kalender instansi dan tanggal awal.',
                  style: const TextStyle(
                    fontSize: 13,
                    color: HakkuColors.textMuted,
                    height: 1.45,
                  ),
                ),
                const Divider(height: 24),
                if (deadline == null)
                  Text(
                    _eventDate == null
                        ? 'Pilih tanggal awal untuk menghitung estimasi.'
                        : 'Kalender hari kerja hanya mencakup 2026–2027.',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: HakkuColors.textMain,
                    ),
                  )
                else ...[
                  Text(
                    _selectedRule.id.startsWith('somasi') ||
                            _selectedRule.id == 'police_report'
                        ? 'Contoh pengingat'
                        : 'Estimasi tenggat hukum',
                    style:
                        TextStyle(fontSize: 12, color: HakkuColors.textMuted),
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
                        ? 'Tanggal estimasi telah lewat ${daysRemaining.abs()} hari. Periksa langkah lanjutan bersama pendamping.'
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
