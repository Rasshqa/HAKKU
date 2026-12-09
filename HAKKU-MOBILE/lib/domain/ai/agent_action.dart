/// Metrik ringkas yang ditampilkan pada kartu aksi Agentic Hakki
class AgentActionMetric {
  final String label;
  final String value;

  const AgentActionMetric({
    required this.label,
    required this.value,
  });

  factory AgentActionMetric.fromJson(Map<String, dynamic> json) {
    return AgentActionMetric(
      label: (json['label'] ?? '').toString(),
      value: (json['value'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'label': label,
        'value': value,
      };
}

/// Kartu aksi interaktif dari Agentic Hakki yang menghubungkan chat AI
/// langsung ke perangkat & fitur HAKKU (Kalkulator, Surat, Kontrak, Tenggat, Bukti, LBH, Darurat, Kasus)
class AgentActionCard {
  final String id;
  final String type;
  final String badge;
  final String title;
  final String summary;
  final List<AgentActionMetric> metrics;
  final String primaryLabel;
  final String webHref;
  final String mobileRoute;
  final Map<String, dynamic>? prefill;
  final String? phone;
  final int? reminderDays;
  final String? reminderTitle;
  final bool isUrgent;

  const AgentActionCard({
    required this.id,
    required this.type,
    required this.badge,
    required this.title,
    required this.summary,
    this.metrics = const [],
    required this.primaryLabel,
    required this.webHref,
    required this.mobileRoute,
    this.prefill,
    this.phone,
    this.reminderDays,
    this.reminderTitle,
    this.isUrgent = false,
  });

  factory AgentActionCard.fromJson(Map<String, dynamic> json) {
    final rawMetrics = json['metrics'];
    final metrics = <AgentActionMetric>[];
    if (rawMetrics is List) {
      for (final item in rawMetrics) {
        if (item is Map) {
          metrics.add(
            AgentActionMetric.fromJson(Map<String, dynamic>.from(item)),
          );
        }
      }
    }

    Map<String, dynamic>? prefill;
    final rawPrefill = json['prefill'];
    if (rawPrefill is Map) {
      prefill = Map<String, dynamic>.from(rawPrefill);
    }

    return AgentActionCard(
      id: (json['id'] ?? 'act_${DateTime.now().millisecondsSinceEpoch}')
          .toString(),
      type: (json['type'] ?? 'open_evidence').toString(),
      badge: (json['badge'] ?? 'PERANGKAT HAKKU').toString(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      metrics: metrics,
      primaryLabel: (json['primaryLabel'] ?? 'Buka Perangkat').toString(),
      webHref: (json['webHref'] ?? '/').toString(),
      mobileRoute: (json['mobileRoute'] ?? '/perangkat').toString(),
      prefill: prefill,
      phone: json['phone']?.toString(),
      reminderDays: json['reminderDays'] is num
          ? (json['reminderDays'] as num).toInt()
          : null,
      reminderTitle: json['reminderTitle']?.toString(),
      isUrgent: json['isUrgent'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'type': type,
        'badge': badge,
        'title': title,
        'summary': summary,
        'metrics': metrics.map((m) => m.toJson()).toList(),
        'primaryLabel': primaryLabel,
        'webHref': webHref,
        'mobileRoute': mobileRoute,
        if (prefill != null) 'prefill': prefill,
        if (phone != null) 'phone': phone,
        if (reminderDays != null) 'reminderDays': reminderDays,
        if (reminderTitle != null) 'reminderTitle': reminderTitle,
        'isUrgent': isUrgent,
      };

  /// Fallback offline lokal agar Mobile tetap punya kartu aksi interaktif saat tanpa internet
  static List<AgentActionCard> buildOfflineFallback(String userMessage) {
    final lower = userMessage.toLowerCase();
    final cards = <AgentActionCard>[];

    if (lower.contains('kdrt') ||
        lower.contains('culik') ||
        lower.contains('ancam') ||
        lower.contains('pukul')) {
      cards.add(
        const AgentActionCard(
          id: 'offline_emergency',
          type: 'emergency_alert',
          badge: 'DARURAT KESELAMATAN',
          title: 'Bantuan Darurat 24 Jam',
          summary:
              'Prioritaskan keselamatan diri Anda. Hubungi Polri 110 atau SAPA 129 segera.',
          metrics: [
            AgentActionMetric(label: 'Polri Darurat', value: '110'),
            AgentActionMetric(label: 'SAPA KDRT/Anak', value: '129'),
          ],
          primaryLabel: 'Buka Pusat Darurat',
          webHref: '/darurat',
          mobileRoute: '/darurat',
          phone: '110',
          isUrgent: true,
        ),
      );
      return cards;
    }

    if (lower.contains('phk') ||
        lower.contains('pesangon') ||
        lower.contains('pkwt') ||
        lower.contains('gaji')) {
      cards.add(
        const AgentActionCard(
          id: 'offline_calc',
          type: 'calculate_severance',
          badge: 'KALKULATOR PP 35/2021',
          title: 'Hitung Estimasi Pesangon & PKWT',
          summary:
              'Simulasikan uang pesangon, UPMK, dan kompensasi PKWT sesuai PP No. 35/2021.',
          primaryLabel: 'Buka di Kalkulator',
          webHref: '/kalkulator',
          mobileRoute: '/perangkat/kalkulator',
        ),
      );
    }

    if (lower.contains('somasi') ||
        lower.contains('bipartit') ||
        lower.contains('surat') ||
        lower.contains('deposit') ||
        lower.contains('kos')) {
      cards.add(
        const AgentActionCard(
          id: 'offline_doc',
          type: 'prepare_document',
          badge: 'DRAF SURAT FORMIL',
          title: 'Buat Draf Surat Resmi A4',
          summary:
              'Susun surat Somasi, Bipartit, atau Laporan Disnaker format resmi siap cetak PDF.',
          primaryLabel: 'Buka & Cetak Surat',
          webHref: '/dokumen',
          mobileRoute: '/perangkat/dokumen',
        ),
      );
    }

    return cards.take(2).toList();
  }
}
