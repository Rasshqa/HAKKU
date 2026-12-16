import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/services/notification_service.dart';
import '../../../core/storage/local_storage.dart';
import '../../../domain/ai/agent_action.dart';
import '../../../domain/ai/ai_legal_service.dart';

/// Panel Alur Kerja Agen (Task Decomposition) & Gerbang Persetujuan (Human-in-the-Loop)
class AgentWorkflowWidget extends StatefulWidget {
  final AgentPlan? plan;
  final List<AgentApprovalGate> approvalGates;

  const AgentWorkflowWidget({
    super.key,
    this.plan,
    this.approvalGates = const [],
  });

  @override
  State<AgentWorkflowWidget> createState() => _AgentWorkflowWidgetState();
}

class _AgentWorkflowWidgetState extends State<AgentWorkflowWidget> {
  bool _expanded = false;
  final Map<String, String> _gateStatuses = {};
  final Map<String, String> _gateMessages = {};

  @override
  void initState() {
    super.initState();
    for (final gate in widget.approvalGates) {
      _gateStatuses[gate.id] = gate.status;
    }
  }

  Future<void> _handleDecision(AgentApprovalGate gate, String decision) async {
    HapticFeedback.mediumImpact();
    setState(() {
      _gateStatuses[gate.id] = 'executing';
    });

    final serverResult = await AiLegalService.executeApprovedAction(
      gateId: gate.id,
      decision: decision,
      toolName: gate.toolName,
      payload: gate.payload,
    );

    if (!mounted) return;

    if (decision == 'reject') {
      setState(() {
        _gateStatuses[gate.id] = 'rejected';
        _gateMessages[gate.id] = 'Dibatalkan oleh pengguna';
      });
      return;
    }

    // Jalankan aksi lokal perangkat sesuai jenis tool yang disetujui
    String msg = (serverResult?['message'] ?? 'Disetujui & dijalankan').toString();

    if (gate.toolName == 'create_case_record') {
      final now = DateTime.now();
      final resultMap = serverResult?['result'];
      final code = (resultMap is Map && resultMap['caseCode'] != null)
          ? resultMap['caseCode'].toString()
          : 'HK-${now.year}-${(now.millisecondsSinceEpoch % 9000) + 1000}';
      await LocalStorage.saveCase(
        LocalCaseRecord(
          caseCode: code,
          title: (gate.payload['title'] ?? gate.title).toString(),
          category: (gate.payload['category'] ?? 'general_dispute').toString(),
          categoryLabel:
              (gate.payload['categoryLabel'] ?? 'Dari Wawancara AI').toString(),
          urgencyLevel: (gate.payload['urgencyLevel'] ?? 'normal').toString(),
          originalStory: (gate.payload['summary'] ?? gate.summary).toString(),
          status: 'active',
          createdAt: now,
          knownFacts: [(gate.payload['summary'] ?? gate.summary).toString()],
          unknownFacts: const [],
          checklist: const [
            'Amankan bukti tertulis, tangkapan layar, dan dokumen pendukung',
            'Lanjutkan langkah surat formil atau mediasi sesuai rekomendasi',
          ],
          completedChecklistIndices: const [],
        ),
      );
      msg = 'Berkas $code tersimpan di Kasus Saya';
    } else if (gate.toolName == 'schedule_legal_reminder') {
      final days = gate.reminderDays ?? 7;
      final title = gate.reminderTitle ?? gate.title;
      await LegalNotificationService.requestPermissions();
      await LegalNotificationService.scheduleStatutoryReminder(
        caseCode: 'HAKKU-AGENT',
        title: title,
        body: gate.summary,
        reminderDate: DateTime.now().add(Duration(days: days)),
      );
      msg = 'Pengingat dipasang ($days hari dari sekarang)';
    } else if (gate.toolName == 'prepare_legal_document') {
      if (mounted) {
        context.push('/perangkat/dokumen', extra: gate.payload);
      }
    } else if (gate.toolName == 'trigger_emergency_protocol') {
      if (mounted) {
        context.push('/darurat');
      }
    }

    if (!mounted) return;
    setState(() {
      _gateStatuses[gate.id] = 'approved';
      _gateMessages[gate.id] = msg;
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 3),
        showCloseIcon: true,
        content: Text(msg),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final plan = widget.plan;
    final hasRealToolSteps = plan != null &&
        plan.steps.any((s) => s.toolName != 'legal_intake_analyzer');
    final hasGates = widget.approvalGates.isNotEmpty;
    final hasPlan =
        plan != null && (hasRealToolSteps || hasGates) && plan.steps.isNotEmpty;

    if (!hasPlan && !hasGates) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (hasPlan) ...[
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Column(
              children: [
                InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: () => setState(() => _expanded = !_expanded),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 9,
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.memory_rounded,
                          size: 16,
                          color: HakkuColors.primary,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Alur Agen: ${plan.completedSteps} selesai'
                            '${plan.pendingApprovalCount > 0 ? ' · ${plan.pendingApprovalCount} butuh persetujuan' : ''}',
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: HakkuColors.textMain,
                            ),
                          ),
                        ),
                        Icon(
                          _expanded
                              ? Icons.keyboard_arrow_up_rounded
                              : Icons.keyboard_arrow_down_rounded,
                          size: 18,
                          color: HakkuColors.primary,
                        ),
                      ],
                    ),
                  ),
                ),
                if (_expanded)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.vertical(
                        bottom: Radius.circular(12),
                      ),
                      border: Border(
                        top: BorderSide(color: HakkuColors.border),
                      ),
                    ),
                    child: Column(
                      children: plan.steps.asMap().entries.map((entry) {
                        final idx = entry.key;
                        final step = entry.value;
                        final isDone = step.status == 'completed' ||
                            step.status == 'executed';
                        return Padding(
                          padding: EdgeInsets.only(top: idx == 0 ? 0 : 8),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(
                                isDone
                                    ? Icons.check_circle_outline_rounded
                                    : Icons.schedule_rounded,
                                size: 15,
                                color: isDone
                                    ? const Color(0xFF059669)
                                    : const Color(0xFFD97706),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${idx + 1}. ${step.title}',
                                      style: GoogleFonts.plusJakartaSans(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: HakkuColors.textMain,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      step.outputSummary,
                                      style: GoogleFonts.plusJakartaSans(
                                        fontSize: 11,
                                        color: HakkuColors.textMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      }).toList(),
                    ),
                  ),
              ],
            ),
          ),
        ],
        for (final gate in widget.approvalGates) _buildGateCard(gate),
      ],
    );
  }

  Widget _buildGateCard(AgentApprovalGate gate) {
    final status = _gateStatuses[gate.id] ?? gate.status;
    final message = _gateMessages[gate.id];
    final isHighRisk = gate.riskLevel == 'high';
    final accent = isHighRisk ? const Color(0xFFB91C1C) : HakkuColors.primary;

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isHighRisk ? const Color(0xFFFEF2F2) : Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isHighRisk
              ? const Color(0xFFFECACA)
              : HakkuColors.primary.withValues(alpha: 0.3),
        ),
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
                  color: accent,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Icon(
                  isHighRisk
                      ? Icons.warning_amber_rounded
                      : Icons.verified_user_outlined,
                  color: Colors.white,
                  size: 18,
                ),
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
                        color: isHighRisk
                            ? const Color(0xFFFEE2E2)
                            : HakkuColors.primaryLight,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        gate.badge,
                        style: GoogleFonts.plusJakartaSans(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w700,
                          color: accent,
                        ),
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      gate.title,
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: HakkuColors.textMain,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      gate.impactDescription,
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 11.5,
                        height: 1.4,
                        color: HakkuColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (gate.parameters.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: gate.parameters
                  .map(
                    (p) => Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: HakkuColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            p.label.toUpperCase(),
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 9,
                              fontWeight: FontWeight.w600,
                              color: HakkuColors.textMuted,
                            ),
                          ),
                          Text(
                            p.value,
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 11.5,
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
          if (status == 'pending')
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ElevatedButton.icon(
                  onPressed: () => _handleDecision(gate, 'approve'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: accent,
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
                    Icons.check_circle_outline_rounded,
                    size: 15,
                    color: Colors.white,
                  ),
                  label: Text(
                    gate.approveLabel,
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
                OutlinedButton.icon(
                  onPressed: () => _handleDecision(gate, 'reject'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: HakkuColors.textMain,
                    side: const BorderSide(color: HakkuColors.border),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 9,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  icon: const Icon(Icons.close_rounded, size: 15),
                  label: Text(
                    gate.rejectLabel,
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            )
          else if (status == 'executing')
            Row(
              children: [
                const SizedBox(
                  width: 14,
                  height: 14,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: HakkuColors.primary,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Menjalankan aksi yang disetujui...',
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: HakkuColors.primary,
                  ),
                ),
              ],
            )
          else if (status == 'approved')
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xFFECFDF5),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xFFA7F3D0)),
              ),
              child: Text(
                message ?? 'Disetujui & dijalankan',
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: const Color(0xFF047857),
                ),
              ),
            )
          else
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xFFF1F5F9),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                message ?? 'Dibatalkan oleh pengguna',
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: HakkuColors.textMuted,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
