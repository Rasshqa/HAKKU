import 'dart:convert';
import 'dart:io';
import 'package:hakku_mobile/domain/legal/legal_corpus.dart';

import 'package:flutter_test/flutter_test.dart';
import 'package:hakku_mobile/core/services/notification_service.dart';
import 'package:hakku_mobile/features/tools/deadline_calculator_screen.dart';

void main() {
  test('missing or impossible dates never create a default reminder', () {
    expect(reminderInstant(null), isNull);
    expect(reminderInstant('2027-02-29'), isNull);
    expect(reminderInstant('2027-01-01'), DateTime.utc(2027, 1, 1, 2));
    for (final start in [
      DateTime.utc(2025, 12, 30),
      DateTime.utc(2027, 12, 29)
    ]) {
      expect(computeDeadline(start, kIndonesianLegalDeadlines.first), isNull);
    }
  });
  test('legal source metadata stays pending until dated review', () {
    final ids = LegalCorpus.sources.map((item) => item.id).toSet();
    expect(ids.length, LegalCorpus.sources.length);
    for (final item in LegalCorpus.sources) {
      expect(Uri.parse(item.url).scheme, 'https');
      if (item.reviewStatus == 'needs_review') {
        expect(item.lastReviewedAt, isNull);
        expect(item.isActive, isNull);
      }
    }
    expect(LegalCorpus.byId('kuhperdata-1238')?.url,
        contains('/kitab-undang-undang-hukum-perdata/'));
    expect(LegalCorpus.byId('kuhperdata-1238')?.effectiveFrom, '1848-05-01');
    expect(LegalCorpus.byId('uu1-2024-ite')?.effectiveFrom, '2024-01-02');
  });

  final vectors =
      jsonDecode(File('../docs/deadline-fixtures.json').readAsStringSync())
          as List;
  for (final vector in vectors) {
    test('Tanggal akhir ${vector["id"]}', () {
      final rule = kIndonesianLegalDeadlines
          .singleWhere((rule) => rule.id == vector['id']);
      final start = DateTime.parse(vector['start'] as String);
      expect(rule.isWorkingDays, vector['working']);
      expect(rule.days, vector['days']);
      expect(computeDeadline(start, rule)!.toIso8601String().substring(0, 10),
          vector['expected']);
    });
  }
}
