import 'dart:convert';
import 'dart:io';
import 'package:intl/date_symbol_data_local.dart';
import 'package:hakku_mobile/domain/document/document_templates.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hakku_mobile/domain/calculator/calculator_engine.dart';
import 'package:hakku_mobile/domain/calculator/calculator_models.dart';
import 'package:hakku_mobile/domain/evidence/evidence_evaluator.dart';
import 'package:hakku_mobile/domain/evidence/evidence_models.dart';
import 'package:hakku_mobile/domain/intake/intake_engine.dart';

void main() {
  test('complaints do not presume a violation or failed negotiations', () async {
    await initializeDateFormatting('id_ID');
    for (final type in [LegalDocumentType.bipartiteRequest, LegalDocumentType.legalAidChronology]) {
      final doc = DocumentTemplateEngine.generate(
        type: type,
        factSummary: IntakeEngine.processStory('Saya perlu bantuan.'),
        fields: const DocumentCustomFields(),
      );
      expect(doc.fullText, isNot(contains('7 (tujuh) hari kerja')));
      if (type == LegalDocumentType.bipartiteRequest) expect(doc.fullText, contains('risalah yang ditandatangani'));
      expect(doc.fullText, contains(type == LegalDocumentType.bipartiteRequest
          ? '30 hari kerja sejak perundingan dimulai' : 'Pasal 14 UU 16/2011'));
    }
    for (final type in [LegalDocumentType.bpskComplaint, LegalDocumentType.disnakerTripartite]) {
      final doc = DocumentTemplateEngine.generate(
        type: type,
        factSummary: IntakeEngine.processStory('Saya perlu bantuan.'),
        fields: const DocumentCustomFields(),
      );
      expect(doc.fullText, isNot(contains('perbuatan Teradu melanggar')));
      expect(doc.fullText, isNot(contains('Pelaku usaha tidak memenuhi hak')));
      expect(doc.fullText, isNot(contains('Perundingan bipartit tidak mencapai kesepakatan')));
      expect(doc.fullText, contains(type == LegalDocumentType.bpskComplaint
          ? 'sukarela' : 'tanggapan atau penolakan'));
    }
  });

  test('somasi uses the chosen period without inferring criminal allegations', () async {
    await initializeDateFormatting('id_ID');
    final doc = DocumentTemplateEngine.generate(
      type: LegalDocumentType.somasiWarning,
      factSummary: IntakeEngine.processStory('Deposit sewa belum kembali.'),
      fields: const DocumentCustomFields(responseDeadlineDays: 14),
    );
    expect(doc.fullText, contains('14 hari kalender'));
    expect(doc.fullText, isNot(contains('tujuh')));
    expect(doc.fullText, isNot(contains('Pasal 492')));
    expect(doc.fullText, isNot(contains('Laporan Pidana')));
  });

  test('calendar tenure matches the web month boundary and agent prefill', () {
    final count = StatutoryCalculatorEngine.completedMonths;
    expect(count(DateTime(2021, 1, 1),DateTime(2024, 1, 1)),36);
    expect(count(DateTime(2024, 2, 29),DateTime(2025, 2, 28)),11);
    expect(count(DateTime(2026, 4, 1),DateTime(2026, 3, 31)),0);
    for (final date in [DateTime(2024,2,29),DateTime(2026,3,31),DateTime(2027,1,1)]) {
      for (final months in [1,11,12,35,36,47,600]) {
        expect(count(StatutoryCalculatorEngine.startForMonths(date,months),date),months);
      }
    }
    expect(StatutoryCalculatorEngine.calculateContractCompensation(
      tenureMonths:1, monthlySalary:5000000),416667);
    expect(TerminationReason.efficiencyPrevent.code,'efficiency_prevent');
  });

  test('five-day leave divisor, contract validation and nonpositive wages', () {
    CompensationBreakdown estimate(double salary) =>
        StatutoryCalculatorEngine.calculateSeverance(
          contractType: ContractType.pkwtt,
          monthlySalary: salary,
          startDate: DateTime(2021, 1, 1),
          endDate: DateTime(2024, 1, 1),
          reason: TerminationReason.efficiencyLoss,
          unusedLeaveDays: 1,
        );
    expect(estimate(6300000).rightsReplacementPay, 300000);
    expect(() => estimate(0), throwsArgumentError);
    expect(() => estimate(double.nan), throwsArgumentError);
  });

  group('StatutoryCalculatorEngine — PP No. 35 Tahun 2021', () {
    test('three years at 6 million matches every shared PKWTT scenario', () {
      final rows = jsonDecode(File('../docs/severance-fixtures.json').readAsStringSync()) as List;
      for (final row in rows.cast<Map<String, dynamic>>()) {
        final code = row['reason'] as String;
        final result = StatutoryCalculatorEngine.calculateSeverance(
          contractType: ContractType.pkwtt,
          monthlySalary: 6000000,
          startDate: DateTime(2020),
          endDate: DateTime(2023),
          reason: TerminationReason.fromCode(code)!,
        );
        expect(result.severancePay, row['up'], reason: code);
        expect(result.longServicePay, row['upmk'], reason: code);
        expect(result.grandTotal, row['up'] + row['upmk'], reason: code);
      }
    });

    test('PKWT prorates one continuous period by complete months', () {
      for (var months = 1; months <= 60; months++) {
        expect(StatutoryCalculatorEngine.calculateContractCompensation(
            tenureMonths: months, monthlySalary: 6000000), months * 500000);
      }
    });

    test('getBaseSeveranceMonths calculates correctly according to Article 40(2)', () {
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(0.5), 1);
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(1.5), 2);
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(2.5), 3);
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(5.0), 6);
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(8.5), 9);
      expect(StatutoryCalculatorEngine.getBaseSeveranceMonths(15.0), 9); // Max 9 months
    });

    test('getBaseLongServiceMonths calculates correctly according to Article 40(3)', () {
      expect(StatutoryCalculatorEngine.getBaseLongServiceMonths(2.0), 0);
      expect(StatutoryCalculatorEngine.getBaseLongServiceMonths(4.0), 2);
      expect(StatutoryCalculatorEngine.getBaseLongServiceMonths(7.0), 3);
      expect(StatutoryCalculatorEngine.getBaseLongServiceMonths(25.0), 10);
    });

    test('calculateContractCompensation for PKWT (Article 15)', () {
      // 12 months with 6,000,000 salary = 1 month (6,000,000)
      final comp12 = StatutoryCalculatorEngine.calculateContractCompensation(
        tenureMonths: 12,
        monthlySalary: 6000000,
      );
      expect(comp12, 6000000);

      // 6 months with 6,000,000 salary = 0.5 month (3,000,000)
      final comp6 = StatutoryCalculatorEngine.calculateContractCompensation(
        tenureMonths: 6,
        monthlySalary: 6000000,
      );
      expect(comp6, 3000000);
    });

    test('calculateSeverance for PKWTT efficiency loss (0.5x UP, 1x UPMK)', () {
      final start = DateTime(2020, 1, 1);
      final end = DateTime(2023, 1, 1); // 3 years tenure
      final res = StatutoryCalculatorEngine.calculateSeverance(
        contractType: ContractType.pkwtt,
        monthlySalary: 10000000,
        startDate: start,
        endDate: end,
        reason: TerminationReason.efficiencyLoss,
      );

      // 3 years: Base UP is 4 months (10jt * 4 = 40jt). With 0.5x multiplier = 20jt
      // Base UPMK for 3 yrs is 2 months (10jt * 2 = 20jt). With 1.0x multiplier = 20jt
      // Total = 40jt
      expect(res.severancePay, 20000000);
      expect(res.longServicePay, 20000000);
      expect(res.grandTotal, 40000000);
    });
  });

  group('StatutoryEvidenceEvaluator — KUHAP 184 & UU ITE 1/2024', () {
    test('empty evidence gives 0 score and critical missing', () {
      final res = StatutoryEvidenceEvaluator.evaluateReadiness([]);
      expect(res.score, 0);
      expect(res.status, EvidenceReadinessStatus.criticalMissing);
    });

    test('full evidence gives 100 score and ready for filing', () {
      final items = <EvidenceItem>[
        const EvidenceItem(id: '1', description: 'Kontrak', type: EvidenceType.writtenDocument),
        const EvidenceItem(id: '2', description: 'Chat WA', type: EvidenceType.digitalProof),
        const EvidenceItem(id: '3', description: 'Mutasi Bank', type: EvidenceType.financialProof),
        const EvidenceItem(id: '4', description: 'Rekan Kerja', type: EvidenceType.witnessStatement),
      ];
      final res = StatutoryEvidenceEvaluator.evaluateReadiness(items);
      expect(res.score, 100);
      expect(res.status, EvidenceReadinessStatus.readyForFiling);
    });
  });

  group('IntakeEngine — Offline Triage', () {
    test('detects labor dispute and extracts known facts', () {
      const story = 'Saya bekerja di PT ABC selama 3 tahun dan kemarin di-PHK sepihak tanpa pesangon oleh HRD. Mohon segera bantu saya.';
      final res = IntakeEngine.processStory(story);

      expect(res.category, DisputeCategory.labor);
      expect(res.knownFacts.isNotEmpty, true);
      expect(res.urgencyLevel, UrgencyLevel.urgent);
    });

    test('detects physical danger / violence and marks critical emergency', () {
      const dangerStory = 'Ada ancaman kekerasan fisik dan pemukulan oleh debt collector di rumah saya.';
      final isEmergency = IntakeEngine.checkEmergency(dangerStory);
      expect(isEmergency, true);
    });
  });
}
