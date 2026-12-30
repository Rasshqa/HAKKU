import 'dart:async';
import 'dart:convert';
import 'package:dio/dio.dart';
import '../../core/constants/api_endpoints.dart';
import '../../core/storage/local_storage.dart';
import 'agent_action.dart';

/// Role pesan chat konsultasi hukum
enum ChatRole {
  user,
  assistant,
  system;

  String toApiRole() {
    switch (this) {
      case ChatRole.user:
        return 'user';
      case ChatRole.assistant:
        return 'model';
      case ChatRole.system:
        return 'system';
    }
  }
}

/// Struktur data pesan konsultasi
class ConsultationMessage {
  final ChatRole role;
  final String content;
  final DateTime timestamp;
  final List<String>? citedArticles;
  final String? suggestedAction;
  final List<AgentActionCard> actions;
  final AgentPlan? agentPlan;
  final List<AgentApprovalGate> approvalGates;

  ConsultationMessage({
    required this.role,
    required this.content,
    DateTime? timestamp,
    this.citedArticles,
    this.suggestedAction,
    this.actions = const [],
    this.agentPlan,
    this.approvalGates = const [],
  }) : timestamp = timestamp ?? DateTime.now();

  bool get isUser => role == ChatRole.user;
}

/// Layanan AI Paralegal Cerdas HAKKU
/// Mengintegrasikan Google Gemini LLM (Streaming) dengan Fallback ke
/// Local High-Precision Legal Reasoning Engine berstandar hukum positif Indonesia.
class AiLegalService {
  AiLegalService._();

  static const String systemPrompt = '''
Anda adalah "Hakki si Kancil", Asisten Paralegal & Sahabat Sadar Hukum Warga Indonesia di platform HAKKU.
Karakter Anda: Cerdas, berwibawa, penuh empati, solutif, dan menjunjung tinggi kejujuran hukum.
Anda berbicara dengan bahasa Indonesia yang ramah, santun, lugas, dan mudah dipahami masyarakat awam, namun memiliki presisi ketajaman analisis hukum seorang paralegal profesional.

MISI ANDA:
1. Memvalidasi situasi warga dengan empati tanpa menghakimi.
2. Membedah duduk perkara & menjelaskan hak-hak warga berdasarkan hukum positif Republik Indonesia.
3. Pisahkan ringkasan cerita, interpretasi sementara dan saran. Jangan kutip nomor pasal atau peraturan dari ingatan.
4. Memberikan rekomendasi bukti-bukti krusial yang harus diamankan (chat WhatsApp, mutasi rekening, slip gaji, surat resmi).
5. Memandu langkah nyata bertahap: Musyawarah Damai -> Bipartit -> Somasi Tertulis -> Pengaduan ke Instansi Berwenang (Disnaker/OJK/Kominfo/Polri) -> Pendampingan LBH.

PANTANGAN:
- Jangan gunakan formatting berlebihan yang mengganggu keterbacaan.
- Selalu ingatkan bahwa konsultasi ini adalah telaah paralegal awal, bukan kuasa hukum beracara di persidangan.
''';

  static String reviewDirectReply(String reply) {
    final citation = RegExp(
      r'\b(?:(?:secara|demi)\s+hukum|(?:menurut|berdasarkan)\s+(?:ketetapan|putusan|surat|konstitusi|yurisprudensi)|(?:wajib|harus)\s+(?:membayar|mengganti|menyerahkan|dipidana)|(?:terbukti|otomatis)\s+(?:bersalah|sah|melanggar|berhak)|(?:terancam|diancam|dijatuhi)\s+(?:hukuman|pidana|denda)|(?:batal|tidak sah)\s+demi|(?:peraturan|regulasi|hukum)\s+(?:menyatakan|mengatur|menentukan)|(?:pasal|ayat|uu|pp)\s*[:.-]?\s*\d+[a-z]*|u[\s.]+u|p[\s.]+p|(?:pasal|uu|pp)\d+\w*|peraturan\s+\w+|permen\w*|pergub|perwali|perbup|perkap|perkaba\w*|keputusan\s+\w+|putusan|klausul\s+\d+|jo\.\s*pasal|(?:menurut|berdasarkan|sesuai)\s+(?:ketentuan|hukum|aturan|regulasi)|(?:hukum|aturan|regulasi)\s+(?:mewajibkan|melarang|menjamin|menetapkan)|(?:pasti|dijamin)\s+(?:menang|berhasil|berhak)|https?://|pasal|ayat|uu(?:d)?|undang[- ]undang|pp|perda|sema|surat\s+edaran|keppres|inpres|skep|kepmen\w*|yurisprudensi|pojk|perpu|perppu|perpres|perma|kuh(?:ap|p(?:erdata)?))\b',
      caseSensitive: false,
    );
    final lines = reply.split('\n');
    final flagged = lines.any((line) => citation.hasMatch(line
        .replaceAllMapped(RegExp(r'[！-～]'),
            (match) => String.fromCharCode(match[0]!.codeUnitAt(0) - 0xfee0))
        .replaceAll(
            RegExp(r'[*_\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]'),
            '')));
    if (!flagged) return reply;
    return [
      'Simpan bukti. Utamakan keselamatan saat mengumpulkan dokumen.',
      'Rujukan hukum yang belum dapat diperiksa disembunyikan. Periksa aturan dan tanggal kejadian bersama pendamping hukum.'
    ].join('\n').trim();
  }

