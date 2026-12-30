import 'package:dio/dio.dart';
import '../constants/api_endpoints.dart';
import '../network/dio_client.dart';
import '../storage/local_storage.dart';

/// Layanan sinkronisasi dua arah antara HAKKU-MOBILE (Hive AES-256)
/// dan HAKKU-WEB (PostgreSQL via /api/cases) menggunakan Google ID Token.
class CaseSyncService {
  CaseSyncService._();

  static bool get canSyncWithCloud {
    final token = LocalStorage.getGoogleIdToken();
    return token != null && token.isNotEmpty;
  }

  static Options _authOptions() {
    final token = LocalStorage.getGoogleIdToken();
    return Options(
      headers: {
        if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
      },
    );
  }

  /// Kirim perkara baru dari Mobile ke Cloud DB HAKKU-WEB
  static Future<bool> pushCaseToCloud(LocalCaseRecord record) async {
    if (!canSyncWithCloud) return false;
    try {
      final payload = {
        'title': record.title,
        'factSummary': {
          'originalStory': record.originalStory,
          'category': record.category,
          'categoryLabel': record.categoryLabel,
          'urgencyLevel': record.urgencyLevel == 'critical'
              ? 'urgent_safety'
              : record.urgencyLevel == 'high'
                  ? 'needs_attention'
                  : 'normal',
          'knownFacts': record.knownFacts,
          'unknownFacts': record.unknownFacts,
          'clarifications': const [],
        },
        'checklistItems': record.checklist.asMap().entries.map((entry) {
          return {
            'id': 'item_${entry.key + 1}',
            'title': entry.value,
            'description': 'Langkah persiapan bukti dan dokumen resmi',
            'required': true,
            'isCompleted': record.completedChecklistIndices.contains(entry.key),
          };
        }).toList(),
      };

      final res = await DioClient.instance.post(
        ApiEndpoints.cases,
        data: payload,
        options: _authOptions(),
      );
      return res.statusCode == 201 || res.statusCode == 200;
    } catch (_) {
      // Tetap aman secara offline-first jika jaringan tidak tersedia
      return false;
    }
  }

  /// Tarik daftar perkara dari Cloud DB HAKKU-WEB dan gabungkan ke Hive lokal
  static Future<int> syncFromCloud() async {
    final session = LocalStorage.sessionRevision;
    if (!canSyncWithCloud) return 0;
    try {
      final res = await DioClient.instance.get(
        ApiEndpoints.cases,
        queryParameters: {'limit': 50},
        options: _authOptions(),
      );
      if (session != LocalStorage.sessionRevision ||
          res.statusCode != 200 ||
          res.data is! Map) {
        return 0;
      }

      final data = res.data as Map<dynamic, dynamic>;
      final list = data['data'];
      if (list is! List) return 0;

      var syncedCount = 0;
      for (final item in list) {
        if (session != LocalStorage.sessionRevision) return 0;
        if (item is! Map) continue;
        final caseCode = item['caseCode']?.toString();
        if (caseCode == null || caseCode.isEmpty) continue;

        final existing = LocalStorage.getCase(caseCode);
        if (existing != null) {
          final cloudStatus = item['status']?.toString();
          if (cloudStatus != null && cloudStatus != existing.status) {
            await LocalStorage.saveCase(existing.copyWith(status: cloudStatus));
            syncedCount++;
          }
          continue;
        }

        // Ambil detail perkara penuh dari cloud agar kronologi & checklist lengkap
        try {
          final detailRes = await DioClient.instance.get(
            ApiEndpoints.caseDetail(caseCode),
            options: _authOptions(),
          );
          if (session != LocalStorage.sessionRevision) return 0;
          final detailData = (detailRes.data as Map?)?['data'] as Map?;
          if (detailData == null ||
              detailData['caseRecord']?['caseCode'] != caseCode) {
            continue;
          }
          final intake = detailData['intake'] as Map?;
          final factsSummary = intake?['factsSummary'] as Map?;
          final checklistsRaw = detailData['checklists'] as List? ?? const [];

          final record = LocalCaseRecord(
            caseCode: caseCode,
            title: item['title']?.toString() ?? 'Perkara $caseCode',
            category: item['category']?.toString() ?? 'general_dispute',
            categoryLabel: item['categoryLabel']?.toString() ?? 'Perkara Hukum',
            urgencyLevel: item['urgencyLevel']?.toString() ?? 'normal',
            originalStory: intake?['userStatement']?.toString() ?? '',
            status: item['status']?.toString() ?? 'active',
            createdAt: DateTime.tryParse(item['createdAt']?.toString() ?? '') ??
                DateTime.now(),
            knownFacts: List<String>.from(
              (factsSummary?['knownFacts'] as List?) ?? const [],
            ),
            unknownFacts: List<String>.from(
              (factsSummary?['unknownFacts'] as List?) ?? const [],
            ),
            checklist: checklistsRaw
                .map((c) => (c as Map)['title']?.toString() ?? '')
                .where((s) => s.isNotEmpty)
                .toList(),
          );
          await LocalStorage.saveCase(record);
          syncedCount++;
        } catch (_) {
          // Skip item if detail fetch fails
        }
      }
      return syncedCount;
    } catch (_) {
      return 0;
    }
  }

  /// Hapus perkara di Cloud DB saat dihapus di Mobile (Right to Erasure)
  static Future<bool> deleteFromCloud(String caseCode) async {
    if (!canSyncWithCloud) return false;
    try {
      final res = await DioClient.instance.delete(
        ApiEndpoints.caseDetail(caseCode),
        options: _authOptions(),
      );
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }
}
