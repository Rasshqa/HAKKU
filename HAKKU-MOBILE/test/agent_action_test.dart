import 'package:flutter_test/flutter_test.dart';
import 'package:hakku_mobile/domain/ai/agent_action.dart';

void main() {
  group('AgentActionCard', () {
    test('parses server JSON payload accurately', () {
      final card = AgentActionCard.fromJson({
        'id': 'act_calc_1',
        'type': 'calculate_severance',
        'badge': 'KALKULATOR PP 35/2021',
        'title': 'Simulasi Hak PHK',
        'summary': 'Dihitung resmi sesuai PP 35/2021.',
        'metrics': [
          {'label': 'Estimasi Total Hak', 'value': 'Rp 30.000.000'},
        ],
        'primaryLabel': 'Buka di Kalkulator',
        'webHref': '/kalkulator?salary=6000000',
        'mobileRoute': '/perangkat/kalkulator',
        'prefill': {'salary': 6000000, 'years': 4},
      });

      expect(card.type, 'calculate_severance');
      expect(card.metrics.length, 1);
      expect(card.metrics.first.value, 'Rp 30.000.000');
      expect(card.prefill?['salary'], 6000000);
    });

    test('builds urgent emergency fallback offline for KDRT/ancaman', () {
      final cards = AgentActionCard.buildOfflineFallback(
        'Saya mengalami KDRT dan diancam sekarang',
      );
      expect(cards.length, 1);
      expect(cards.first.type, 'emergency_alert');
      expect(cards.first.isUrgent, isTrue);
      expect(cards.first.phone, '110');
    });

    test('parses AgentPlan and AgentApprovalGate for HITL workflow', () {
      final plan = AgentPlan.fromJson({
        'goal': 'Hitung pesangon & simpan kasus',
        'mode': 'native_tool_calling',
        'totalSteps': 2,
        'completedSteps': 1,
        'pendingApprovalCount': 1,
        'steps': [
          {
            'id': 'step_1',
            'title': 'Kalkulasi PP 35/2021',
            'toolName': 'calculate_severance',
            'category': 'read_only',
            'status': 'completed',
            'outputSummary': 'Estimasi Rp 30.000.000',
          },
          {
            'id': 'step_2',
            'title': 'Simpan Berkas Kasus',
            'toolName': 'create_case_record',
            'category': 'approval_gated',
            'status': 'awaiting_approval',
            'outputSummary': 'Menunggu persetujuan pengguna',
          },
        ],
      });

      final gate = AgentApprovalGate.fromJson({
        'id': 'gate_1',
        'stepId': 'step_2',
        'toolName': 'create_case_record',
        'badge': 'GERBANG PERSETUJUAN',
        'title': 'Simpan Kasus PHK',
        'summary': 'Kasus PHK tanpa pesangon',
        'riskLevel': 'medium',
        'impactDescription': 'Menyimpan berkas ke Kasus Saya.',
        'parameters': [
          {'label': 'Kategori', 'value': 'Ketenagakerjaan'},
        ],
        'payload': {'title': 'Kasus PHK'},
        'approveLabel': 'Setujui & Simpan Kasus',
        'rejectLabel': 'Tolak',
        'status': 'pending',
      });

      expect(plan.mode, 'native_tool_calling');
      expect(plan.steps.length, 2);
      expect(plan.pendingApprovalCount, 1);
      expect(gate.toolName, 'create_case_record');
      expect(gate.status, 'pending');
      expect(gate.parameters.first.value, 'Ketenagakerjaan');
    });
  });
}
