import 'package:flutter/material.dart';

/// Design tokens resmi HAKKU (Institutional Deep Navy Modern)
/// Selaras 100% dengan HAKKU-WEB/DESIGN.md dan standar kontras WCAG AA (>= 4.5:1)
class HakkuColors {
  HakkuColors._();

  // Primary: Deep Navy (#1B365D) — 11.9:1 contrast on white
  static const Color primary = Color(0xFF1B365D);
  static const Color primaryHover = Color(0xFF13294B);
  static const Color primaryLight = Color(0xFFE8EEF5);

  // Accent: Deep Navy Institutional (seragam dengan tombol utama)
  static const Color accent = Color(0xFF1B365D);
  static const Color accentHover = Color(0xFF13294B);
  static const Color accentLight = Color(0xFFE8EEF5);
  static const Color cyanMuted = Color(0xFF93C5FD);

  // Status Statuter & Legal Alerts (All WCAG AA >= 5:1 on white)
  static const Color success = Color(0xFF1B365D);
  static const Color successLight = Color(0xFFE8EEF5);
  static const Color warning = Color(0xFFB45309);
  static const Color warningLight = Color(0xFFFEF3C7);
  static const Color danger = Color(0xFFB3261E);
  static const Color dangerLight = Color(0xFFFEE2E2);

  // Surface & Background
  static const Color background = Color(0xFFF8FAFC);
  static const Color cardSurface = Color(0xFFFFFFFF);
  static const Color surfaceVariant = Color(0xFFF1F5F9);

  // Typography (High Contrast)
  static const Color textMain = Color(0xFF0F172A);
  static const Color textMuted = Color(0xFF475569);
  static const Color textOnPrimary = Color(0xFFFFFFFF);

  // Institutional Borders (Clean 1px Slate, no black neo-brutalist outlines)
  static const Color border = Color(0xFFCBD5E1);
  static const Color borderSubtle = Color(0xFFE2E8F0);
  static const Color borderFocus = Color(0xFF1B365D);

  // Jalur Cepat Darurat
  static const Color emergency = Color(0xFFB3261E);
  static const Color emergencyLight = Color(0xFFFEE2E2);

  // Subtle Institutional Elevation Shadow
  static List<BoxShadow> neoShadow({
    Color color = const Color(0x140F172A),
    double offset = 2.0,
  }) {
    return [
      BoxShadow(
        color: color.withValues(alpha: 0.08),
        offset: Offset(0, offset),
        blurRadius: 8,
        spreadRadius: 0,
      ),
    ];
  }
}
