import 'package:flutter/material.dart';
import '../../tools/deadline_calculator_screen.dart';
import 'package:flutter/services.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/services/notification_service.dart';
import '../../../core/utils/formatters.dart';

/// Kartu pelacak masa tunggu statuter (30 Hari Kerja Bipartit / 7 Hari Somasi)
class StatutoryCountdownTimerCard extends StatefulWidget {
  final String caseCode;
  final bool workingDays;
  final int totalDays;
  final String title;
  final String legalBasis;
  final String nextStepAdvice;

  const StatutoryCountdownTimerCard({
    super.key,
    required this.caseCode,
    this.workingDays = true,
    this.totalDays = 30,
    this.title = 'Masa Perundingan Bipartit',
    this.legalBasis = 'Pasal 3 UU No. 2 Tahun 2004 (Maksimal 30 Hari Kerja)',
    this.nextStepAdvice =
        'Bila tidak ada tanggapan atau kesepakatan tertulis setelah 30 hari kerja, Anda berhak mencatatkan perselisihan ke Dinas Tenaga Kerja setempat.',
  });

  @override
  State<StatutoryCountdownTimerCard> createState() =>
      _StatutoryCountdownTimerCardState();
}

class _StatutoryCountdownTimerCardState
    extends State<StatutoryCountdownTimerCard> {
  bool _reminderScheduled = false;
  DateTime? _start;

  Future<void> _selectDate() async {
    final value = await showDatePicker(
      context: context,
      initialDate: _start ?? todayJakarta(),
      firstDate: DateTime(2015),
      lastDate: todayJakarta(),
    );
    if (!mounted || value == null) return;
    setState(() {
      _start = value;
      _reminderScheduled = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final start = _start;
    final pick = TextButton.icon(
      onPressed: _selectDate,
      icon: const Icon(Icons.calendar_month),
      label: Text(widget.workingDays
          ? 'Pilih awal perundingan bipartit'
          : 'Pilih tanggal teguran diterima'),
    );
    if (start == null) return pick;
    final rule = LegalDeadlineRule(
      id: 'case',
      title: widget.title,
      category: '',
      days: widget.totalDays,
      isWorkingDays: widget.workingDays,
      statutoryBasis: widget.legalBasis,
      summary: widget.nextStepAdvice,
    );
    final deadline = computeDeadline(start, rule);
    if (deadline == null) {
      return Column(children: [
        pick,
        const Text('Kalender hari kerja hanya mencakup 2026–2027.')
      ]);
    }
    final today = todayJakarta();
    final remainingDays = deadline.difference(today).inDays;
    final elapsedDays = today
        .difference(DateTime.utc(start.year, start.month, start.day))
        .inDays;
    final progress =
        (elapsedDays / (elapsedDays + remainingDays)).clamp(0.0, 1.0);
    final isExpired = remainingDays < 0;
    final reminderDate = deadline
        .subtract(const Duration(days: 3))
        .add(const Duration(hours: 2));
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: HakkuColors.cardSurface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isExpired
              ? HakkuColors.danger.withValues(alpha: 0.5)
              : HakkuColors.primary.withValues(alpha: 0.3),
        ),
        boxShadow: [
          BoxShadow(
            color: (isExpired ? HakkuColors.danger : HakkuColors.primary)
                .withValues(alpha: 0.06),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Icon(
                    Icons.hourglass_top,
                    size: 18,
                    color: isExpired ? HakkuColors.danger : HakkuColors.primary,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    widget.title,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: isExpired
                      ? HakkuColors.dangerLight
                      : HakkuColors.primaryLight,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  isExpired
                      ? 'Batas Terlampaui'
                      : '$remainingDays hari kalender',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: isExpired ? HakkuColors.danger : HakkuColors.primary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Animated Progress bar
          TweenAnimationBuilder<double>(
            tween: Tween<double>(begin: 0, end: progress),
            duration: const Duration(milliseconds: 700),
            curve: Curves.easeOutCubic,
            builder: (context, animVal, child) {
              return ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: LinearProgressIndicator(
                  value: animVal,
                  minHeight: 8,
                  backgroundColor: HakkuColors.border.withValues(alpha: 0.5),
                  valueColor: AlwaysStoppedAnimation<Color>(
                    isExpired ? HakkuColors.danger : HakkuColors.primary,
                  ),
                ),
              );
            },
          ),
          pick,
          const SizedBox(height: 8),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Mulai: ${HakkuFormatters.formatShortDate(start)}',
                style: TextStyle(fontSize: 11, color: HakkuColors.textMuted),
              ),
              Text(
                'Batas: ${HakkuFormatters.formatShortDate(deadline)}',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),

          const SizedBox(height: 12),
          const Divider(),
          const SizedBox(height: 8),

          Text(
            '${widget.legalBasis}. Estimasi libur nasional 2026–2027 saja.',
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.bold,
              color: HakkuColors.textMain,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            widget.nextStepAdvice,
            style: TextStyle(
              fontSize: 11,
              color: HakkuColors.textMuted,
              height: 1.4,
            ),
          ),

          const SizedBox(height: 12),

          // Tombol Jadwalkan Pengingat Notifikasi Lokal
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: _reminderScheduled ||
                      reminderDate.isBefore(DateTime.now())
                  ? null
                  : () async {
                      HapticFeedback.lightImpact();
                      final scheduled = await LegalNotificationService
                          .scheduleStatutoryReminder(
                        caseCode: 'HAKKU-TENGGAT-${widget.caseCode}',
                        title: widget.title,
                        body:
                            'Tersisa 3 hari lagi sebelum tenggat waktu berakhir. Siapkan langkah lanjutan.',
                        reminderDate: reminderDate,
                      );
                      if (!mounted) return;
                      if (!scheduled) {
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
                              content: Text(
                                  'Pengingat gagal. Periksa izin notifikasi.')));
                        }
                        return;
                      }
                      setState(() => _reminderScheduled = true);
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text(
                                'Pengingat notifikasi berhasil diaktifkan untuk H-3!'),
                          ),
                        );
                      }
                    },
              icon: Icon(
                _reminderScheduled
                    ? Icons.notifications_active
                    : Icons.notification_add_outlined,
                size: 16,
              ),
              label: Text(
                _reminderScheduled
                    ? 'Pengingat H-3 Aktif'
                    : 'Pasang Pengingat Notifikasi',
                style: const TextStyle(fontSize: 12),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
