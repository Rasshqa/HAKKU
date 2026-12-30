import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../../core/constants/app_colors.dart';
import '../../core/services/biometric_service.dart';
import '../../core/services/case_sync_service.dart';
import '../../core/storage/local_storage.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  bool _biometricEnabled = LocalStorage.getBiometricEnabled();
  bool _isSyncing = false;

  Future<void> _syncCloud() async {
    setState(() => _isSyncing = true);
    HapticFeedback.lightImpact();
    await CaseSyncService.syncFromCloud();
    if (!mounted) return;
    setState(() => _isSyncing = false);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        duration: Duration(seconds: 3),
        showCloseIcon: true,
        content: Text('Sinkronisasi perkara dengan Web HAKKU selesai.'),
      ),
    );
  }

  Future<void> _toggleBiometric(bool value) async {
    if (value) {
      final available = await BiometricSecurityService.isBiometricsAvailable();
      if (!available && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            duration: Duration(seconds: 3),
            showCloseIcon: true,
            content:
                Text('Sensor biometrik tidak tersedia pada perangkat ini.'),
          ),
        );
        return;
      }
    }
    await LocalStorage.setBiometricEnabled(value);
    if (!mounted) return;
    setState(() => _biometricEnabled = value);
  }

  Future<void> _eraseAllData() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Hapus Semua Data Lokal?'),
        content: const Text(
          'Hapus semua kasus, riwayat, pengaturan dan token dari aplikasi pada perangkat ini untuk semua akun. Arsip server dan berkas ekspor tetap tersimpan.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: HakkuColors.danger,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Hapus Permanen'),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      await LocalStorage.eraseAllData();
      if (!mounted) return;
      context.go('/login');
    }
  }

  Future<void> _logout() async {
    try {
      await GoogleSignIn().signOut();
    } catch (_) {}
    await LocalStorage.logout();
    if (!mounted) return;
    context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final name = LocalStorage.getUserDisplayName() ?? 'Pengguna HAKKU';
    final email = LocalStorage.getUserEmail() ?? '';
    final cases = LocalStorage.getAllCases();
    final activeCount = cases.where((c) => c.status == 'active').length;
    final resolvedCount = cases.where((c) => c.status == 'resolved').length;

    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        title: const Text('Akun & Ruang Kerja'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.canPop() ? context.pop() : context.go('/'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Profile Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: HakkuColors.cardSurface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 26,
                  backgroundColor: HakkuColors.primaryLight,
                  child: Text(
                    name.isNotEmpty ? name[0].toUpperCase() : 'H',
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      color: HakkuColors.primary,
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        email.isNotEmpty ? email : 'Mode Lokal Terenkripsi',
                        style: const TextStyle(
                          fontSize: 13,
                          color: HakkuColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Stats Row
          Row(
            children: [
              _StatBox(label: 'Total Kasus', value: '${cases.length}'),
              const SizedBox(width: 10),
              _StatBox(label: 'Aktif', value: '$activeCount'),
              const SizedBox(width: 10),
              _StatBox(label: 'Selesai', value: '$resolvedCount'),
            ],
          ),
          const SizedBox(height: 14),

          // Sync & Security Card
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: HakkuColors.cardSurface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Column(
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.sync, color: HakkuColors.primary),
                  title: const Text('Sinkronisasi Cloud Web ↔ Mobile',
                      style:
                          TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  subtitle: const Text(
                    'Tarik & samakan berkas perkara dengan www.hakku.biz.id',
                    style: TextStyle(fontSize: 12),
                  ),
                  trailing: _isSyncing
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : TextButton(
                          onPressed: _syncCloud,
                          child: const Text('Sinkron'),
                        ),
                ),
                const Divider(),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  secondary:
                      const Icon(Icons.fingerprint, color: HakkuColors.primary),
                  title: const Text('Kunci Biometrik Berkas',
                      style:
                          TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  subtitle: const Text(
                    'Minta Sidik Jari / Face ID sebelum membuka berkas perkara',
                    style: TextStyle(fontSize: 12),
                  ),
                  value: _biometricEnabled,
                  onChanged: _toggleBiometric,
                ),
                const Divider(),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.delete_forever_outlined,
                      color: HakkuColors.danger),
                  title: const Text('Hapus Seluruh Data (UU PDP)',
                      style: TextStyle(
                          fontWeight: FontWeight.w600,
                          fontSize: 14,
                          color: HakkuColors.danger)),
                  subtitle: const Text(
                    'Hak Penghapusan sesuai UU No. 27 Tahun 2022',
                    style: TextStyle(fontSize: 12),
                  ),
                  onTap: _eraseAllData,
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),

          OutlinedButton.icon(
            onPressed: _logout,
            icon: const Icon(Icons.logout, color: HakkuColors.danger),
            label: const Text('Keluar Akun',
                style: TextStyle(color: HakkuColors.danger)),
          ),
        ],
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  final String label;
  final String value;

  const _StatBox({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 10),
        decoration: BoxDecoration(
          color: HakkuColors.cardSurface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: HakkuColors.border),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: const TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: HakkuColors.primary,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: const TextStyle(
                fontSize: 11,
                color: HakkuColors.textMuted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
