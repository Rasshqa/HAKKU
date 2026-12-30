import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'features/home/home_screen.dart';
import 'features/consultation/consultation_screen.dart';
import 'features/tools/tools_hub_screen.dart';
import 'features/tools/calculator_screen.dart';
import 'features/tools/evidence_screen.dart';
import 'features/tools/document_screen.dart';
import 'features/tools/deadline_calculator_screen.dart';
import 'features/contract/contract_scanner_screen.dart';
import 'features/referral/referral_directory_screen.dart';
import 'features/about/about_screen.dart';
import 'features/account/account_screen.dart';
import 'features/cases/cases_list_screen.dart';
import 'features/cases/case_detail_screen.dart';
import 'features/emergency/emergency_screen.dart';
import 'features/home/intake_flow_screen.dart';
import 'features/auth/onboarding_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/splash/splash_screen.dart';
import 'core/constants/app_colors.dart';
import 'core/storage/local_storage.dart';

final appRouter = GoRouter(
  initialLocation: '/splash',
  redirect: (context, state) {
    final bool loggedIn = LocalStorage.isLoggedIn();
    final bool onboardingDone = LocalStorage.getOnboardingCompleted();
    final String location = state.uri.path;

    final bool isSplash = location == '/splash';
    final bool isLogin = location == '/login';
    final bool isOnboarding = location == '/onboarding';

    // Splash mengontrol delay & navigasi awal
    if (isSplash) return null;

    // User diwajibkan login sebelum menggunakan aplikasi
    if (!loggedIn) {
      return isLogin ? null : '/login';
    }

    // Setelah login pertama kali, arahkan ke onboarding screen
    if (!onboardingDone) {
      return isOnboarding ? null : '/onboarding';
    }

    // Jika sudah login dan selesai onboarding, jangan kembali ke login
    if (isLogin) {
      return '/';
    }

    return null;
  },
  routes: [
    // Splash Screen
    GoRoute(
      path: '/splash',
      builder: (context, state) => const SplashScreen(),
    ),
    StatefulShellRoute.indexedStack(
      builder: (context, state, navigationShell) {
        return _ScaffoldWithBottomNav(navigationShell: navigationShell);
      },
      branches: [
        // Tab 1: Beranda
        StatefulShellBranch(routes: [
          GoRoute(
            path: '/',
            builder: (context, state) => const HomeScreen(),
            routes: [
              GoRoute(
                path: 'intake',
                builder: (context, state) => IntakeFlowScreen(
                  initialStory: state.extra as String?,
                ),
              ),
            ],
          ),
        ]),
        // Tab 2: Tanya Hakki (Konsultasi AI)
        StatefulShellBranch(routes: [
          GoRoute(
            path: '/konsultasi',
            builder: (context, state) => ConsultationScreen(
              initialMessage: state.extra as String?,
            ),
          ),
        ]),
        // Tab 3: Instrumen Hukum
        StatefulShellBranch(routes: [
          GoRoute(
            path: '/perangkat',
            builder: (context, state) => const ToolsHubScreen(),
            routes: [
              GoRoute(
                path: 'kalkulator',
                builder: (context, state) => CalculatorScreen(
                  prefill: state.extra is Map
                      ? Map<String, dynamic>.from(state.extra as Map)
                      : null,
                ),
              ),
              GoRoute(
                path: 'dokumen',
                builder: (context, state) => DocumentScreen(
                  prefill: state.extra is Map
                      ? Map<String, dynamic>.from(state.extra as Map)
                      : null,
                ),
              ),
              GoRoute(
                path: 'bukti',
                builder: (context, state) => EvidenceScreen(
                  initialCaseCode: state.uri.queryParameters['kasus'],
                ),
              ),
              GoRoute(
                path: 'kontrak',
                builder: (context, state) => ContractScannerScreen(
                  prefill: state.extra is Map
                      ? Map<String, dynamic>.from(state.extra as Map)
                      : null,
                ),
              ),
              GoRoute(
                path: 'tenggat',
                builder: (context, state) => DeadlineCalculatorScreen(
                  prefill: state.extra is Map
                      ? Map<String, dynamic>.from(state.extra as Map)
                      : null,
                ),
              ),
            ],
          ),
        ]),
        // Tab 4: Kasus Saya
        StatefulShellBranch(routes: [
          GoRoute(
            path: '/kasus',
            builder: (context, state) => const CasesListScreen(),
            routes: [
              GoRoute(
                path: ':code',
                builder: (context, state) => CaseDetailScreen(
                  caseCode: state.pathParameters['code']!,
                ),
              ),
            ],
          ),
        ]),
      ],
    ),
    // Direktori Bantuan Hukum
    GoRoute(
      path: '/rujukan',
      builder: (context, state) => const ReferralDirectoryScreen(),
    ),
    // Tentang & Disclaimer Hukum
    GoRoute(
      path: '/tentang',
      builder: (context, state) => const AboutScreen(),
    ),
    // Akun & Ruang Kerja (paritas penuh dengan Web /akun)
    GoRoute(
      path: '/akun',
      builder: (context, state) => const AccountScreen(),
    ),
    // Kedaruratan
    GoRoute(
      path: '/darurat',
      pageBuilder: (context, state) => const MaterialPage(
        fullscreenDialog: true,
        child: EmergencyScreen(),
      ),
    ),
    // Onboarding / Introduksi Duolingo
    GoRoute(
      path: '/onboarding',
      builder: (context, state) => const OnboardingScreen(),
    ),
    // Masuk / Login Duolingo
    GoRoute(
      path: '/login',
      builder: (context, state) => const LoginScreen(),
    ),
  ],
);

