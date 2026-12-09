import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// Model kasus tersimpan secara lokal (Hive terenkripsi AES-256)
class LocalCaseRecord {
  final String caseCode;
  final String title;
  final String category;
  final String categoryLabel;
  final String urgencyLevel;
  final String originalStory;
  final String status;
  final DateTime createdAt;
  final List<String> knownFacts;
  final List<String> unknownFacts;
  final List<String> checklist;
  final List<int> completedChecklistIndices;

  LocalCaseRecord({
    required this.caseCode,
    required this.title,
    required this.category,
    required this.categoryLabel,
    required this.urgencyLevel,
    required this.originalStory,
    required this.status,
    required this.createdAt,
    required this.knownFacts,
    required this.unknownFacts,
    required this.checklist,
    this.completedChecklistIndices = const [],
  });

  Map<String, dynamic> toMap() => {
        'caseCode': caseCode,
        'title': title,
        'category': category,
        'categoryLabel': categoryLabel,
        'urgencyLevel': urgencyLevel,
        'originalStory': originalStory,
        'status': status,
        'createdAt': createdAt.toIso8601String(),
        'knownFacts': knownFacts,
        'unknownFacts': unknownFacts,
        'checklist': checklist,
        'completedChecklistIndices': completedChecklistIndices,
      };

  factory LocalCaseRecord.fromMap(Map<dynamic, dynamic> map) {
    return LocalCaseRecord(
      caseCode: map['caseCode'] as String,
      title: map['title'] as String,
      category: map['category'] as String,
      categoryLabel: map['categoryLabel'] as String,
      urgencyLevel: map['urgencyLevel'] as String,
      originalStory: map['originalStory'] as String,
      status: map['status'] as String,
      createdAt: DateTime.parse(map['createdAt'] as String),
      knownFacts: List<String>.from(map['knownFacts'] as List),
      unknownFacts: List<String>.from(map['unknownFacts'] as List),
      checklist: List<String>.from(map['checklist'] as List),
      completedChecklistIndices: map['completedChecklistIndices'] != null
          ? List<int>.from(map['completedChecklistIndices'] as List)
          : const [],
    );
  }

  LocalCaseRecord copyWith({
    String? status,
    List<String>? checklist,
    List<int>? completedChecklistIndices,
  }) {
    return LocalCaseRecord(
      caseCode: caseCode,
      title: title,
      category: category,
      categoryLabel: categoryLabel,
      urgencyLevel: urgencyLevel,
      originalStory: originalStory,
      status: status ?? this.status,
      createdAt: createdAt,
      knownFacts: knownFacts,
      unknownFacts: unknownFacts,
      checklist: checklist ?? this.checklist,
      completedChecklistIndices:
          completedChecklistIndices ?? this.completedChecklistIndices,
    );
  }
}