  static String scrubPii(String input) {
    var result = input
        .replaceAll(
            RegExp(r'[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]'),
            '')
        .replaceAllMapped(RegExp(r'[！-～]'),
            (match) => String.fromCharCode(match[0]!.codeUnitAt(0) - 0xfee0))
        .replaceAllMapped(RegExp(r'[٠-٩۰-۹]'),
            (match) => (match[0]!.codeUnitAt(0) % 16).toString());
    result = result.replaceAll(
        RegExp(
            r'\b(?:bearer|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|cvv|cvc|kode keamanan)\b["\s:=]+[^\s,;"}]+',
            caseSensitive: false),
        '[RAHASIA_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:nama ibu kandung|nama ayah|nama korban|nama pelapor|nama pemohon|nama tergugat|nama penggugat|tempat tanggal lahir|tanggal lahir|ttl|alamat ktp|alamat lengkap|alamat sekarang|berkediaman di|tinggal di)\b\s*[:=]?\s*[^,;!?\n"{}]+',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(r'[\w%+.-]{1,100}\s+(?:at|arroba)\s+[\w-]+(?:\s+dot\s+[\w-]+)+',
            caseSensitive: false),
        '[EMAIL_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:otp|pin|kode verifikasi)\s*[:=#-]?\s*\d(?:[\s.-]*\d){3,}\b',
            caseSensitive: false),
        '[RAHASIA_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'(?<![\w%+.-])[\w%+-]+(?:\s*\.\s*[\w%+-]+){0,20}\s*(?:@|\[at\]|\(at\))\s*[\w-]+(?:\s*(?:\.|\[dot\]|\(dot\))\s*[\w-]+)+',
            caseSensitive: false),
        '[EMAIL_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:nama saya adalah|saya bernama|nama saya|nama lengkap|tinggal di|beralamat di|berdomisili di|tempat tinggal|alamat surel|nama pemegang rekening)\s*[:=]?\s*[^,;!?\n"{}]{2,240}',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:nik|npwp|ktp|kk|bpjs|norek|rek(?:ening)?|telepon|ponsel|hp|wa)\b\s*[:=#.-]?\s*(?=\+?[\d\s()._\/–—-]*[_\/–—\n])\+?\d(?:[\s()._\/–—-]*\d){5,}\b',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'(?<!\d)(?=\d(?:[ \t().-]*\d){0,19}[ \t().-]*[\r\n_\/–—])\d(?:[\s()._\/–—-]*\d){8,}',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:no\.?\s*(?:rek(?:ening)?|hp|telp)|norek|rekening|nik|npwp|ktp|kk|iban|bca|bni|bri|mandiri|bsi|cimb|danamon)\b\s*[:=#.-]?\s*(?:\+?62\s*)?(?:\d[ ().-]?){6,21}\d\b',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
      RegExp(
          r'\b(?:otp|pin|password|kata sandi|kode verifikasi|token akses)(?:\s*[:=#-]\s*|\s+)[^,;\s]{4,120}',
          caseSensitive: false),
      '[RAHASIA_DISAMARKAN]',
    );
    result = result.replaceAll(
        RegExp(r'\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b'),
        '[NPWP_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(
            r'\b(?:nomor rekening|rekening|rek\.?|bca|bri|bni|mandiri)\s*[:#-]?\s*\d[\d -]{7,18}\d\b',
            caseSensitive: false),
        '[REKENING_DISAMARKAN]');
    result = result.replaceAll(RegExp(r'\b\d{16}\b'), '[NIK_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(r'\b(?:\d[ .-]?){14,17}\d\b'), '[IDENTITAS_DISAMARKAN]');
    result = result.replaceAll(
      RegExp(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b'),
      '[EMAIL_DISAMARKAN]',
    );
    result = result.replaceAll(
      RegExp(r'(?:\+62|62|0)8[1-9][0-9\-\s]{7,13}\b'),
      '[NOMOR_HP_DISAMARKAN]',
    );
    result = result.replaceAll(
      RegExp(
          r'\b(?:nama(?: saya| lengkap| pihak| klien)?|alamat(?: saya| rumah| domisili)?|domisili|penerima|pengirim|pemilik akun|atas nama|a\.n\.|jalan|jl\.)(?:\s*[:=]\s*|\s+)[^,;!?\n"{}]{2,240}',
          caseSensitive: false),
      '[IDENTITAS_DISAMARKAN]',
    );
    result = result.replaceAll(
        RegExp(r'(?:\+?62[ .-]?(?:\(0\))?|0)[ .-]?8[1-9](?:[ .-]?\d){7,12}\b'),
        '[NOMOR_HP_DISAMARKAN]');
    result = result.replaceAll(
        RegExp(r'\b(?:HK|HAKKU)-\d{4}-[A-Z0-9]{4,20}\b', caseSensitive: false),
        '[KODE_KASUS]');
    result = result.replaceAll(
      RegExp(
          r'\b(?:nik|npwp|nomor rekening|rek\.?|nomor rek\.?|kk|ktp|nomor kartu|paspor)(?:\s*[:=#-]\s*|\s+)(?:[a-z]\s*)?\d[\d. -]{5,23}\d\b',
          caseSensitive: false),
      '[IDENTITAS_DISAMARKAN]',
    );
    result = result.replaceAll(
        RegExp(
            r'\b(?:nomor\s+)?(?:bpjs|nokk|no\s*kk|npwp|nik|ktp|rekening|norek|no\.?\s*rek|no\.?\s*hp|whatsapp|telepon|ponsel|wa|hp)\b\s*(?:saya|adalah)?\s*[:=#.-]?\s*\+?\d(?:[\s()._\/–—-]*\d){3,}',
            caseSensitive: false),
        '[IDENTITAS_DISAMARKAN]');
    // Keep ambiguous long numbers local, even without an account label.
    return result
        .replaceAll(RegExp(r'\d(?:[ \t\u00a0.()-]{0,3}\d){8,}'),
            '[IDENTITAS_DISAMARKAN]')
        .replaceAll(
            RegExp(r'\b(?:iban|swift|bic)\s*[:=-]?\s*[a-z]{2}[a-z0-9]{6,32}\b',
                caseSensitive: false),
            '[IDENTITAS_DISAMARKAN]');
  }

  static List<String> scrubTurns(List<String> turns) {
    final start = RegExp(r'^[\s().+/_-]*\p{Nd}', unicode: true);
    final end = RegExp(r'\p{Nd}[\s().+/_-]*$', unicode: true);
    const hidden = '[IDENTITAS_DISAMARKAN]';
    return List.generate(turns.length, (i) {
      var text = turns[i];
      if (i > 0 && end.hasMatch(turns[i - 1]) && start.hasMatch(turns[i])) {
        text = text.replaceFirst(
            RegExp(r'^[\p{Nd}\s().+/_-]+', unicode: true), hidden);
      }
      if (i + 1 < turns.length &&
          end.hasMatch(turns[i]) &&
          start.hasMatch(turns[i + 1])) {
        text = text.replaceFirst(
            RegExp(r'[\p{Nd}\s().+/_-]+$', unicode: true), hidden);
      }
      return scrubPii(text);
    });
  }

  static List<String> _recentUserTurns(
      List<ConsultationMessage> history, String current, int limit) {
    final messages = [
      for (final m in history)
        if (m.role == ChatRole.user) m.content,
      if (history.isEmpty ||
          history.last.role != ChatRole.user ||
          history.last.content.trim() != current.trim())
        current,
    ];
    final safe = scrubTurns(messages);
    return safe.length > limit ? safe.sublist(safe.length - limit) : safe;
  }

  static Stream<String> streamReply({
    String? sessionId,
    required List<ConsultationMessage> history,
    required String currentMessage,
    void Function(String status)? onStatusUpdate,
    void Function(List<AgentActionCard> actions)? onActionsReceived,
    void Function(AgentPlan? plan, List<AgentApprovalGate> gates)?
        onWorkflowReceived,
    void Function(String notice)? onSessionLimitExceeded,
    CancelToken? cancelToken,
  }) async* {
    final session = LocalStorage.sessionRevision;
    final apiKey = LocalStorage.getGeminiApiKey();
    final modelName = LocalStorage.getLlmModel();

    onStatusUpdate?.call('Menganalisis duduk perkara...');
    await Future.delayed(const Duration(milliseconds: 100));

    if (session != LocalStorage.sessionRevision ||
        cancelToken?.isCancelled == true) {
      return;
    }
    if (modelName != 'offline-engine') {
      onStatusUpdate?.call('Menghubungkan ke Hakki AI Cloud (PII tersamar)...');
      final cloudResult = await _fetchFromHakkuCloud(
        sessionId: sessionId,
        history: history,
        currentMessage: currentMessage,
        cancelToken: cancelToken,
      );

      if (session != LocalStorage.sessionRevision ||
          cancelToken?.isCancelled == true) {
        return;
      }
      if (cloudResult != null && cloudResult.reply.trim().isNotEmpty) {
        if (cloudResult.limitExceeded) {
          onSessionLimitExceeded?.call(
            'Batas 15 sesi tanya-jawab di server telah tercapai. Percakapan Anda otomatis disimpan ke Riwayat.',
          );
        }
        if (cloudResult.actions.isNotEmpty) {
          onActionsReceived?.call(cloudResult.actions);
        }
        if (cloudResult.agentPlan != null ||
            cloudResult.approvalGates.isNotEmpty) {
          onWorkflowReceived?.call(
            cloudResult.agentPlan,
            cloudResult.approvalGates,
          );
        }
        onStatusUpdate?.call('Menyusun jawaban hukum...');
        yield* _emitWordStream(cloudResult.reply.trim(),
            cancelToken: cancelToken);
        return;
      }
    }

    if (session != LocalStorage.sessionRevision ||
        cancelToken?.isCancelled == true) {
      return;
    }
    if (const bool.fromEnvironment('HAKKU_ALLOW_GEMINI_FALLBACK') &&
        modelName != 'offline-engine' &&
        apiKey != null &&
        apiKey.trim().isNotEmpty &&
        apiKey != 'your_api_key_here') {
      onStatusUpdate?.call('Menghubungkan ke $modelName (PII tersamar)...');
      final controller = StreamController<String>();
      _streamFromGemini(
        apiKey: apiKey.trim(),
        modelName: modelName,
        history: history,
        currentMessage: currentMessage,
        controller: controller,
        cancelToken: cancelToken,
      );

      var emittedAny = false;
      try {
        await for (final chunk in controller.stream) {
          emittedAny = true;
          if (session != LocalStorage.sessionRevision) return;
          yield* _emitWordStream(reviewDirectReply(chunk),
              cancelToken: cancelToken);
        }
        if (emittedAny) return;
      } catch (_) {
        onStatusUpdate?.call(
            'Koneksi cloud terganggu, beralih ke mesin hukum offline...');
      }
    }

    onStatusUpdate?.call('Menyiapkan panduan luring...');
    await Future.delayed(const Duration(milliseconds: 140));

    onStatusUpdate?.call('Menyusun telaah & rekomendasi taktis...');
    if (session != LocalStorage.sessionRevision ||
        cancelToken?.isCancelled == true) {
      return;
    }
    final fullResponse = _generateLegalAnalysis(currentMessage);
    final offlineActions = AgentActionCard.buildOfflineFallback(currentMessage);
    if (offlineActions.isNotEmpty) {
      onActionsReceived?.call(offlineActions);
    }

    yield* _emitWordStream(fullResponse, cancelToken: cancelToken);
  }

  /// Stream token secara responsif setara LLM
  static Stream<String> _emitWordStream(
    String fullResponse, {
    CancelToken? cancelToken,
  }) async* {
    final words = fullResponse.split(' ');
    final buffer = StringBuffer();

    for (int i = 0; i < words.length; i++) {
      if (cancelToken?.isCancelled ?? false) break;

      buffer.write(words[i]);
      if (i < words.length - 1) {
        buffer.write(' ');
      }

      if (i % 3 == 0 || i == words.length - 1) {
        yield buffer.toString();
        await Future.delayed(const Duration(milliseconds: 18));
      }
    }
  }

  /// Panggilan ke HAKKU Cloud AI Backend (/api/consultation/chat -> 9router Eris-Kiro -> Gemini)
  static Future<
      ({
        String reply,
        List<AgentActionCard> actions,
        AgentPlan? agentPlan,
        List<AgentApprovalGate> approvalGates,
        bool limitExceeded,
      })?> _fetchFromHakkuCloud({
    String? sessionId,
    required List<ConsultationMessage> history,
    required String currentMessage,
    CancelToken? cancelToken,
  }) async {
    final token = LocalStorage.getGoogleIdToken();
    final dio = Dio(BaseOptions(
      baseUrl: ApiEndpoints.baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 38),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
      },
    ));

    final messagesPayload = [
      for (final text in _recentUserTurns(history, currentMessage, 15))
        {'role': 'user', 'content': text},
    ];

    try {
      final response = await dio.post<Map<String, dynamic>>(
        ApiEndpoints.consultationChat,
        data: {
          if (sessionId != null) 'sessionId': sessionId,
          'messages': messagesPayload,
          'mode': 'discussion',
        },
        cancelToken: cancelToken,
      );

      final data = response.data;
      if (data == null || data['success'] != true) return null;
      final payload = data['data'];
      if (payload is Map<String, dynamic>) {
        final reply = payload['reply'];
        final rawActions = payload['actions'];
        final parsedActions = <AgentActionCard>[];
        if (rawActions is List) {
          for (final item in rawActions) {
            if (item is Map) {
              parsedActions.add(
                AgentActionCard.fromJson(Map<String, dynamic>.from(item)),
              );
            }
          }
        }

        AgentPlan? parsedPlan;
        final rawPlan = payload['agentPlan'];
        if (rawPlan is Map) {
          parsedPlan = AgentPlan.fromJson(Map<String, dynamic>.from(rawPlan));
        }

        final parsedGates = <AgentApprovalGate>[];
        final rawGates = payload['approvalGates'];
        if (rawGates is List) {
          for (final item in rawGates) {
            if (item is Map) {
              parsedGates.add(
                AgentApprovalGate.fromJson(Map<String, dynamic>.from(item)),
              );
            }
          }
        }

        final rawTurnInfo = payload['turnInfo'];
        bool limitExceeded = false;
        if (rawTurnInfo is Map) {
          final currentTurn = rawTurnInfo['currentTurn'];
          final maxTurns = rawTurnInfo['maxTurns'];
          limitExceeded = rawTurnInfo['limitExceeded'] == true ||
              (rawTurnInfo['isLimitReached'] == true &&
                  currentTurn is num &&
                  maxTurns is num &&
                  currentTurn > maxTurns);
        }

        if (reply is String && reply.trim().isNotEmpty) {
          return (
            reply: reply.trim(),
            actions: parsedActions,
            agentPlan: parsedPlan,
            approvalGates: parsedGates,
            limitExceeded: limitExceeded,
          );
        }
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Mengeksekusi keputusan Human-in-the-Loop (approve/reject) ke backend /api/agent/execute
  static Future<Map<String, dynamic>?> executeApprovedAction({
    required String gateId,
    required String decision, // 'approve' | 'reject'
  }) async {
    if (decision != 'approve' && decision != 'reject') return null;
    final revision = LocalStorage.sessionRevision;
    final token = LocalStorage.getGoogleIdToken();
    if (token == null || token.isEmpty) return null;
    final dio = Dio(BaseOptions(
      baseUrl: ApiEndpoints.baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 20),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': 'Bearer $token',
      },
    ));

    try {
      final response = await dio.post<Map<String, dynamic>>(
        ApiEndpoints.agentExecute,
        data: {
          'gateId': gateId,
          'decision': decision,
        },
      );
      if (revision != LocalStorage.sessionRevision) return null;
      final data = response.data;
      if (data != null && data['success'] == true && data['data'] is Map) {
        return Map<String, dynamic>.from(data['data'] as Map);
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Panggilan streaming langsung ke Google Gemini API v1beta via Server-Sent Events
  static Future<void> _streamFromGemini({
    required String apiKey,
    required String modelName,
    required List<ConsultationMessage> history,
    required String currentMessage,
    required StreamController<String> controller,
    CancelToken? cancelToken,
  }) async {
    final dio = Dio(BaseOptions(
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 40),
    ));

    final url =
        'https://generativelanguage.googleapis.com/v1beta/models/$modelName:streamGenerateContent?alt=sse';

    final contents = [
      for (final text in _recentUserTurns(history, currentMessage, 6))
        {
          'role': 'user',
          'parts': [
            {'text': text}
          ]
        },
    ];

    final requestBody = {
      'system_instruction': {
        'parts': [
          {'text': systemPrompt}
        ]
      },
      'contents': contents,
      'generationConfig': {
        'temperature': 0.25,
        'topP': 0.85,
        'maxOutputTokens': 1500,
      },
    };

    try {
      final response = await dio.post<ResponseBody>(
        url,
        data: jsonEncode(requestBody),
        options: Options(
          responseType: ResponseType.stream,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
        ),
        cancelToken: cancelToken,
      );

      final fullAccumulated = StringBuffer();
      final stream = response.data?.stream;
      if (stream == null) {
        if (!controller.isClosed) {
          controller.addError(Exception('Empty SSE stream'));
          await controller.close();
        }
        return;
      }

      stream
          .map((chunk) => chunk.toList())
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .listen(
        (String line) {
          if (line.startsWith('data: ')) {
            final jsonStr = line.substring(6).trim();
            if (jsonStr.isEmpty) return;
            try {
              final data = jsonDecode(jsonStr) as Map<String, dynamic>;
              final candidates = data['candidates'] as List<dynamic>?;
              if (candidates != null && candidates.isNotEmpty) {
                final parts =
                    candidates[0]['content']?['parts'] as List<dynamic>?;
                if (parts != null && parts.isNotEmpty) {
                  final partText = parts[0]['text'] as String?;
                  if (partText != null) {
                    fullAccumulated.write(partText);
                  }
                }
              }
            } catch (_) {}
          }
        },
        onDone: () {
          if (controller.isClosed) return;
          if (fullAccumulated.isNotEmpty) {
            controller.add(fullAccumulated.toString());
          }
          controller.close();
        },
        onError: (e) {
          if (!controller.isClosed) {
            controller.addError(e);
            controller.close();
          }
        },
        cancelOnError: true,
      );
    } catch (e) {
      if (!controller.isClosed) {
        controller.addError(e);
        await controller.close();
      }
    }
  }

  static String _generateLegalAnalysis(String userQuery) {
    final lower = userQuery.toLowerCase();
    const notice =
        'Panduan luring. Periksa tanggal kejadian, aturan peralihan, '
        'dan dokumen Anda bersama pendamping hukum.';

    if (lower.contains('pinjol') ||
        lower.contains('debt collector') ||
        RegExp(r'\bdc\b').hasMatch(lower) ||
        lower.contains('sebar data') ||
        lower.contains('kontak darurat') ||
        lower.contains('teror') ||
        lower.contains('ancam')) {
      return '''$notice

Jika ada ancaman langsung, utamakan keselamatan. Cari tempat aman dan hubungi polisi atau orang yang Anda percaya bila aman untuk melakukannya.

Bukti yang bisa disimpan dengan aman
• Pesan ancaman, nomor penagih dan waktu panggilan.
• Nama aplikasi, perjanjian dan riwayat pengaduan.

Langkah berikutnya
Gunakan kanal resmi OJK untuk mengecek penyelenggara dan jalur pengaduan. Jangan memberikan OTP atau PIN. Penilaian atas ancaman atau penggunaan data memerlukan pemeriksaan isi pesan dan konteksnya. Apakah Anda sekarang berada di tempat aman?''';
    }

    if (lower.contains('phk') ||
        lower.contains('pecat') ||
        lower.contains('pesangon') ||
        lower.contains('bipartit') ||
        lower.contains('disnaker')) {
      return '''$notice

Apa alasan PHK dalam surat yang Anda terima, dan kapan surat itu diterima?

Dokumen yang perlu disiapkan
• Kontrak PKWT atau PKWTT, tanggal mulai dan akhir bekerja.
• Slip gaji yang memisahkan upah pokok, tunjangan tetap dan komponen lain.
• Pemberitahuan PHK dan catatan perundingan Bipartit.

Rujukan awal
Periksa Pasal 40 PP No. 35 Tahun 2021 untuk komponen Uang Pesangon. Jenis kontrak, masa kerja dan alasan PHK dapat mengubah perhitungan.

Langkah berikutnya
Catat tanggal penerimaan surat dan tanyakan segera kepada Disnaker atau pendamping tentang tenggat penolakan. Apakah sudah ada perundingan tertulis?''';
    }

    if (lower.contains('gaji') ||
        lower.contains('upah') ||
        lower.contains('lembur') ||
        lower.contains('ijazah') ||
        lower.contains('tunjangan') ||
        lower.contains('thr')) {
      return '''$notice

Catat periode kerja, jadwal pembayaran dan komponen upah atau dokumen yang dipersoalkan.

Bukti yang bisa disiapkan
• Kontrak, slip gaji, bukti pembayaran dan rekap presensi.
• Permintaan tertulis kepada perusahaan serta jawabannya.

Langkah berikutnya
Minta rincian tertulis dari perusahaan. Bawa dokumen ke Disnaker atau serikat pekerja bila perlu. Apa yang belum dibayar atau dokumen apa yang masih ditahan?''';
    }

    if (lower.contains('penipuan') ||
        lower.contains('tipu') ||
        lower.contains('transfer') ||
        lower.contains('apk') ||
        lower.contains('rekening') ||
        lower.contains('scam')) {
      return '''$notice

Segera hubungi bank lewat kanal resminya untuk melaporkan transaksi dan menanyakan pilihan pengamanan dana. Hasil penanganan bergantung pada pemeriksaan bank.

Simpan bukti
• Catat waktu transfer, nomor referensi dan urutan komunikasi.
• Simpan tangkapan layar serta tautan tanpa membuka kembali berkas mencurigakan.

Rujukan awal
Untuk transaksi elektronik, periksa apakah Pasal 28 ayat (1) dalam UU No. 1 Tahun 2024 relevan dengan isi informasi dan kerugian konsumen. Penilaian pidana memerlukan pemeriksaan tersendiri.

Langkah berikutnya
Tanyakan prosedur pengaduan ke bank atau kepolisian. Periksa kanal resmi sebelum menggunakan CekRekening.id. Kapan transaksi terjadi dan apakah bank sudah merespons?''';
    }

    if (lower.contains('sewa') ||
        lower.contains('kontrak sewa') ||
        lower.contains('rumah') ||
        lower.contains('tanah') ||
        lower.contains('deposit') ||
        lower.contains('usir')) {
      return '''$notice

Periksa klausul tentang jangka waktu, pengakhiran sewa dan pengembalian deposit. Besaran pengembalian bergantung pada isi perjanjian, bukti pembayaran dan kondisi objek sewa.

Langkah berikutnya
Simpan salinan perjanjian, foto serah terima dan kuitansi. Bila aman, minta rincian tertulis untuk setiap potongan. Apa yang disepakati mengenai deposit dan kapan sewa berakhir?''';
    }

    if (lower.contains('barang') ||
        lower.contains('rusak') ||
        lower.contains('garansi') ||
        lower.contains('konsumen') ||
        lower.contains('uang kembali') ||
        lower.contains('refund')) {
      return '''$notice

Kumpulkan bukti pembelian, uraian barang saat ditawarkan, ketentuan garansi dan foto kerusakan.

Langkah berikutnya
Sampaikan keluhan tertulis kepada penjual dan simpan jawabannya. Bila perlu, tanyakan kepada BPSK setempat apakah sengketa Anda termasuk kewenangannya. Pilihan penyelesaian bergantung pada jenis transaksi dan bukti. Apa tanggapan terakhir penjual?''';
    }

    return '''$notice

Informasi yang tersedia belum cukup untuk memilih dasar hukum.

Bila aman, buat catatan singkat berisi tanggal kejadian, hubungan para pihak dan tujuan Anda. Simpan dokumen asli. Hindari mencantumkan identitas lengkap atau nomor rekening di sini.

Peristiwa apa yang terjadi dan adakah surat dengan batas waktu yang perlu segera diperiksa?''';
  }
}