/// Shell adaptif: BottomNavigationBar di ponsel (<720dp) & NavigationRail di tablet (>=720dp)
class _ScaffoldWithBottomNav extends StatelessWidget {
  final StatefulNavigationShell navigationShell;

  const _ScaffoldWithBottomNav({required this.navigationShell});

  void _onSelectBranch(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final isTablet = constraints.maxWidth >= 720;
        final isWideTablet = constraints.maxWidth >= 960;

        if (isTablet) {
          return Scaffold(
            body: Row(
              children: [
                NavigationRail(
                  selectedIndex: navigationShell.currentIndex,
                  onDestinationSelected: _onSelectBranch,
                  extended: isWideTablet,
                  backgroundColor: Colors.white,
                  indicatorColor: HakkuColors.primaryLight,
                  selectedIconTheme: const IconThemeData(color: HakkuColors.primary),
                  unselectedIconTheme: const IconThemeData(color: HakkuColors.textMuted),
                  selectedLabelTextStyle: const TextStyle(
                    color: HakkuColors.primary,
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                  ),
                  unselectedLabelTextStyle: const TextStyle(
                    color: HakkuColors.textMuted,
                    fontWeight: FontWeight.w500,
                    fontSize: 12,
                  ),
                  destinations: const [
                    NavigationRailDestination(
                      icon: Icon(Icons.home_outlined),
                      selectedIcon: Icon(Icons.home),
                      label: Text('Beranda'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.chat_bubble_outline),
                      selectedIcon: Icon(Icons.chat_bubble),
                      label: Text('Tanya Hakki'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.build_outlined),
                      selectedIcon: Icon(Icons.build),
                      label: Text('Perangkat'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.folder_outlined),
                      selectedIcon: Icon(Icons.folder),
                      label: Text('Kasus Saya'),
                    ),
                  ],
                ),
                const VerticalDivider(width: 1, thickness: 1, color: HakkuColors.border),
                Expanded(child: navigationShell),
              ],
            ),
          );
        }

        return Scaffold(
          body: navigationShell,
          bottomNavigationBar: _HakkuBottomNav(
            currentIndex: navigationShell.currentIndex,
            onTap: _onSelectBranch,
          ),
        );
      },
    );
  }
}

class _HakkuBottomNav extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;

  const _HakkuBottomNav({
    required this.currentIndex,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(
          top: BorderSide(color: HakkuColors.border, width: 1.5),
        ),
      ),
      child: BottomNavigationBar(
        currentIndex: currentIndex,
        onTap: onTap,
        backgroundColor: Colors.white,
        selectedItemColor: HakkuColors.primary,
        unselectedItemColor: HakkuColors.textMuted,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedFontSize: 11,
        unselectedFontSize: 11,
        selectedLabelStyle: const TextStyle(fontWeight: FontWeight.w700),
        unselectedLabelStyle: const TextStyle(fontWeight: FontWeight.w500),
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home),
            label: 'Beranda',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.chat_bubble_outline),
            activeIcon: Icon(Icons.chat_bubble),
            label: 'Tanya Hakki',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.build_outlined),
            activeIcon: Icon(Icons.build),
            label: 'Perangkat',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.folder_outlined),
            activeIcon: Icon(Icons.folder),
            label: 'Kasus Saya',
          ),
        ],
      ),
    );
  }
}

/// DialogPage helper untuk modal route
class DialogPage<T> extends Page<T> {
  final WidgetBuilder builder;

  const DialogPage({required this.builder, super.key});

  @override
  Route<T> createRoute(BuildContext context) {
    return DialogRoute<T>(
      context: context,
      builder: builder,
      settings: this,
    );
  }
}
