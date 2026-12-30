import 'package:timezone/timezone.dart' as tz;
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// The server supplies a civil date. Schedule at 09:00 WIB on that date.
DateTime? reminderInstant(Object? value) {
  if (value is! String || !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) {
    return null;
  }
  final date = DateTime.tryParse('${value}T02:00:00Z');
  if (date == null || !date.toIso8601String().startsWith(value)) return null;
  return date;
}

/// Layanan notifikasi lokal untuk pengawalan masa tunggu statuter
/// (30 hari kerja perundingan bipartit UU 2/2004 & 7 hari somasi perdata KUHPerdata 1238)
class LegalNotificationService {
  LegalNotificationService._();

  static final FlutterLocalNotificationsPlugin _notifications =
      FlutterLocalNotificationsPlugin();

  static bool _initialized = false;

  /// Inisialisasi plugin notifikasi
  static Future<void> init() async {
    if (_initialized) return;

    const androidSettings =
        AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosSettings = DarwinInitializationSettings(
      requestAlertPermission: false,
      requestBadgePermission: false,
      requestSoundPermission: false,
    );

    const initSettings = InitializationSettings(
      android: androidSettings,
      iOS: iosSettings,
    );

    try {
      await _notifications.initialize(initSettings);
      _initialized = true;
    } catch (_) {
      // Ignore if running on test or unsupported platform
    }
  }

  /// Meminta izin notifikasi (Android 13+ / iOS)
  static Future<void> clearNotifications() async {
    if (_initialized) await _notifications.cancelAll();
  }

  static Future<bool> requestPermissions() async {
    try {
      final android = _notifications.resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();
      if (android != null) {
        return await android.requestNotificationsPermission() ?? false;
      }
      final ios = _notifications.resolvePlatformSpecificImplementation<
          IOSFlutterLocalNotificationsPlugin>();
      if (ios != null) {
        return await ios.requestPermissions(
                alert: true, badge: true, sound: true) ??
            false;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  /// Jadwalkan pengingat masa tunggu hukum
  static Future<bool> scheduleStatutoryReminder({
    required String caseCode,
    required String title,
    required String body,
    required DateTime reminderDate,
  }) async {
    if (!_initialized) await init();

    if (!_initialized || !reminderDate.isAfter(DateTime.now())) return false;
    try {
      if (!await requestPermissions()) return false;
      await _notifications.zonedSchedule(
        caseCode.hashCode & 0x7fffffff,
        'Pengingat HAKKU',
        'Buka aplikasi untuk memeriksa jadwal Anda.',
        tz.TZDateTime.from(reminderDate, tz.UTC),
        const NotificationDetails(
          android: AndroidNotificationDetails(
            'hakku_statutory_channel',
            'Pengingat Masa Tunggu Hukum',
            channelDescription:
                'Notifikasi tenggat waktu perundingan bipartit dan somasi perdata',
            importance: Importance.high,
            priority: Priority.high,
          ),
          iOS: DarwinNotificationDetails(),
        ),
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        uiLocalNotificationDateInterpretation:
            UILocalNotificationDateInterpretation.absoluteTime,
      );
      return true;
    } catch (_) {
      return false;
    }
  }
}
