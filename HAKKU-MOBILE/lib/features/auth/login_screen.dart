import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../../core/constants/app_colors.dart';
import '../../core/services/case_sync_service.dart';
import '../../core/storage/local_storage.dart';
import '../../core/widgets/duo_button.dart';
import '../home/widgets/hakki_mascot_widget.dart';

/// Ikon Resmi Google 4-Warna (Vector SVG-exact)
class GoogleIconWidget extends StatelessWidget {
  final double size;
  const GoogleIconWidget({super.key, this.size = 20});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _GoogleLogoPainter(),
      ),
    );
  }
}

class _GoogleLogoPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;

    final bluePaint = Paint()..color = const Color(0xFF4285F4);
    final greenPaint = Paint()..color = const Color(0xFF34A853);
    final yellowPaint = Paint()..color = const Color(0xFFFBBC05);
    final redPaint = Paint()..color = const Color(0xFFEA4335);

    final center = Offset(w / 2, h / 2);
    final radius = w / 2;

    // Red arc (top)
    final redPath = Path()
      ..moveTo(center.dx, center.dy)
      ..arcTo(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi * 0.75,
        math.pi * 0.5,
        false,
      )
      ..close();
    canvas.drawPath(redPath, redPaint);

    // Yellow arc (left)
    final yellowPath = Path()
      ..moveTo(center.dx, center.dy)
      ..arcTo(
        Rect.fromCircle(center: center, radius: radius),
        math.pi * 0.75,
        math.pi * 0.5,
        false,
      )
      ..close();
    canvas.drawPath(yellowPath, yellowPaint);

    // Green arc (bottom)
    final greenPath = Path()
      ..moveTo(center.dx, center.dy)
      ..arcTo(
        Rect.fromCircle(center: center, radius: radius),
        math.pi * 0.25,
        math.pi * 0.5,
        false,
      )
      ..close();
    canvas.drawPath(greenPath, greenPaint);

    // Blue arc + bar (right)
    final bluePath = Path()
      ..moveTo(center.dx, center.dy)
      ..arcTo(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi * 0.25,
        math.pi * 0.5,
        false,
      )
      ..close();
    canvas.drawPath(bluePath, bluePaint);

    // White inner cutout
    final whitePaint = Paint()..color = Colors.white;
    canvas.drawCircle(center, radius * 0.55, whitePaint);

    // Blue horizontal crossbar
    final barRect = Rect.fromLTRB(
      center.dx,
      center.dy - (radius * 0.24),
      w,
      center.dy + (radius * 0.24),
    );
    canvas.drawRect(barRect, bluePaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final GoogleSignIn _googleSignIn = GoogleSignIn(scopes: ['email', 'profile']);
  bool _isLoading = false;
  bool _acceptedPrivacy = LocalStorage.hasAcceptedPrivacyPolicy();
  String? _errorMessage;

  HakkiMood _mascotMood = HakkiMood.welcoming;
  String _mascotSpeech =
      'Halo! Setujui kebijakan privasi lalu masuk dengan Google atau mode lokal.';

  bool _ensurePrivacyAccepted() {
    if (_acceptedPrivacy) return true;
    setState(() {
      _errorMessage =
          'Harap centang persetujuan Kebijakan Privasi & Ketentuan Layanan (UU PDP) terlebih dahulu.';
    });
    return false;
  }

  Future<void> _navigateAfterLogin() async {
    await LocalStorage.setPrivacyPolicyAccepted(true);
    if (!mounted) return;
    final onboardingDone = LocalStorage.getOnboardingCompleted();
    if (!onboardingDone) {
      context.go('/onboarding');
    } else {
      context.go('/');
    }
  }

  Future<void> _handleGoogleSignIn() async {
    if (!_ensurePrivacyAccepted()) return;
    HapticFeedback.mediumImpact();
    setState(() {
      _isLoading = true;
      _errorMessage = null;
      _mascotMood = HakkiMood.listening;
      _mascotSpeech = 'Membuka autentikasi Google resmi...';
    });

    try {
      final account = await _googleSignIn.signIn();
      if (!mounted) return;

      if (account == null) {
        setState(() {
          _isLoading = false;
          _mascotMood = HakkiMood.welcoming;
          _mascotSpeech =
              'Login Google dibatalkan. Anda dapat mencoba lagi kapan saja.';
          _errorMessage = 'Proses masuk dengan Google dibatalkan.';
        });
        return;
      }

      final googleAuth = await account.authentication;

      await LocalStorage.setLoggedIn(
        true,
        email: account.email,
        googleIdToken: googleAuth.idToken,
        displayName: account.displayName ?? account.email.split('@').first,
        photoUrl: account.photoUrl,
      );

      // Sinkronkan perkara dari cloud HAKKU-WEB di latar belakang
      CaseSyncService.syncFromCloud();

      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _mascotMood = HakkiMood.celebrating;
        _mascotSpeech = 'Berhasil masuk! Selamat datang di HAKKU.';
      });
      await _navigateAfterLogin();
    } on PlatformException catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _mascotMood = HakkiMood.welcoming;
        _mascotSpeech =
            'Autentikasi Google belum terkonfigurasi di perangkat ini.';
        _errorMessage =
            'Login Google gagal (${e.code}). Pastikan SHA-1 & OAuth Client ID Android sudah terdaftar di Google Cloud Console, atau gunakan Mode Lokal di bawah.';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _mascotMood = HakkiMood.welcoming;
        _errorMessage =
            'Gagal terhubung ke layanan Google. Periksa koneksi internet Anda atau gunakan Mode Lokal.';
      });
    }
  }

  Future<void> _handleLocalWorkspace() async {
    if (!_ensurePrivacyAccepted()) return;
    HapticFeedback.lightImpact();
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    await LocalStorage.setLoggedIn(
      true,
      email: 'lokal@perangkat.hakku',
      displayName: 'Mode Lokal Terenkripsi',
    );
    if (!mounted) return;
    setState(() => _isLoading = false);
    await _navigateAfterLogin();
  }

  void _showPrivacyPolicySheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.72,
        minChildSize: 0.5,
        maxChildSize: 0.92,
        builder: (_, scrollController) => Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      'Kebijakan Privasi & Ketentuan Layanan',
                      style: GoogleFonts.sora(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: HakkuColors.textMain,
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const Divider(),
              Expanded(
                child: ListView(
                  controller: scrollController,
                  children: [
                    _buildPolicySection(
                      '1. Kepatuhan UU PDP No. 27 Tahun 2022',
                      'Seluruh kronologi perkara, catatan fakta, dan berkas lokal dienkripsi menggunakan AES-256 pada perangkat Anda dengan kunci tersimpan di Android Keystore / iOS Keychain.',
                    ),
                    _buildPolicySection(
                      '2. Minimisasi & Penyamaran Data Pribadi',
                      'Konsultasi daring mengirim pesan dan riwayat pengguna ke server. Penyedia AI atau Gemini dengan kunci Anda dapat memproses dan menyimpan teks sesuai kebijakannya. Penyamaran otomatis dapat melewatkan identitas. Hapus nama, alamat dan nomor pribadi sebelum mengirim.',
                    ),
                    _buildPolicySection(
                      '3. Batasan Layanan (Legal Disclaimer)',
                      'HAKKU adalah pendamping hukum digital untuk edukasi awal dan penyusunan draf dokumen berbasis korpus JDIH resmi. HAKKU bukan kantor hukum dan bukan pengganti advokat di persidangan.',
                    ),
                    _buildPolicySection(
                      '4. Hak Atas Penghapusan (Right to Erasure)',
                      'Hapus data lokal semua akun melalui Tentang & Privasi. Arsip server dan berkas ekspor tetap tersimpan.',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: HakkuColors.primary,
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: () {
                    setState(() {
                      _acceptedPrivacy = true;
                      _errorMessage = null;
                    });
                    Navigator.pop(ctx);
                  },
                  child: const Text(
                    'Saya Membaca dan Menyetujui',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPolicySection(String title, String body) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: GoogleFonts.sora(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: HakkuColors.primary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            body,
            style: GoogleFonts.inter(
              fontSize: 12.5,
              height: 1.5,
              color: HakkuColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {},
      child: Scaffold(
        backgroundColor: HakkuColors.background,
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding:
                    const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Interactive Duolingo Mascot
                    Center(
                      child: HakkiMascotWidget(
                        key: ValueKey('mascot_login_$_mascotMood'),
                        size: 135,
                        initialMood: _mascotMood,
                        customSpeech: _mascotSpeech,
                        showSpeechBubble: true,
                        isHorizontal: false,
                      ),
                    ),
                    const SizedBox(height: 20),

                    // Security Badge
                    Center(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 5),
                        decoration: BoxDecoration(
                          color: HakkuColors.primaryLight,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                              color:
                                  HakkuColors.primary.withValues(alpha: 0.3)),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.shield_outlined,
                                size: 14, color: HakkuColors.primary),
                            const SizedBox(width: 6),
                            Text(
                              'Autentikasi Aman • Akses Warga',
                              style: GoogleFonts.sora(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: HakkuColors.primary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ).animate().fadeIn().slideY(begin: 0.2, end: 0),
                    const SizedBox(height: 12),

                    // Title
                    Text(
                      'Masuk ke HAKKU',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.sora(
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.5,
                        color: HakkuColors.textMain,
                      ),
                    ).animate().fadeIn().slideY(begin: 0.2, end: 0),
                    const SizedBox(height: 6),

                    // Subtitle (Persis Web)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      child: Text(
                        'Selamat datang. Masuk praktis dengan akun Google untuk melanjutkan penanganan perkara dan berkonsultasi dengan asisten hukum AI.',
                        textAlign: TextAlign.center,
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          height: 1.45,
                          color: HakkuColors.textMuted,
                        ),
                      ),
                    ).animate().fadeIn(),
                    const SizedBox(height: 24),

                    // Value Highlights Card (Persis Web)
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                            color: HakkuColors.primaryHover, width: 2),
                        boxShadow: HakkuColors.neoShadow(
                          color: HakkuColors.primaryHover,
                          offset: 4,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Icon(Icons.shield_outlined,
                                  size: 16, color: HakkuColors.primary),
                              const SizedBox(width: 8),
                              Text(
                                'Akses Penuh Akun Warga:',
                                style: GoogleFonts.sora(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: HakkuColors.textMain,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          _buildFeatureBullet(
                            'Penyimpanan otomatis berkas perkara & kode tracking kasus',
                          ),
                          const SizedBox(height: 8),
                          _buildFeatureBullet(
                            'Unduh berkas somasi & perundingan bipartit berstempel digital',
                          ),
                          const SizedBox(height: 8),
                          _buildFeatureBullet(
                            'Riwayat konsultasi wawancara hukum paralegal terlindungi',
                          ),
                        ],
                      ),
                    ).animate().fadeIn().slideY(begin: 0.15, end: 0),
                    const SizedBox(height: 22),

                    // Error Box if any
                    if (_errorMessage != null) ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: HakkuColors.dangerLight,
                          borderRadius: BorderRadius.circular(10),
                          border:
                              Border.all(color: HakkuColors.danger, width: 1.2),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.error_outline,
                                size: 16, color: HakkuColors.danger),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _errorMessage!,
                                style: GoogleFonts.inter(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: HakkuColors.danger,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ).animate().shake(),
                      const SizedBox(height: 16),
                    ],

                    // Privacy Policy & Terms Consent (UU PDP No. 27/2022)
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: _acceptedPrivacy
                              ? HakkuColors.primary
                              : HakkuColors.border,
                        ),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Checkbox(
                            value: _acceptedPrivacy,
                            activeColor: HakkuColors.primary,
                            onChanged: (val) {
                              setState(() {
                                _acceptedPrivacy = val ?? false;
                                if (_acceptedPrivacy) _errorMessage = null;
                              });
                            },
                          ),
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.only(
                                  top: 10, right: 6, bottom: 6),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Saya menyetujui Kebijakan Privasi & Ketentuan Layanan HAKKU (UU PDP No. 27/2022).',
                                    style: GoogleFonts.inter(
                                      fontSize: 11.5,
                                      height: 1.4,
                                      color: HakkuColors.textMain,
                                      fontWeight: FontWeight.w500,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  GestureDetector(
                                    onTap: _showPrivacyPolicySheet,
                                    child: Text(
                                      'Baca Kebijakan Privasi & Ketentuan Layanan',
                                      style: GoogleFonts.inter(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: HakkuColors.primary,
                                        decoration: TextDecoration.underline,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),

                    // Real Google Sign-In Button
                    DuoButton(
                      text: 'Masuk dengan Google',
                      leading: const GoogleIconWidget(size: 22),
                      backgroundColor: Colors.white,
                      textColor: HakkuColors.textMain,
                      borderColor: HakkuColors.primaryHover,
                      shadowColor: HakkuColors.primaryHover,
                      bevelHeight: 3.0,
                      isLoading: _isLoading,
                      onPressed: _isLoading ? null : _handleGoogleSignIn,
                    ).animate().fadeIn().slideY(begin: 0.1, end: 0),
                    const SizedBox(height: 10),

                    // Honest Local Encrypted Workspace Fallback
                    TextButton(
                      onPressed: _isLoading ? null : _handleLocalWorkspace,
                      style: TextButton.styleFrom(
                        minimumSize: const Size.fromHeight(48),
                        foregroundColor: HakkuColors.primary,
                      ),
                      child: Text(
                        'Lanjutkan Tanpa Akun (Mode Lokal Terenkripsi)',
                        style: GoogleFonts.sora(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFeatureBullet(String text) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          margin: const EdgeInsets.only(top: 5),
          width: 5,
          height: 5,
          decoration: const BoxDecoration(
            color: HakkuColors.primary,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            text,
            style: GoogleFonts.inter(
              fontSize: 12,
              height: 1.35,
              color: HakkuColors.textMuted,
            ),
          ),
        ),
      ],
    );
  }
}
