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
          title: 'Buka bantuan darurat',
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

    if (RegExp(r'\b(?:jangan|batal|ralat|koreksi|misalnya|andaikan|asumsikan|mungkin|belum yakin)\b')
        .hasMatch(lower)) {
      return cards;
    }

    final asksSeveranceCalc = RegExp(
      r'(hitung(kan)?\s+(pesangon|kompensasi)|kalkulator\s+(phk|pesangon)|simulasi\s+pesangon)',
      caseSensitive: false,
    ).hasMatch(lower);

    if (asksSeveranceCalc) {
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

    final asksDocumentDraft = RegExp(
      r'(buat(kan)?|siapkan|susun|draf(t)?|template|cetak)\s+.*(surat|somasi|bipartit|pengaduan)',
      caseSensitive: false,
    ).hasMatch(lower);

    if (asksDocumentDraft) {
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

/// Satu tahapan dalam rencana dekomposisi tugas Agen Hakki
class AgentPlanStep {
  final String id;
  final String title;
  final String toolName;
  final String category; // read_only | approval_gated
  final String status; // completed | awaiting_approval | executed | rejected
  final int? durationMs;
  final String outputSummary;

  const AgentPlanStep({
    required this.id,
    required this.title,
    required this.toolName,
    required this.category,
    required this.status,
    this.durationMs,
    required this.outputSummary,
  });

  factory AgentPlanStep.fromJson(Map<String, dynamic> json) {
    return AgentPlanStep(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      toolName: (json['toolName'] ?? '').toString(),
      category: (json['category'] ?? 'read_only').toString(),
      status: (json['status'] ?? 'completed').toString(),
      durationMs: json['durationMs'] is num
          ? (json['durationMs'] as num).toInt()
          : null,
      outputSummary: (json['outputSummary'] ?? '').toString(),
    );
  }
}

/// Rencana kerja terstruktur (Task Decomposition) dari Agen Hakki
class AgentPlan {
  final String goal;
  final String mode;
  final int totalSteps;
  final int completedSteps;
  final int pendingApprovalCount;
  final List<AgentPlanStep> steps;

  const AgentPlan({
    required this.goal,
    required this.mode,
    required this.totalSteps,
    required this.completedSteps,
    required this.pendingApprovalCount,
    required this.steps,
  });

  factory AgentPlan.fromJson(Map<String, dynamic> json) {
    final rawSteps = json['steps'];
    final steps = <AgentPlanStep>[];
    if (rawSteps is List) {
      for (final item in rawSteps) {
        if (item is Map) {
          steps.add(AgentPlanStep.fromJson(Map<String, dynamic>.from(item)));
        }
      }
    }

    return AgentPlan(
      goal: (json['goal'] ?? '').toString(),
      mode: (json['mode'] ?? 'hybrid_orchestrator').toString(),
      totalSteps: json['totalSteps'] is num
          ? (json['totalSteps'] as num).toInt()
          : steps.length,
      completedSteps: json['completedSteps'] is num
          ? (json['completedSteps'] as num).toInt()
          : steps.where((s) => s.status == 'completed').length,
      pendingApprovalCount: json['pendingApprovalCount'] is num
          ? (json['pendingApprovalCount'] as num).toInt()
          : steps.where((s) => s.status == 'awaiting_approval').length,
      steps: steps,
    );
  }
}

/// Gerbang persetujuan Human-in-the-Loop (HITL) untuk aksi mutasi / formil / darurat
class AgentApprovalGate {
  final String id;
  final String stepId;
  final String toolName;
  final String badge;
  final String title;
  final String summary;
  final String riskLevel; // medium | high
  final String impactDescription;
  final List<AgentActionMetric> parameters;
  final Map<String, dynamic> payload;
  final String approveLabel;
  final String rejectLabel;
  final String status; // pending | approved | rejected
  final String? webHref;
  final String? mobileRoute;
  final String? phone;
  final int? reminderDays;
  final String? reminderTitle;

  const AgentApprovalGate({
    required this.id,
    required this.stepId,
    required this.toolName,
    required this.badge,
    required this.title,
    required this.summary,
    required this.riskLevel,
    required this.impactDescription,
    this.parameters = const [],
    this.payload = const {},
    required this.approveLabel,
    required this.rejectLabel,
    this.status = 'pending',
    this.webHref,
    this.mobileRoute,
    this.phone,
    this.reminderDays,
    this.reminderTitle,
  });

  bool confirms(String decision, Map<String, dynamic>? receipt) {
    if (decision != 'approve' && decision != 'reject') return false;
    if (receipt == null ||
        receipt['gateId'] != id ||
        receipt['toolName'] != toolName) {
      return false;
    }
    final result = receipt['result'];
    if (decision == 'reject') {
      return receipt['status'] == 'rejected' && result == null;
    }
    if (receipt['status'] != 'approved' || result is! Map) return false;
    switch (toolName) {
      case 'create_case_record':
      case 'update_case_status':
        final code = result['caseCode'];
        if (code is! String ||
            !RegExp(r'^HK-\d{4}-[A-Z0-9]{3,20}$').hasMatch(code)) {
          return false;
        }
        return toolName == 'create_case_record'
            ? result['knownFacts'] is List && result['checklist'] is List
            : const {'active', 'awaiting_help', 'resolved', 'closed'}
                .contains(result['newStatus']);
      case 'prepare_legal_document':
        return result['webHref'] == '/dokumen' &&
            result['mobileRoute'] == '/perangkat/dokumen' &&
            result['prefill'] is Map &&
            result['prefill']['docType'] is String;
      case 'schedule_legal_reminder':
        return result['targetDate'] is String &&
            RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(result['targetDate']) &&
            result['icsContent'] is String &&
            result['icsContent'].startsWith('BEGIN:VCALENDAR');
      case 'trigger_emergency_protocol':
        return result['webHref'] == '/darurat' &&
            result['mobileRoute'] == '/darurat';
      default:
        return false;
    }
  }

  factory AgentApprovalGate.fromJson(Map<String, dynamic> json) {
    final rawParams = json['parameters'];
    final params = <AgentActionMetric>[];
    if (rawParams is List) {
      for (final item in rawParams) {
        if (item is Map) {
          params.add(
            AgentActionMetric.fromJson(Map<String, dynamic>.from(item)),
          );
        }
      }
    }

    return AgentApprovalGate(
      id: (json['id'] ?? 'gate_${DateTime.now().millisecondsSinceEpoch}')
          .toString(),
      stepId: (json['stepId'] ?? '').toString(),
      toolName: (json['toolName'] ?? 'create_case_record').toString(),
      badge: (json['badge'] ?? 'GERBANG PERSETUJUAN').toString(),
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      riskLevel: (json['riskLevel'] ?? 'medium').toString(),
      impactDescription: (json['impactDescription'] ?? '').toString(),
      parameters: params,
      approveLabel: (json['approveLabel'] ?? 'Setujui & Jalankan').toString(),
      rejectLabel: (json['rejectLabel'] ?? 'Tolak').toString(),
      status: (json['status'] ?? 'pending').toString(),
      webHref: json['webHref']?.toString(),
      mobileRoute: json['mobileRoute']?.toString(),
      phone: json['phone']?.toString(),
      reminderDays: json['reminderDays'] is num
          ? (json['reminderDays'] as num).toInt()
          : null,
      reminderTitle: json['reminderTitle']?.toString(),
    );
  }
}
