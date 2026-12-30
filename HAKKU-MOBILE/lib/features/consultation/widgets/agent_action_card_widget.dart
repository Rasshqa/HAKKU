import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/services/notification_service.dart';
import '../../../domain/ai/agent_action.dart';

/// Kartu aksi interaktif Agentic Hakki di dalam ruang wawancara Mobile
class AgentActionCardWidget extends StatelessWidget {
  final AgentActionCard card;
  final void Function(AgentActionCard card)? onSaveCaseProposal;

  const AgentActionCardWidget({
    super.key,
    required this.card,
    this.onSaveCaseProposal,
  });

  IconData _resolveIcon() {
    switch (card.type) {
      case 'calculate_severance':
        return Icons.calculate_outlined;
      case 'prepare_document':
        return Icons.description_outlined;
      case 'analyze_contract':
        return Icons.find_in_page_outlined;
      case 'check_deadline':
        return Icons.schedule_outlined;
      case 'open_evidence':
        return Icons.fact_check_outlined;
      case 'find_legal_aid':
        return Icons.account_balance_outlined;
      case 'open_case':
        return Icons.folder_open_outlined;
      case 'save_case_proposal':
        return Icons.create_new_folder_outlined;
      case 'emergency_alert':
        return Icons.warning_amber_rounded;
      default:
        return Icons.handyman_outlined;
    }
  }

  Future<void> _handleCall(BuildContext context, String phone) async {
    final cleaned = phone.replaceAll(RegExp(r'[^0-9+]'), '');
    if (cleaned.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: cleaned);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          duration: const Duration(seconds: 3),
          showCloseIcon: true,
          content: Text('Nomor resmi: $phone'),
        ),
      );
    }
  }

  Future<void> _handleScheduleReminder(BuildContext context) async {
    final target = reminderInstant(card.prefill?['targetDate']);
    final scheduled = target != null &&
        await LegalNotificationService.scheduleStatutoryReminder(
          caseCode: 'HAKKU-TENGGAT-${card.id}',
          title: card.title,
          body: card.summary,
          reminderDate: target,
        );
    HapticFeedback.mediumImpact();
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 3),
        showCloseIcon: true,
        content: Text(scheduled
            ? 'Pengingat dijadwalkan sekitar pukul 09.00 WIB pada tanggal estimasi.'
            : 'Pengingat gagal. Periksa tanggal dan izin notifikasi.'),
      ),
    );
  }

  void _handlePrimaryTap(BuildContext context) {
    HapticFeedback.lightImpact();
    if (card.type == 'save_case_proposal' && onSaveCaseProposal != null) {
      onSaveCaseProposal!(card);
      return;
    }

    // Validasi whitelist route internal
    final route = card.mobileRoute;
    const allowedPrefixes = [
      '/perangkat/',
      '/rujukan',
      '/darurat',
      '/kasus',
    ];
    final isAllowed = allowedPrefixes.any((p) => route.startsWith(p));
    if (!isAllowed) return;

    context.push(route, extra: card.prefill);
  }

  @override
  Widget build(BuildContext context) {
    final isUrgent = card.isUrgent || card.type == 'emergency_alert';
    final accentColor =
        isUrgent ? const Color(0xFFB91C1C) : HakkuColors.primary;
    final bgColor =
        isUrgent ? const Color(0xFFFEF2F2) : const Color(0xFFF8FAFC);
    final borderColor = isUrgent ? const Color(0xFFFECACA) : HakkuColors.border;

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: borderColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: accentColor,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Icon(_resolveIcon(), color: Colors.white, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: isUrgent
                            ? const Color(0xFFFEE2E2)
                            : HakkuColors.primaryLight,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        card.badge,
                        style: GoogleFonts.plusJakartaSans(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.4,
                          color: accentColor,
                        ),
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      card.title,
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: HakkuColors.textMain,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      card.summary,
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 12,
                        height: 1.4,
                        color: HakkuColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (card.metrics.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: card.metrics
                  .map(
                    (m) => Container(
                      constraints: const BoxConstraints(minWidth: 120),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(9),
                        border: Border.all(color: HakkuColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            m.label.toUpperCase(),
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w600,
                              color: HakkuColors.textMuted,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            m.value,
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: HakkuColors.textMain,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                  .toList(),
            ),
          ],
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ElevatedButton.icon(
                onPressed: () => _handlePrimaryTap(context),
                style: ElevatedButton.styleFrom(
                  backgroundColor: accentColor,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 9,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
                icon: const Icon(
                  Icons.arrow_forward_rounded,
                  size: 15,
                  color: Colors.white,
                ),
                label: Text(
                  card.primaryLabel,
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
              if (card.type == 'check_deadline')
                OutlinedButton.icon(
                  onPressed: () => _handleScheduleReminder(context),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: HakkuColors.primary,
                    side: const BorderSide(color: HakkuColors.primary),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 11,
                      vertical: 9,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  icon:
                      const Icon(Icons.notifications_active_outlined, size: 15),
                  label: Text(
                    'Pasang Pengingat',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              if (card.phone != null && card.phone!.isNotEmpty)
                OutlinedButton.icon(
                  onPressed: () => _handleCall(context, card.phone!),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: HakkuColors.textMain,
                    side: BorderSide(color: borderColor),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 11,
                      vertical: 9,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  icon: const Icon(Icons.phone_outlined, size: 15),
                  label: Text(
                    'Hubungi ${card.phone}',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