/// Wrapper Hive terenkripsi AES-256 dengan kunci di Android Keystore / iOS Keychain
/// Mematuhi UU Pelindungan Data Pribadi (UU PDP No. 27 Tahun 2022)
class LocalStorage {
  static const String _casesBoxName = 'hakku_cases_enc';
  static const String _settingsBoxName = 'hakku_settings_enc';
  static const String _encryptionKeyName = 'hakku_hive_aes256_key';
  static const String _geminiApiKeyStorage = 'hakku_gemini_api_key';
  static const String _googleIdTokenStorage = 'hakku_google_id_token';

  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
      synchronizable: false,
    ),
  );

  static Box? _casesBox;
  static Box? _settingsBox;
  static String? _cachedApiKey;
  static String? _cachedGoogleIdToken;

  /// Notifier reaktif agar daftar kasus (CasesListScreen / HomeScreen)
  /// langsung diperbarui setiap kali perkara disimpan, diubah, atau dihapus
  /// tanpa perlu logout/login ulang.
  static final ValueNotifier<int> casesRevision = ValueNotifier<int>(0);

  static void _notifyCasesChanged() {
    casesRevision.value++;
  }

  static Future<Uint8List?> _loadOrCreateEncryptionKey() async {
    try {
      final existing = await _secureStorage.read(key: _encryptionKeyName);
      if (existing != null && existing.isNotEmpty) {
        return base64Url.decode(existing);
      }
      final newKey = Hive.generateSecureKey();
      await _secureStorage.write(
        key: _encryptionKeyName,
        value: base64UrlEncode(newKey),
      );
      return Uint8List.fromList(newKey);
    } catch (_) {
      // Fallback for headless unit tests where platform channels are unavailable
      return null;
    }
  }

  /// Inisialisasi Hive terenkripsi — panggil di main()
  static Future<void> init() async {
    await Hive.initFlutter();
    final keyBytes = await _loadOrCreateEncryptionKey();
    final cipher = keyBytes != null ? HiveAesCipher(keyBytes) : null;

    _casesBox = await Hive.openBox(_casesBoxName, encryptionCipher: cipher);
    _settingsBox =
        await Hive.openBox(_settingsBoxName, encryptionCipher: cipher);

    try {
      _cachedApiKey = await _secureStorage.read(key: _geminiApiKeyStorage);
      _cachedGoogleIdToken =
          await _secureStorage.read(key: _googleIdTokenStorage);
    } catch (_) {
      _cachedApiKey = _settingsBox?.get('gemini_api_key') as String?;
    }
  }

  // ── Cases ──────────────────────────────────────────────────────────

  static Future<void> saveCase(LocalCaseRecord record) async {
    await _casesBox?.put(record.caseCode, record.toMap());
    _notifyCasesChanged();
  }

  static List<LocalCaseRecord> getAllCases() {
    if (_casesBox == null) return [];
    return _casesBox!.values
        .map((v) => LocalCaseRecord.fromMap(v as Map<dynamic, dynamic>))
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  }

  static LocalCaseRecord? getCase(String caseCode) {
    final v = _casesBox?.get(caseCode);
    if (v == null) return null;
    return LocalCaseRecord.fromMap(v as Map<dynamic, dynamic>);
  }

  static Future<void> deleteCase(String caseCode) async {
    await _casesBox?.delete(caseCode);
    _notifyCasesChanged();
  }

  // ── Intake Draft Auto-Save (Mencegah Kehilangan Progres) ──────────

  static Future<void> saveIntakeDraft({
    required String story,
    required int step,
    required Map<String, String?> clarifications,
  }) async {
    await _settingsBox?.put('intake_draft', {
      'story': story,
      'step': step,
      'clarifications': clarifications,
      'updatedAt': DateTime.now().toIso8601String(),
    });
  }

  static Map<String, dynamic>? getIntakeDraft() {
    final raw = _settingsBox?.get('intake_draft');
    if (raw is Map) {
      return Map<String, dynamic>.from(raw);
    }
    return null;
  }

  static Future<void> clearIntakeDraft() async {
    await _settingsBox?.delete('intake_draft');
  }

  // ── Persetujuan Kebijakan Privasi & Ketentuan Layanan (UU PDP) ────

  static bool hasAcceptedPrivacyPolicy() {
    return _settingsBox?.get('privacy_policy_accepted', defaultValue: false)
            as bool? ??
        false;
  }

  static String? getPrivacyPolicyAcceptedAt() {
    return _settingsBox?.get('privacy_policy_accepted_at') as String?;
  }

  static Future<void> setPrivacyPolicyAccepted(bool accepted) async {
    await _settingsBox?.put('privacy_policy_accepted', accepted);
    if (accepted) {
      await _settingsBox?.put(
        'privacy_policy_accepted_at',
        DateTime.now().toIso8601String(),
      );
    }
  }

  // ── Right to Erasure (UU PDP No. 27/2022) ─────────────────────────

  static Future<void> eraseAllData() async {
    await _casesBox?.clear();
    await _settingsBox?.clear();
    _cachedApiKey = null;
    try {
      await _secureStorage.delete(key: _geminiApiKeyStorage);
    } catch (_) {
      // Ignore in test environments
    }
    _notifyCasesChanged();
  }

  // ── Settings ────────────────────────────────────────────────────────

  static bool getBiometricEnabled() {
    return _settingsBox?.get('biometric_enabled', defaultValue: false) as bool? ??
        false;
  }

  static Future<void> setBiometricEnabled(bool value) async {
    await _settingsBox?.put('biometric_enabled', value);
  }

  static bool getOnboardingCompleted() {
    return _settingsBox?.get('onboarding_completed', defaultValue: false)
            as bool? ??
        false;
  }

  static Future<void> setOnboardingCompleted([bool value = true]) async {
    await _settingsBox?.put('onboarding_completed', value);
  }

  // ── Device / Local Profile Session ────────────────────────────────

  static bool isLoggedIn() {
    return _settingsBox?.get('is_logged_in', defaultValue: false) as bool? ??
        false;
  }

  static Future<void> setLoggedIn(
    bool value, {
    String? email,
    String? displayName,
    String? photoUrl,
  }) async {
    await _settingsBox?.put('is_logged_in', value);
    if (email != null) await _settingsBox?.put('user_email', email);
    if (displayName != null) {
      await _settingsBox?.put('user_display_name', displayName);
    }
    if (photoUrl != null) await _settingsBox?.put('user_photo_url', photoUrl);
  }

  static String? getUserEmail() {
    return _settingsBox?.get('user_email') as String?;
  }

  static String? getUserDisplayName() {
    return _settingsBox?.get('user_display_name') as String?;
  }

  static String? getGoogleIdToken() => _cachedGoogleIdToken;

  static Future<void> setGoogleIdToken(String? token) async {
    final cleaned = token?.trim();
    if (cleaned == null || cleaned.isEmpty) {
      _cachedGoogleIdToken = null;
      try {
        await _secureStorage.delete(key: _googleIdTokenStorage);
      } catch (_) {}
    } else {
      _cachedGoogleIdToken = cleaned;
      try {
        await _secureStorage.write(key: _googleIdTokenStorage, value: cleaned);
      } catch (_) {}
    }
  }

  static Future<void> logout() async {
    await _settingsBox?.put('is_logged_in', false);
    await _settingsBox?.delete('user_email');
    await _settingsBox?.delete('user_display_name');
    await _settingsBox?.delete('user_photo_url');
    await setGoogleIdToken(null);
  }

  // ── AI LLM Configuration ──────────────────────────────────────────

  static String getLlmModel() {
    final stored = _settingsBox?.get('llm_model', defaultValue: 'gemini-2.5-flash')
            as String? ??
        'gemini-2.5-flash';
    if (stored == 'gemini-3.8-flash' || stored.trim().isEmpty) {
      return 'gemini-2.5-flash';
    }
    return stored;
  }

  static Future<void> setLlmModel(String model) async {
    await _settingsBox?.put('llm_model', model);
  }

  static String? getGeminiApiKey() {
    return _cachedApiKey;
  }

  static Future<void> setGeminiApiKey(String? key) async {
    final cleaned = key?.trim();
    if (cleaned == null || cleaned.isEmpty) {
      _cachedApiKey = null;
      try {
        await _secureStorage.delete(key: _geminiApiKeyStorage);
      } catch (_) {}
      await _settingsBox?.delete('gemini_api_key');
    } else {
      _cachedApiKey = cleaned;
      try {
        await _secureStorage.write(key: _geminiApiKeyStorage, value: cleaned);
      } catch (_) {
        await _settingsBox?.put('gemini_api_key', cleaned);
      }
    }
  }

  // ── Saved Consultation Sessions (Terenkripsi AES-256) ──────────────

  static List<Map<String, dynamic>> getSavedConsultations() {
    final raw = _settingsBox?.get('saved_consultations') as String?;
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw) as List<dynamic>;
      return decoded
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> saveConsultationSession(
      Map<String, dynamic> session) async {
    final list = getSavedConsultations();
    final id = session['id'] as String? ?? '';
    list.removeWhere((item) => item['id'] == id);
    list.insert(0, session);
    final trimmed = list.take(30).toList();
    await _settingsBox?.put('saved_consultations', jsonEncode(trimmed));
  }

  static Future<void> deleteConsultationSession(String id) async {
    final list = getSavedConsultations();
    list.removeWhere((item) => item['id'] == id);
    await _settingsBox?.put('saved_consultations', jsonEncode(list));
  }
}
