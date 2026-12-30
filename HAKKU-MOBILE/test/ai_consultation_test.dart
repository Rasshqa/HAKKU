import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hakku_mobile/core/theme/app_theme.dart';
import 'package:hakku_mobile/domain/ai/ai_legal_service.dart';
import 'package:hakku_mobile/features/consultation/consultation_screen.dart';

void main() {
  group('AiLegalService Unit Tests', () {
    test('masks split identifiers before sending messages', () {
      final clean = AiLegalService.scrubPii(
          'Saya bernama Warga Uji, tinggal di Melati, OTP 1 2 3 4, '
          'demo [at] mail [dot] test, 0812/3456\n7812, rek 1234_5678, upah 6 juta');
      expect(clean,
          isNot(matches(RegExp(r'Warga|Melati|1 2|demo|0812|7812|1234|5678'))));
      expect(clean, contains('upah 6 juta'));
      for (final claim in [
        'Ｐａｓａｌ999',
        'Menurut hukum Anda pasti menang',
        'Pergub 999/2099',
        'U.U. 999',
        'https://invalid.test'
      ]) {
        expect(
            AiLegalService.reviewDirectReply(claim), contains('disembunyikan'));
      }
    });
    test('masks fragments and withholds adjacent legal claims', () {
      final safe = AiLegalService.scrubTurns([
        'NIK 32104567',
        '12348765, gaji 6 juta',
        'CVV 489, nama ibu kandung Bunga, demo at contoh dot test'
      ]);
      expect(safe.join(' '),
          isNot(matches(RegExp('32104567|12348765|489|Bunga|demo'))));
      expect(safe.join(' '), contains('gaji 6 juta'));
      expect(
          AiLegalService.reviewDirectReply(
              'Anda otomatis berhak.\nAmbil hadiah.'),
          isNot(contains('hadiah')));
    });
    test('unverified direct Gemini references are withheld', () {
      final result = AiLegalService.reviewDirectReply(
          'Simpan bukti.\n**Pasal** 9999 UU 123/2099 menjamin kemenangan.');
      expect(result, contains('Simpan bukti.'));
      expect(result, isNot(contains('9999')));
      expect(
          AiLegalService.reviewDirectReply(
              'Peraturan Pemerintah Nomor 999 Tahun 2099'),
          isNot(contains('2099')));
      expect(result, contains('disembunyikan'));
    });
    test('masks compact field labels and formatted phone numbers', () {
      final redacted = AiLegalService.scrubPii(
        'Nama saya:Warga Uji, alamat saya:Rumah Sintetis, +62 812.5555.1111, HK-2027-ABCDEF',
      );
      expect(redacted, isNot(matches(RegExp('Warga|Rumah|812|ABCDEF'))));
      expect(
          AiLegalService.scrubPii('Paspor: A12345678, rekening: 000000001111'),
          isNot(contains('12345678')));
      final variants = AiLegalService.scrubPii(
          'norek: １２３４５６７８, NIK ٣١٧٤٠٥١٢٠٣٩٠٠٠١, w\u2060arga@example.test, gaji 6 juta');
      expect(variants, isNot(matches(RegExp('1234|3174|example|３|٣'))));
      expect(variants, contains('gaji 6 juta'));
      final grouped =
          AiLegalService.scrubPii('Tujuan 123 456 7890, SWIFT: ABCDIDJA');
      expect(grouped, isNot(matches(RegExp(r'.*(123|7890|ABCD).*'))));
      expect(AiLegalService.reviewDirectReply('Surat Edaran 999 Tahun 2099'),
          isNot(contains('2099')));
      final bare =
          AiLegalService.scrubPii('Transfer ke 1234567890, gaji 6500000');
      expect(bare, isNot(contains('1234567890')));
      expect(bare, contains('6500000'));
      final extra = AiLegalService.scrubPii(
          'OTP:512678, password: latihan-rahasia, 12345678\u200B90123456');
      expect(extra, isNot(contains('512678')));
      expect(extra, isNot(contains('latihan-rahasia')));
      expect(extra, isNot(contains('12345678')));
    });

    test('outgoing messages mask synthetic identifiers and keep pay facts', () {
      const story = 'Nama saya Warga Sintetis, alamat rumah Jalan Merah, '
          '3174051203900001, 12.345.678.9-123.456, demo@example.test, '
          '081234567890, rekening 1234567890, penerima Warga Uji; '
          'upah 6 juta termasuk tunjangan tetap';
      final redacted = AiLegalService.scrubPii(story);
      for (final value in [
        'Warga',
        'Merah',
        '317405',
        '12.345',
        'demo@',
        '081234',
        '1234567890'
      ]) {
        expect(redacted, isNot(contains(value)));
      }
      expect(redacted, contains('upah 6 juta termasuk tunjangan tetap'));
    });

    test('streamReply streams chunks with accurate labor law references',
        () async {
      final history = <ConsultationMessage>[];
      final chunks = <String>[];
      String? lastStatus;

      final stream = AiLegalService.streamReply(
        history: history,
        currentMessage: 'Saya kena PHK sepihak tanpa pesangon',
        onStatusUpdate: (s) => lastStatus = s,
      );

      await for (final chunk in stream) {
        chunks.add(chunk);
      }

      expect(chunks, isNotEmpty);
      expect(lastStatus, isNotNull);

      final finalOutput = chunks.last;
      expect(finalOutput, contains('Pasal 40 PP No. 35 Tahun 2021'));
      expect(finalOutput, contains('Uang Pesangon'));
      expect(finalOutput, contains('Bipartit'));
    });

    test(
        'offline fraud guidance flags uncertainty and preserves reporting steps',
        () async {
      final chunks = <String>[];
      final stream = AiLegalService.streamReply(
        history: [],
        currentMessage: 'Saya tertipu transfer belanja online akun palsu',
      );

      await for (final chunk in stream) {
        chunks.add(chunk);
      }

      final finalOutput = chunks.last;
      expect(finalOutput, contains('aturan peralihan'));
      expect(finalOutput, isNot(contains('Pasal 378')));
      expect(finalOutput, isNot(contains('1x24')));
      expect(finalOutput, contains('Pasal 28'));
      expect(finalOutput, contains('UU No. 1 Tahun 2024'));
      expect(finalOutput, contains('CekRekening.id'));
    });

    test('offline collection guidance prioritizes safety without a verdict',
        () async {
      final output = await AiLegalService.streamReply(
        history: [],
        currentMessage: 'Gaji saya dipotong dan saya diancam penagih pinjol',
      ).last;
      expect(output, contains('tempat aman'));
      expect(output, isNot(contains('10/POJK')));
      expect(output, isNot(contains('adalah tindak pidana')));
    });

    test('streamReply stops streaming when cancelled with CancelToken',
        () async {
      final cancelToken = CancelToken();
      final chunks = <String>[];

      final stream = AiLegalService.streamReply(
        history: [],
        currentMessage: 'Bagaimana aturan sewa menyewa rumah deposit?',
        cancelToken: cancelToken,
      );

      int count = 0;
      await for (final chunk in stream) {
        chunks.add(chunk);
        count++;
        if (count >= 2) {
          cancelToken.cancel();
          break;
        }
      }

      expect(chunks.length, equals(2));
      expect(cancelToken.isCancelled, isTrue);
    });
  });

  group('ConsultationScreen Widget Tests', () {
    testWidgets('ConsultationScreen renders header and initial greeting',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 1920);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: const ConsultationScreen(),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('Tanya Hakki'), findsOneWidget);
      expect(
        find.byWidgetPredicate((w) =>
            w is RichText &&
            w.text.toPlainText().contains('Halo, saya Hakki.')),
        findsOneWidget,
      );
      expect(find.byType(TextField), findsOneWidget);

      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(milliseconds: 100));
    });

    testWidgets(
        'ConsultationScreen sends query and displays streaming response',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 1920);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: const ConsultationScreen(),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      // Enter question
      await tester.enterText(
        find.byType(TextField),
        'Perusahaan tidak mau bayar pesangon PHK',
      );
      await tester.pump();

      // Tap send
      await tester.tap(find.byIcon(Icons.send_rounded));
      await tester.pump();

      // Verify user bubble appears
      expect(
          find.text('Perusahaan tidak mau bayar pesangon PHK'), findsOneWidget);

      // Advance clock to allow stream chunks to arrive
      for (int i = 0; i < 15; i++) {
        await tester.pump(const Duration(milliseconds: 400));
      }

      expect(
        find.byWidgetPredicate((w) =>
            w is RichText &&
            w.text.toPlainText().contains('Pasal 40 PP No. 35 Tahun 2021')),
        findsOneWidget,
      );

      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(milliseconds: 100));
    });
  });
}
