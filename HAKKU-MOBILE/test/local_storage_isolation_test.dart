import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hakku_mobile/core/storage/local_storage.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:hakku_mobile/domain/ai/ai_legal_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('switching accounts isolates cases, drafts, saved chats and API keys',
      () async {
    final tmp = await Directory.systemTemp.createTemp('hakku_storage_');
    FlutterSecureStorage.setMockInitialValues({});
    Hive.init(tmp.path);
    addTearDown(() async {
      await Hive.close();
      await tmp.delete(recursive: true);
    });
    await LocalStorage.openEncryptedBoxes();
    await LocalStorage.setLoggedIn(true,
        email: 'a@example.test', googleIdToken: 'synthetic-account-a');
    final before = LocalStorage.sessionRevision;
    await LocalStorage.saveCase(LocalCaseRecord(
      caseCode: 'SIM-A',
      title: 'Perkara A',
      category: 'labor',
      categoryLabel: 'Pekerja',
      urgencyLevel: 'normal',
      originalStory: 'Contoh sintetis',
      status: 'active',
      createdAt: DateTime.utc(2026),
      knownFacts: [],
      unknownFacts: [],
      checklist: [],
    ));
    await LocalStorage.applyConfirmedStatus('SIM-A', 'resolved', before);
    await LocalStorage.applyConfirmedStatus('SIM-A', 'closed', before - 1);
    expect(LocalStorage.getCase('SIM-A')?.status, 'resolved');
    await LocalStorage.saveIntakeDraft(
        story: 'Contoh', step: 1, clarifications: {});
    await LocalStorage.saveConsultationSession(
        {'id': 'qa', 'title': 'Simulasi'});
    await LocalStorage.setGeminiApiKey('qa-only');
    final delayed = AiLegalService.streamReply(
      history: [],
      currentMessage: 'Contoh perkara sintetis',
    ).toList();
    await Future<void>.delayed(Duration.zero);
    await LocalStorage.logout();
    expect(await delayed, isEmpty);
    expect(LocalStorage.sessionRevision, greaterThan(before));
    expect(LocalStorage.getGoogleIdToken(), isNull);
    await LocalStorage.setLoggedIn(true, email: 'b@example.test');
    expect(LocalStorage.getAllCases(), isEmpty);
    expect(LocalStorage.getCase('SIM-A'), isNull);
    expect(LocalStorage.getGeminiApiKey(), isNull);
    expect(LocalStorage.getSavedConsultations(), isEmpty);
    expect(LocalStorage.getIntakeDraft(), isNull);
    await LocalStorage.deleteCase('SIM-A');
    await LocalStorage.logout();
    await LocalStorage.setLoggedIn(true,
        email: 'a@example.test', googleIdToken: 'synthetic-account-a');
    await Hive.close();
    await LocalStorage.openEncryptedBoxes();
    expect(LocalStorage.getAllCases().single.caseCode, 'SIM-A');
    expect(LocalStorage.getGeminiApiKey(), 'qa-only');
    expect(LocalStorage.getSavedConsultations().single['id'], 'qa');
    expect(LocalStorage.getIntakeDraft()?['story'], 'Contoh');
    expect(LocalStorage.getGoogleIdToken(), 'synthetic-account-a');
    await Future.wait([
      LocalStorage.setLoggedIn(true,
          email: 'b@example.test', googleIdToken: 'synthetic-account-b'),
      LocalStorage.setLoggedIn(true, email: 'lokal@perangkat.hakku'),
    ]);
    expect(LocalStorage.getGoogleIdToken(), isNull);
    expect(LocalStorage.getAllCases(), isEmpty);
    await Hive.close();
    await LocalStorage.openEncryptedBoxes();
    expect(LocalStorage.getGoogleIdToken(), isNull);
    expect(LocalStorage.getUserEmail(), 'lokal@perangkat.hakku');
    await LocalStorage.eraseAllData();
    expect(LocalStorage.getGoogleIdToken(), isNull);
    expect(LocalStorage.getGeminiApiKey(), isNull);
    expect(LocalStorage.isLoggedIn(), isFalse);
    await Hive.close();
    await LocalStorage.openEncryptedBoxes();
    await LocalStorage.setLoggedIn(true, email: 'a@example.test');
    expect(LocalStorage.getAllCases(), isEmpty);
    expect(LocalStorage.getSavedConsultations(), isEmpty);
    expect(LocalStorage.getIntakeDraft(), isNull);
    expect(LocalStorage.getGeminiApiKey(), isNull);
    await Hive.close();
    FlutterSecureStorage.setMockInitialValues({});
    await expectLater(LocalStorage.openEncryptedBoxes(), throwsStateError);
    expect(Hive.isBoxOpen('hakku_cases_enc'), isFalse);
  });
}
