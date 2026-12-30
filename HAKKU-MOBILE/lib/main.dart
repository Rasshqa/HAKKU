import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/services/notification_service.dart';
import 'core/storage/local_storage.dart';
import 'app.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Orientasi terkunci portrait
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
  ]);

  // Status bar transparan
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
    ),
  );

  // Inisialisasi penyimpanan lokal Hive
  try {
    await LocalStorage.init();
  } catch (_) {
    runApp(const MaterialApp(
      home: Scaffold(
          body: SafeArea(
              child: Center(
                  child: Padding(
        padding: EdgeInsets.all(24),
        child: Text(
            'Penyimpanan terenkripsi terkunci. Buka kunci perangkat lalu jalankan ulang aplikasi. Simpan data aplikasi selama pemulihan.'),
      )))),
    ));
    return;
  }

  // Inisialisasi notifikasi lokal statuter
  await LegalNotificationService.init();

  runApp(
    const ProviderScope(
      child: HakkuApp(),
    ),
  );
}
