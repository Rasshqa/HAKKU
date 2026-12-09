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
  });
}
