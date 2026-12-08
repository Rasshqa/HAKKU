import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_colors.dart';
import '../../core/services/biometric_service.dart';
import '../../core/services/case_sync_service.dart';
import '../../core/storage/local_storage.dart';
import '../../core/utils/formatters.dart';

class CasesListScreen extends StatefulWidget {
  const CasesListScreen({super.key});

  @override
  State<CasesListScreen> createState() => _CasesListScreenState();
}

class _CasesListScreenState extends State<CasesListScreen> {
  List<LocalCaseRecord> _cases = [];
  bool _biometricEnabled = false;
  bool _isSyncing = false;
  String _searchQuery = '';
  String _statusFilter = 'all'; // 'all', 'active', 'resolved'

  @override
  void initState() {
    super.initState();
    _loadData();
    LocalStorage.casesRevision.addListener(_onCasesChanged);
    _syncCloudCases(silent: true);
  }

  Future<void> _syncCloudCases({bool silent = false}) async {
    if (_isSyncing || !CaseSyncService.canSyncWithCloud) return;
    if (!silent && mounted) setState(() => _isSyncing = true);
    final count = await CaseSyncService.syncFromCloud();
    if (!mounted) return;
    setState(() => _isSyncing = false);
    _loadData();
    if (!silent) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          duration: const Duration(seconds: 3),
          showCloseIcon: true,
          content: Text(
            count > 0
                ? 'Sinkronisasi berhasil: $count pembaruan perkara dari Web HAKKU.'
                : 'Data perkara sudah sinkron dengan Web HAKKU.',
          ),
        ),
      );
    }
  }

  @override
  void dispose() {
    LocalStorage.casesRevision.removeListener(_onCasesChanged);
    super.dispose();
  }

  void _onCasesChanged() {
    if (mounted) {
      _loadData();
    }
  }

  void _loadData() {
    final list = LocalStorage.getAllCases();
    final bio = LocalStorage.getBiometricEnabled();
    setState(() {
      _cases = list;
      _biometricEnabled = bio;
    });
  }

  Future<void> _toggleBiometrics(bool value) async {
    HapticFeedback.lightImpact();
    if (value) {
      final available = await BiometricSecurityService.isBiometricsAvailable();
      if (!available) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                  'Sensor biometrik (sidik jari/wajah) tidak terdeteksi pada perangkat ini.'),
            ),
          );
        }
        return;
      }
    }
    await LocalStorage.setBiometricEnabled(value);
    setState(() => _biometricEnabled = value);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        title: const Text('Ruang Kasus Saya'),
        actions: [
          if (CaseSyncService.canSyncWithCloud)
            IconButton(
              icon: _isSyncing
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: HakkuColors.primary,
                      ),
                    )
                  : const Icon(Icons.sync, color: HakkuColors.primary),
              tooltip: 'Sinkronkan dengan Web HAKKU',
              onPressed: _isSyncing ? null : () => _syncCloudCases(silent: false),
            ),
          IconButton(
            icon: Icon(
              _biometricEnabled ? Icons.fingerprint : Icons.lock_outline,
              color: _biometricEnabled ? HakkuColors.primary : HakkuColors.textMuted,
            ),
            tooltip: _biometricEnabled ? 'Proteksi Biometrik Aktif' : 'Atur Keamanan',
            onPressed: () => _showSecurityDialog(),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: HakkuColors.primary,
        onRefresh: () => _syncCloudCases(silent: false),
        child: _cases.isEmpty ? _buildEmptyState() : _buildCaseList(),
      ),
    );
  }

  void _showSecurityDialog() {
    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Row(
            children: [
              Icon(Icons.shield_outlined, color: HakkuColors.primary),
              SizedBox(width: 8),
              Text('Keamanan Kasus', style: TextStyle(fontSize: 16)),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Kunci privasi berkas perkara dengan sidik jari atau Face ID agar tidak dapat diakses orang lain.',
                style: TextStyle(fontSize: 13),
              ),
              const SizedBox(height: 16),
              SwitchListTile(
                value: _biometricEnabled,
                contentPadding: EdgeInsets.zero,
                activeThumbColor: HakkuColors.primary,
                title: const Text('Kunci Biometrik',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
                onChanged: (val) async {
                  await _toggleBiometrics(val);
                  setDialogState(() {});
                },
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Tutup'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(24),
              decoration: const BoxDecoration(
                color: HakkuColors.primaryLight,
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.folder_open_outlined,
                size: 56,
                color: HakkuColors.primary,
              ),
            ),
            const SizedBox(height: 20),
            const Text(
              'Belum Ada Berkas Kasus',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text(
              'Mulai ceritakan permasalahan Anda atau lakukan konsultasi dengan Tanya Hakki untuk mencatat kasus baru.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: HakkuColors.textMuted),
            ),
            const SizedBox(height: 24),
            ElevatedButton.icon(
              onPressed: () {
                HapticFeedback.lightImpact();
                context.go('/intake');
              },
              icon: const Icon(Icons.add),
              label: const Text('Mulai Ceritakan Masalah'),
            ),
          ],
        ),
      ),
    ).animate().fadeIn(duration: 300.ms);
  }

  Widget _buildCaseList() {
    return RefreshIndicator(
      onRefresh: () async {
        _loadData();
      },
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: TextField(
              decoration: const InputDecoration(
                hintText: 'Cari kode (HK-2026-...) atau judul kasus...',
                prefixIcon: Icon(Icons.search, size: 20),
                isDense: true,
              ),
              onChanged: (val) => setState(() => _searchQuery = val.trim().toLowerCase()),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Row(
              children: [
                for (final entry in const [
                  ('all', 'Semua'),
                  ('active', 'Aktif'),
                  ('resolved', 'Selesai'),
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(entry.$2),
                      selected: _statusFilter == entry.$1,
                      selectedColor: HakkuColors.primaryLight,
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: _statusFilter == entry.$1
                            ? HakkuColors.primary
                            : HakkuColors.textMuted,
                      ),
                      onSelected: (_) => setState(() => _statusFilter = entry.$1),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: Builder(
              builder: (context) {
                final filtered = _cases.where((c) {
                  final matchesStatus =
                      _statusFilter == 'all' || c.status == _statusFilter;
                  final matchesQuery = _searchQuery.isEmpty ||
                      c.caseCode.toLowerCase().contains(_searchQuery) ||
                      c.title.toLowerCase().contains(_searchQuery) ||
                      c.categoryLabel.toLowerCase().contains(_searchQuery);
                  return matchesStatus && matchesQuery;
                }).toList();

                if (filtered.isEmpty) {
                  return const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Text(
                        'Tidak ada kasus yang cocok dengan filter atau kata kunci.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: HakkuColors.textMuted),
                      ),
                    ),
                  );
                }

                return ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: filtered.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (context, index) {
                    final item = filtered[index];
                    return _CaseCard(
                      caseRecord: item,
                      onTap: () async {
                        HapticFeedback.lightImpact();
                        if (_biometricEnabled) {
                          final authOk = await BiometricSecurityService
                              .authenticateToAccessCase();
                          if (!authOk) {
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  duration: Duration(seconds: 3),
                                  showCloseIcon: true,
                                  content: Text(
                                      'Autentikasi biometrik tidak berhasil.'),
                                ),
                              );
                            }
                            return;
                          }
                        }
                        if (context.mounted) {
                          context.push('/kasus/${item.caseCode}');
                        }
                      },
                    ).animate().slideY(begin: 0.08, duration: 220.ms).fadeIn();
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _CaseCard extends StatelessWidget {
  final LocalCaseRecord caseRecord;
  final VoidCallback onTap;

  const _CaseCard({
    required this.caseRecord,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    Color urgencyColor;
    if (caseRecord.urgencyLevel == 'critical') {
      urgencyColor = HakkuColors.danger;
    } else if (caseRecord.urgencyLevel == 'urgent') {
      urgencyColor = HakkuColors.accent;
    } else {
      urgencyColor = HakkuColors.primary;
    }

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: HakkuColors.cardSurface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: HakkuColors.border),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.03),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: HakkuColors.primaryLight,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    caseRecord.caseCode,
                    style: const TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: HakkuColors.primary,
                    ),
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: urgencyColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    caseRecord.categoryLabel,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: urgencyColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              caseRecord.title,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 6),
            Text(
              caseRecord.originalStory,
              style: TextStyle(
                fontSize: 12,
                color: HakkuColors.textMuted,
                height: 1.3,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 12),
            const Divider(),
            const SizedBox(height: 6),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.calendar_today,
                        size: 13, color: HakkuColors.textMuted),
                    const SizedBox(width: 4),
                    Text(
                      HakkuFormatters.formatIndonesianDate(caseRecord.createdAt),
                      style: TextStyle(
                        fontSize: 11,
                        color: HakkuColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const Row(
                  children: [
                    Text(
                      'Buka Berkas',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: HakkuColors.primary,
                      ),
                    ),
                    Icon(
                      Icons.chevron_right,
                      size: 16,
                      color: HakkuColors.primary,
                    ),
                  ],
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
