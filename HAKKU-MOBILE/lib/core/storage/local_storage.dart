import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:hive_flutter/hive_flutter.dart';
import '../services/notification_service.dart';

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
/// Batas akun diterapkan di penyimpanan lokal dan saat sinkronisasi.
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

  // Invalidate delayed responses on logout or account switch.
  static int _sessionRevision = 0;
  static int get sessionRevision => _sessionRevision;

  static Future<Uint8List> _loadOrCreateEncryptionKey() async {
    final existing = await _secureStorage.read(key: _encryptionKeyName);
    if (existing != null && existing.isNotEmpty) {
      final bytes = base64Url.decode(existing);
      if (bytes.length != 32) throw StateError('Invalid local storage key');
      return bytes;
    }
    if (await Hive.boxExists(_casesBoxName) ||
        await Hive.boxExists(_settingsBoxName)) {
      throw StateError('Existing archive key unavailable');
    }
    final bytes = Uint8List.fromList(Hive.generateSecureKey());
    await _secureStorage.write(
        key: _encryptionKeyName, value: base64UrlEncode(bytes));
    return bytes;
  }

  static Future<void> init() async {
    await Hive.initFlutter();
    await openEncryptedBoxes();
  }

  @visibleForTesting
  static Future<void> openEncryptedBoxes() async {
    final key = await _loadOrCreateEncryptionKey();
    _casesBox = await Hive.openBox(_casesBoxName,
        encryptionCipher: HiveAesCipher(key), crashRecovery: false);
    _settingsBox = await Hive.openBox(_settingsBoxName,
        encryptionCipher: HiveAesCipher(key), crashRecovery: false);
    _cachedApiKey = null;
    _cachedGoogleIdToken = null;
    if (!isLoggedIn()) return;
    // Legacy records without an owner stay isolated until an explicit recovery.
    final email = getUserEmail();
    if (email == null || email.isEmpty) {
      await logout();
      return;
    }
    await _ensureAccount(email);
    _cachedApiKey = _settingsBox?.get(_scoped('gemini_api_key')) as String?;
    if (_settingsBox?.get('has_cloud_session') == true) {
      _cachedGoogleIdToken =
          await _secureStorage.read(key: _googleIdTokenStorage);
    }
  }

  // Owner mappings live inside the encrypted settings box. Hive keys use opaque IDs.
  static String _scoped(String field) {
    final email = getUserEmail()?.trim().toLowerCase();
    if (!isLoggedIn() || email == null || email.isEmpty) {
      return 'signed_out:$field';
    }
    final profiles = _settingsBox?.get('profiles') as Map?;
    final id = profiles?[email] as String?;
    if (id == null) return 'locked:$field';
    return '$id:$field';
  }

  static Future<void> _ensureAccount(String email) async {
    final settings = _settingsBox;
    if (settings == null) return;
    final owner = email.trim().toLowerCase();
    final profiles =
        Map<String, String>.from(settings.get('profiles') as Map? ?? {});
    if (!profiles.containsKey(owner)) {
      profiles[owner] =
          base64UrlEncode(Hive.generateSecureKey()).substring(0, 22);
      await settings.put('profiles', profiles);
    }
  }

  // ── Cases ──────────────────────────────────────────────────────────

  static Future<void> saveCase(LocalCaseRecord record) async {
    if (!isLoggedIn()) throw StateError('Local session required');
    await _casesBox!.put(_scoped(record.caseCode), record.toMap());
    _notifyCasesChanged();
  }

  static List<LocalCaseRecord> getAllCases() {
    if (_casesBox == null) return [];
    if (!isLoggedIn()) return [];
    final prefix = _scoped('');
    return _casesBox!.keys
        .where((key) => key is String && key.startsWith(prefix))
        .map((key) => _casesBox!.get(key))
        .map((v) => LocalCaseRecord.fromMap(v as Map<dynamic, dynamic>))
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  }

  static Future<void> applyConfirmedStatus(String code, String status, int revision) async {
    if (revision != sessionRevision) return;
    final record = getCase(code);
    if (record != null) await saveCase(record.copyWith(status: status));
  }

  static LocalCaseRecord? getCase(String caseCode) {
    if (!isLoggedIn()) return null;
    final v = _casesBox?.get(_scoped(caseCode));
    if (v == null) return null;
    return LocalCaseRecord.fromMap(v as Map<dynamic, dynamic>);
  }

  static Future<void> deleteCase(String caseCode) async {
    await _casesBox?.delete(_scoped(caseCode));
    _notifyCasesChanged();
  }

  // ── Intake Draft Auto-Save (Mencegah Kehilangan Progres) ──────────

  static Future<void> saveIntakeDraft({
    required String story,
    required int step,
    required Map<String, String?> clarifications,
  }) async {
    if (!isLoggedIn()) return;
    await _settingsBox?.put(_scoped('intake_draft'), {
      'story': story,
      'step': step,
      'clarifications': clarifications,
      'updatedAt': DateTime.now().toIso8601String(),
    });
  }

  static Map<String, dynamic>? getIntakeDraft() {
    if (!isLoggedIn()) return null;
    final raw = _settingsBox?.get(_scoped('intake_draft'));
    if (raw is Map) {
      return Map<String, dynamic>.from(raw);
    }
    return null;
  }

  static Future<void> clearIntakeDraft() async {
    await _settingsBox?.delete(_scoped('intake_draft'));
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

  static Future<void> eraseAllData() => _changeSession(_eraseAllData);

  static Future<void> _eraseAllData() async {
    _sessionRevision++;
    _cachedApiKey = null;
    _cachedGoogleIdToken = null;
    await _casesBox?.clear();
    await _settingsBox?.clear();
    _notifyCasesChanged();
    await Future.wait([
      LegalNotificationService.clearNotifications(),
      _secureStorage.delete(key: _geminiApiKeyStorage),
      _secureStorage.delete(key: _googleIdTokenStorage),
    ]);
  }

  // ── Settings ────────────────────────────────────────────────────────

  static bool getBiometricEnabled() {
    return _settingsBox?.get('biometric_enabled', defaultValue: false)
            as bool? ??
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

  // Serialize secure storage and Hive updates, including retries after failures.
  static Future<void> _sessionWrites = Future.value();
  static Future<void> _changeSession(Future<void> Function() change) {
    final result = _sessionWrites.then((_) => change());
    _sessionWrites = result.catchError((Object _) {});
    return result;
  }

  static Future<void> setLoggedIn(
    bool value, {
    String? email,
    String? displayName,
    String? photoUrl,
    String? googleIdToken,
  }) async {
    if (!value) return logout();
    final owner = email?.trim();
    if (owner == null || owner.isEmpty) {
      throw ArgumentError('Account required');
    }
    final token = googleIdToken?.trim();
    return _changeSession(() async {
      // A crash during sign-in must leave the previous profile signed out.
      await _logout();
      await _ensureAccount(owner);
      final cloud = token != null && token.isNotEmpty;
      if (cloud) {
        await _secureStorage.write(key: _googleIdTokenStorage, value: token);
      }
      await _settingsBox!.putAll({
        'has_cloud_session': cloud,
        'user_email': owner,
        'user_display_name': displayName,
        'user_photo_url': photoUrl,
        'is_logged_in': true,
      });
      _cachedGoogleIdToken = cloud ? token : null;
      _cachedApiKey = _settingsBox?.get(_scoped('gemini_api_key')) as String?;
      _notifyCasesChanged();
    });
  }

  static String? getUserEmail() {
    return _settingsBox?.get('user_email') as String?;
  }

  static String? getUserDisplayName() {
    return _settingsBox?.get('user_display_name') as String?;
  }

  static String? getGoogleIdToken() =>
      isLoggedIn() ? _cachedGoogleIdToken : null;

  static Future<void> logout() => _changeSession(_logout);

  static Future<void> _logout() async {
    _sessionRevision++;
    _cachedGoogleIdToken = null;
    _cachedApiKey = null;
    await _settingsBox
        ?.putAll({'is_logged_in': false, 'has_cloud_session': false});
    await _settingsBox
        ?.deleteAll(['user_email', 'user_display_name', 'user_photo_url']);
    _notifyCasesChanged();
    await Future.wait([
      _secureStorage.delete(key: _googleIdTokenStorage),
      LegalNotificationService.clearNotifications()
    ]);
  }

  // ── AI LLM Configuration ──────────────────────────────────────────

  static String getLlmModel() {
    final stored = _settingsBox?.get(_scoped('llm_model'),
            defaultValue: 'gemini-2.5-flash') as String? ??
        'gemini-2.5-flash';
    if (stored == 'gemini-3.8-flash' || stored.trim().isEmpty) {
      return 'gemini-2.5-flash';
    }
    return stored;
  }

  static Future<void> setLlmModel(String model) async {
    await _settingsBox?.put(_scoped('llm_model'), model);
  }

  static String? getGeminiApiKey() {
    return _cachedApiKey;
  }

  static Future<void> setGeminiApiKey(String? key) async {
    if (!isLoggedIn()) return;
    final cleaned = key?.trim();
    final value = cleaned == null || cleaned.isEmpty ? null : cleaned;
    final revision = sessionRevision;
    if (value == null) {
      await _settingsBox?.delete(_scoped('gemini_api_key'));
    } else {
      await _settingsBox?.put(_scoped('gemini_api_key'), value);
    }
    if (revision == sessionRevision) _cachedApiKey = value;
  }

  // ── Saved Consultation Sessions (Terenkripsi AES-256) ──────────────

  static List<Map<String, dynamic>> getSavedConsultations() {
    if (!isLoggedIn()) return [];
    final raw = _settingsBox?.get(_scoped('saved_consultations')) as String?;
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
    if (!isLoggedIn()) return;
    final list = getSavedConsultations();
    final id = session['id'] as String? ?? '';
    list.removeWhere((item) => item['id'] == id);
    list.insert(0, session);
    await _settingsBox?.put(_scoped('saved_consultations'), jsonEncode(list));
  }

  static Future<void> deleteConsultationSession(String id) async {
    if (!isLoggedIn()) return;
    final list = getSavedConsultations();
    list.removeWhere((item) => item['id'] == id);
    await _settingsBox?.put(_scoped('saved_consultations'), jsonEncode(list));
  }
}
