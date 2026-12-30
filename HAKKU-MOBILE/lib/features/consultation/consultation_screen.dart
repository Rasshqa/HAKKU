import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/constants/app_colors.dart';
import '../../core/storage/local_storage.dart';
import '../../domain/ai/agent_action.dart';
import '../../domain/ai/ai_legal_service.dart';
import 'widgets/agent_action_card_widget.dart';
import 'widgets/agent_workflow_widget.dart';

class ConsultationScreen extends StatefulWidget {
  final String? initialMessage;
  const ConsultationScreen({super.key, this.initialMessage});

  @override
  State<ConsultationScreen> createState() => _ConsultationScreenState();
}

/// Penyimpanan sesi aktif di memori proses aplikasi (bertahan saat berpindah halaman,
/// otomatis hilang hanya saat aplikasi ditutup penuh).
class _ActiveMobileConsultationStore {
  static int revision = -1;
  static String? sessionId;
  static List<ConsultationMessage>? messages;
  static bool isSessionSaved = false;
  static bool hasAutoSaved = false;

  static void clear() {
    sessionId = null;
    messages = null;
    isSessionSaved = false;
    hasAutoSaved = false;
  }
}

class _ConsultationScreenState extends State<ConsultationScreen> {
  static const int _autoSaveUserTurnsThreshold = 3;

  final _msgController = TextEditingController();
  final _scrollController = ScrollController();
  late String _sessionId;
  final _revision = LocalStorage.sessionRevision;
  bool _isSessionSaved = false;
  bool _hasAutoSaved = false;
  final List<ConsultationMessage> _messages = [];

  bool _isGenerating = false;
  String _currentThinkingStatus = '';
  CancelToken? _cancelToken;
  StreamSubscription<String>? _streamSub;

  List<ConsultationMessage> _defaultWelcomeMessages() => [
        ConsultationMessage(
          role: ChatRole.assistant,
          content:
              'Halo, saya Hakki. Ceritakan masalah hukum Anda, saya bantu cek dasar pasal JDIH dan langkah penyelesaiannya.',
        ),
      ];

  void _syncActiveSessionStore() {
    if (_revision != LocalStorage.sessionRevision) return;
    _ActiveMobileConsultationStore.revision = _revision;
    _ActiveMobileConsultationStore.sessionId = _sessionId;
    _ActiveMobileConsultationStore.messages = List<ConsultationMessage>.from(_messages);
    _ActiveMobileConsultationStore.isSessionSaved = _isSessionSaved;
    _ActiveMobileConsultationStore.hasAutoSaved = _hasAutoSaved;
  }

  @override
  void initState() {
    super.initState();
    if (_ActiveMobileConsultationStore.revision != _revision) {
      _ActiveMobileConsultationStore.clear();
    }
    final hasIncomingInitial = widget.initialMessage != null &&
        widget.initialMessage!.trim().isNotEmpty;

    if (!hasIncomingInitial &&
        _ActiveMobileConsultationStore.sessionId != null &&
        _ActiveMobileConsultationStore.messages != null &&
        _ActiveMobileConsultationStore.messages!.isNotEmpty) {
      // Pulihkan sesi aktif saat berpindah antar halaman dalam aplikasi
      _sessionId = _ActiveMobileConsultationStore.sessionId!;
      _isSessionSaved = _ActiveMobileConsultationStore.isSessionSaved;
      _hasAutoSaved = _ActiveMobileConsultationStore.hasAutoSaved;
      _messages.addAll(_ActiveMobileConsultationStore.messages!);
    } else {
      _sessionId = 'sess_${DateTime.now().millisecondsSinceEpoch}';
      _messages.addAll(_defaultWelcomeMessages());
      _syncActiveSessionStore();
    }

    if (hasIncomingInitial) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _sendMessage(widget.initialMessage!.trim());
      });
    }
  }

  void _startNewSession() {
    _cancelToken?.cancel();
    _streamSub?.cancel();
    _ActiveMobileConsultationStore.clear();
    setState(() {
      _sessionId = 'sess_${DateTime.now().millisecondsSinceEpoch}';
      _isSessionSaved = false;
      _hasAutoSaved = false;
      _isGenerating = false;
      _currentThinkingStatus = '';
      _messages
        ..clear()
        ..addAll(_defaultWelcomeMessages());
    });
    _syncActiveSessionStore();
  }

  Future<void> _saveCurrentSession({bool silent = false}) async {
    final userMessages =
        _messages.where((m) => m.role == ChatRole.user).toList();
    if (userMessages.isEmpty) {
      if (!silent && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            duration: Duration(seconds: 3),
            showCloseIcon: true,
            content: Text('Mulai percakapan dulu sebelum menyimpan sesi.'),
          ),
        );
      }
      return;
    }

    final firstPrompt = userMessages.first.content.trim();
    final title = firstPrompt.length > 52
        ? '${firstPrompt.substring(0, 52)}...'
        : firstPrompt;

    if (_revision != LocalStorage.sessionRevision) return;
    await LocalStorage.saveConsultationSession({
      'id': _sessionId,
      'title': title,
      'savedAt': DateTime.now().toIso8601String(),
      'messages': _messages
          .map((m) => {
                'role': m.role == ChatRole.user ? 'user' : 'assistant',
                'content': m.content,
                if (m.actions.isNotEmpty)
                  'actions': m.actions.map((a) => a.toJson()).toList(),
              })
          .toList(),
    });

    if (!mounted) return;
    if (!silent) {
      HapticFeedback.mediumImpact();
    }
    setState(() => _isSessionSaved = true);
    _syncActiveSessionStore();
    if (!silent) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          duration: Duration(seconds: 3),
          showCloseIcon: true,
          content: Text('Sesi wawancara tersimpan. Buka kapan saja di Riwayat.'),
        ),
      );
    }
  }

  Future<void> _maybeAutoSaveLongSession() async {
    final userTurns = _messages.where((m) => m.role == ChatRole.user).length;
    if (userTurns < _autoSaveUserTurnsThreshold) return;
    final isFirstAutoSave = !_hasAutoSaved;
    _hasAutoSaved = true;
    await _saveCurrentSession(silent: true);
    if (isFirstAutoSave && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          duration: Duration(seconds: 3),
          showCloseIcon: true,
          content: Text('Percakapan panjang otomatis tersimpan ke Riwayat.'),
        ),
      );
    }
  }

  void _loadSavedSession(Map<String, dynamic> session) {
    final rawMsgs = (session['messages'] as List<dynamic>? ?? [])
        .whereType<Map>()
        .map((m) {
          final rawActs = m['actions'];
          final parsedActs = <AgentActionCard>[];
          if (rawActs is List) {
            for (final a in rawActs) {
              if (a is Map) {
                parsedActs.add(
                  AgentActionCard.fromJson(Map<String, dynamic>.from(a)),
                );
              }
            }
          }
          return ConsultationMessage(
            role: m['role'] == 'user' ? ChatRole.user : ChatRole.assistant,
            content: (m['content'] ?? '').toString(),
            actions: parsedActs,
          );
        })
        .toList();
    if (rawMsgs.isEmpty) return;

    setState(() {
      _sessionId = (session['id'] ?? _sessionId).toString();
      _isSessionSaved = true;
      _hasAutoSaved =
          rawMsgs.where((m) => m.role == ChatRole.user).length >=
              _autoSaveUserTurnsThreshold;
      _messages
        ..clear()
        ..addAll(rawMsgs);
    });
    _syncActiveSessionStore();
    _scrollToBottom();
  }

  void _showSavedSessionsModal() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final saved = LocalStorage.getSavedConsultations();
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      decoration: BoxDecoration(
                        color: HakkuColors.border,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Riwayat Wawancara Tersimpan',
                        style: TextStyle(
                            fontSize: 15, fontWeight: FontWeight.bold),
                      ),
                      TextButton.icon(
                        onPressed: () {
                          Navigator.pop(ctx);
                          _startNewSession();
                        },
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text('Sesi Baru'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (saved.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 20),
                      child: Center(
                        child: Text(
                          'Belum ada sesi wawancara yang disimpan.',
                          style: TextStyle(
                              fontSize: 13, color: HakkuColors.textMuted),
                        ),
                      ),
                    )
                  else
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 360),
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: saved.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, idx) {
                          final s = saved[idx];
                          final id = (s['id'] ?? '').toString();
                          final title = (s['title'] ?? 'Wawancara').toString();
                          final count =
                              (s['messages'] as List<dynamic>? ?? []).length;
                          return Container(
                            decoration: BoxDecoration(
                              color: HakkuColors.background,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: HakkuColors.border),
                            ),
                            child: ListTile(
                              dense: true,
                              title: Text(
                                title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontSize: 13, fontWeight: FontWeight.bold),
                              ),
                              subtitle: Text(
                                '$count pesan tersimpan',
                                style: const TextStyle(
                                    fontSize: 11,
                                    color: HakkuColors.textMuted),
                              ),
                              onTap: () {
                                Navigator.pop(ctx);
                                _loadSavedSession(s);
                              },
                              trailing: IconButton(
                                icon: const Icon(Icons.delete_outline,
                                    size: 18, color: HakkuColors.danger),
                                onPressed: () async {
                                  await LocalStorage.deleteConsultationSession(
                                      id);
                                  setModalState(() {});
                                },
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  void dispose() {
    _streamSub?.cancel();
    _cancelToken?.cancel();
    _msgController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
        );
      }
    });
  }

  Future<void> _sendMessage(String content) async {
    final trimmed = content.trim();
    if (trimmed.isEmpty || _isGenerating) return;

    HapticFeedback.lightImpact();
    _msgController.clear();

    setState(() {
      _messages.add(ConsultationMessage(
        role: ChatRole.user,
        content: trimmed,
      ));
      _isGenerating = true;
      _currentThinkingStatus = 'Menganalisis duduk perkara...';
    });
    _syncActiveSessionStore();
    _scrollToBottom();

    _cancelToken = CancelToken();

    // Buat slot pesan asisten kosong yang siap menerima streaming token
    final assistantMsg = ConsultationMessage(
      role: ChatRole.assistant,
      content: '',
    );

    int assistantIndex = -1;
    bool hasAddedAssistant = false;
    List<AgentActionCard> pendingActions = const [];
    AgentPlan? pendingPlan;
    List<AgentApprovalGate> pendingGates = const [];

    try {
      final stream = AiLegalService.streamReply(
        sessionId: _sessionId,
        history: _messages,
        currentMessage: trimmed,
        onStatusUpdate: (status) {
          if (mounted) {
            setState(() {
              _currentThinkingStatus = status;
            });
          }
        },
        onActionsReceived: (actions) {
          pendingActions = actions;
          if (mounted &&
              hasAddedAssistant &&
              assistantIndex >= 0 &&
              assistantIndex < _messages.length) {
            setState(() {
              _messages[assistantIndex] = ConsultationMessage(
                role: ChatRole.assistant,
                content: _messages[assistantIndex].content,
                actions: pendingActions,
                agentPlan: pendingPlan,
                approvalGates: pendingGates,
              );
            });
          }
        },
        onWorkflowReceived: (plan, gates) {
          pendingPlan = plan;
          pendingGates = gates;
          if (mounted &&
              hasAddedAssistant &&
              assistantIndex >= 0 &&
              assistantIndex < _messages.length) {
            setState(() {
              _messages[assistantIndex] = ConsultationMessage(
                role: ChatRole.assistant,
                content: _messages[assistantIndex].content,
                actions: pendingActions,
                agentPlan: pendingPlan,
                approvalGates: pendingGates,
              );
            });
          }
        },
        onSessionLimitExceeded: (notice) {
          if (!mounted) return;
          _saveCurrentSession(silent: true);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              duration: const Duration(seconds: 5),
              showCloseIcon: true,
              content: Text(notice),
              action: SnackBarAction(
                label: 'Sesi Baru',
                onPressed: _startNewSession,
              ),
            ),
          );
        },
        cancelToken: _cancelToken,
      );

      _streamSub = stream.listen(
        (partialText) {
          if (!mounted) return;
          setState(() {
            if (!hasAddedAssistant) {
              _messages.add(assistantMsg);
              assistantIndex = _messages.length - 1;
              hasAddedAssistant = true;
            }
            if (assistantIndex >= 0 && assistantIndex < _messages.length) {
              _messages[assistantIndex] = ConsultationMessage(
                role: ChatRole.assistant,
                content: partialText,
                actions: pendingActions,
                agentPlan: pendingPlan,
                approvalGates: pendingGates,
              );
            }
          });
          _scrollToBottom();
        },
        onError: (err) {
          if (!mounted) return;
          setState(() {
            _isGenerating = false;
            _currentThinkingStatus = '';
          });
        },
        onDone: () {
          if (!mounted) return;
          HapticFeedback.selectionClick();
          setState(() {
            _isGenerating = false;
            _currentThinkingStatus = '';
          });
          _syncActiveSessionStore();
          _maybeAutoSaveLongSession();
          _scrollToBottom();
        },
      );
    } catch (_) {
      if (mounted) {
        setState(() {
          _isGenerating = false;
          _currentThinkingStatus = '';
        });
      }
    }
  }

  void _stopGeneration() {
    HapticFeedback.mediumImpact();
    _cancelToken?.cancel('User stopped generation');
    _streamSub?.cancel();
    setState(() {
      _isGenerating = false;
      _currentThinkingStatus = '';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: HakkuColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1.5),
          child: Container(color: HakkuColors.border, height: 1.5),
        ),
        title: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: HakkuColors.primary,
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(Icons.support_agent,
                  color: Colors.white, size: 18),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Tanya Hakki',
                    style: GoogleFonts.sora(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: HakkuColors.textMain,
                    ),
                  ),
                  Text(
                    'Asisten Paralegal Digital • Korpus JDIH RI',
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                      color: HakkuColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: Icon(
              _isSessionSaved
                  ? Icons.bookmark_added
                  : Icons.bookmark_add_outlined,
              color: HakkuColors.primary,
            ),
            tooltip: 'Simpan Sesi Wawancara',
            onPressed: () => _saveCurrentSession(),
          ),
          IconButton(
            icon: const Icon(Icons.history, color: HakkuColors.primary),
            tooltip: 'Riwayat Sesi Tersimpan',
            onPressed: _showSavedSessionsModal,
          ),
          IconButton(
            icon: const Icon(Icons.warning_amber_rounded,
                color: HakkuColors.danger),
            tooltip: 'Bantuan Darurat',
            onPressed: () => context.push('/darurat'),
          ),
        ],
      ),
      body: Column(
        children: [
          // Info bar
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
            color: HakkuColors.primaryLight,
            child: Row(
              children: [
                const Icon(Icons.shield_outlined,
                    size: 13, color: HakkuColors.primary),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'Telaah awal paralegal berbasis hukum positif RI (bukan pengganti advokat).',
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                      color: HakkuColors.primary,
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Chat messages
          Expanded(
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              itemCount: _messages.length +
                  (_isGenerating && _currentThinkingStatus.isNotEmpty &&
                          (_messages.isEmpty || _messages.last.isUser)
                      ? 1
                      : 0),
              itemBuilder: (context, index) {
                if (index == _messages.length) {
                  return _ThinkingIndicator(status: _currentThinkingStatus);
                }
                final msg = _messages[index];
                final isLastStreaming = _isGenerating &&
                    index == _messages.length - 1 &&
                    !msg.isUser;

                return _ChatBubble(
                  message: msg,
                  isStreaming: isLastStreaming,
                ).animate().fadeIn(duration: 180.ms);
              },
            ),
          ),

          // Quick prompts
          if (_messages.length <= 2 && !_isGenerating)
            _QuickPrompts(onTap: _sendMessage),

          // Input area
          _ChatInput(
            controller: _msgController,
            onSend: () => _sendMessage(_msgController.text),
            onStop: _stopGeneration,
            isGenerating: _isGenerating,
          ),
        ],
      ),
    );
  }
}

class _ChatBubble extends StatelessWidget {
  final ConsultationMessage message;
  final bool isStreaming;

  const _ChatBubble({
    required this.message,
    this.isStreaming = false,
  });

  @override
  Widget build(BuildContext context) {
    final isUser = message.isUser;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment:
            isUser ? MainAxisAlignment.end : MainAxisAlignment.start,
        children: [
          if (!isUser) ...[
            Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(
                color: HakkuColors.primary,
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(Icons.support_agent,
                  color: Colors.white, size: 16),
            ),
            const SizedBox(width: 8),
          ],
          Flexible(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: isUser ? HakkuColors.primary : Colors.white,
                borderRadius: BorderRadius.only(
                  topLeft: const Radius.circular(12),
                  topRight: const Radius.circular(12),
                  bottomLeft: isUser
                      ? const Radius.circular(12)
                      : const Radius.circular(2),
                  bottomRight: isUser
                      ? const Radius.circular(2)
                      : const Radius.circular(12),
                ),
                border: isUser
                    ? null
                    : Border.all(color: HakkuColors.border, width: 1.2),
                boxShadow: isUser
                    ? null
                    : [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.04),
                          blurRadius: 4,
                          offset: const Offset(0, 2),
                        )
                      ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _LegalMarkdownRenderer(
                    content: message.content,
                    isUser: isUser,
                    isStreaming: isStreaming,
                  ),
                  if (!isUser && !isStreaming && message.actions.isNotEmpty)
                    ...message.actions.map(
                      (card) => AgentActionCardWidget(
                        card: card,
                        onSaveCaseProposal: (proposal) async {
                          final now = DateTime.now();
                          final code =
                              'HK-${now.year}-${(now.millisecondsSinceEpoch % 9000) + 1000}';
                          await LocalStorage.saveCase(
                            LocalCaseRecord(
                              caseCode: code,
                              title: proposal.title,
                              category: (proposal.prefill?['category'] ??
                                      'general_dispute')
                                  .toString(),
                              categoryLabel: 'Dari Wawancara AI',
                              urgencyLevel: 'normal',
                              originalStory: proposal.summary,
                              status: 'active',
                              createdAt: now,
                              knownFacts: [proposal.summary],
                              unknownFacts: const [],
                              checklist: const [
                                'Kumpulkan dan amankan seluruh bukti tertulis & tangkapan layar',
                                'Susun draf surat somasi/bipartit melalui perangkat HAKKU',
                              ],
                              completedChecklistIndices: const [],
                            ),
                          );
                          if (!context.mounted) return;
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              duration: const Duration(seconds: 3),
                              showCloseIcon: true,
                              content: Text(
                                'Berkas $code tersimpan di Kasus Saya.',
                              ),
                            ),
                          );
                          context.go('/kasus');
                        },
                      ),
                    ),
                  if (!isUser &&
                      !isStreaming &&
                      (message.agentPlan != null ||
                          message.approvalGates.isNotEmpty))
                    AgentWorkflowWidget(
                      plan: message.agentPlan,
                      approvalGates: message.approvalGates,
                    ),
                ],
              ),
            ),
          ),
          if (isUser) ...[
            const SizedBox(width: 8),
            Container(
              width: 30,
              height: 30,
              decoration: BoxDecoration(
                color: HakkuColors.primaryLight,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: HakkuColors.primary.withValues(alpha: 0.3),
                ),
              ),
              child: const Icon(Icons.person_outline,
                  color: HakkuColors.primary, size: 16),
            ),
          ],
        ],
      ),
    );
  }
}

/// Renderer Teks Markdown Hukum Berpresisi Tinggi
class _LegalMarkdownRenderer extends StatelessWidget {
  final String content;
  final bool isUser;
  final bool isStreaming;

  const _LegalMarkdownRenderer({
    required this.content,
    required this.isUser,
    this.isStreaming = false,
  });

  @override
  Widget build(BuildContext context) {
    if (isUser) {
      return Text(
        content,
        style: GoogleFonts.inter(
          fontSize: 13.5,
          height: 1.5,
          color: Colors.white,
        ),
      );
    }

    final spans = <InlineSpan>[];
    final lines = content.split('\n');

    for (int i = 0; i < lines.length; i++) {
      final line = lines[i];

      // Parse bold **text**
      final parts = line.split('**');
      for (int j = 0; j < parts.length; j++) {
        final isBold = j.isOdd;
        final partText = parts[j];

        // Format highlight untuk pasal/UU
        if (!isBold && _containsStatuteCitation(partText)) {
          spans.add(_buildStatuteTextSpan(partText));
        } else {
          spans.add(TextSpan(
            text: partText,
            style: GoogleFonts.inter(
              fontSize: 13,
              height: 1.55,
              fontWeight: isBold ? FontWeight.w700 : FontWeight.w400,
              color: isBold ? HakkuColors.primaryHover : HakkuColors.textMain,
            ),
          ));
        }
      }

      if (i < lines.length - 1) {
        spans.add(const TextSpan(text: '\n'));
      }
    }

    // Tambahkan kursor berkedip jika sedang streaming
    if (isStreaming) {
      spans.add(
        WidgetSpan(
          alignment: PlaceholderAlignment.middle,
          child: Container(
            margin: const EdgeInsets.only(left: 2),
            width: 7,
            height: 14,
            decoration: const BoxDecoration(
              color: HakkuColors.primary,
              shape: BoxShape.rectangle,
            ),
          ).animate(onPlay: (c) => c.repeat(reverse: true)).fade(
                duration: const Duration(milliseconds: 400),
              ),
        ),
      );
    }

    return RichText(
      text: TextSpan(children: spans),
    );
  }

  bool _containsStatuteCitation(String text) {
    final lower = text.toLowerCase();
    return lower.contains('pasal') ||
        lower.contains('pp no.') ||
        lower.contains('uu no.') ||
        lower.contains('kuhp') ||
        lower.contains('kuhperdata') ||
        lower.contains('pojk');
  }

  TextSpan _buildStatuteTextSpan(String text) {
    return TextSpan(
      text: text,
      style: GoogleFonts.inter(
        fontSize: 13,
        height: 1.55,
        fontWeight: FontWeight.w500,
        color: HakkuColors.primary,
      ),
    );
  }
}

class _ThinkingIndicator extends StatelessWidget {
  final String status;
  const _ThinkingIndicator({required this.status});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: HakkuColors.primary,
              borderRadius: BorderRadius.circular(10),
            ),
            child:
                const Icon(Icons.support_agent, color: Colors.white, size: 16),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: HakkuColors.border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                SizedBox(
                  width: 12,
                  height: 12,
                  child: CircularProgressIndicator(
                    strokeWidth: 1.8,
                    valueColor: AlwaysStoppedAnimation<Color>(HakkuColors.primary),
                  ),
                ),
                const SizedBox(width: 10),
                Text(
                  status,
                  style: GoogleFonts.inter(
                    fontSize: 11.5,
                    fontStyle: FontStyle.italic,
                    color: HakkuColors.textMuted,
                  ),
                ),
              ],
            ),
          ).animate().fadeIn(),
        ],
      ),
    );
  }
}

class _QuickPrompts extends StatelessWidget {
  final ValueChanged<String> onTap;

  const _QuickPrompts({required this.onTap});

  static const _prompts = [
    'Apa hak pesangon saya saat kena PHK sepihak?',
    'Gaji saya tertunda 2 bulan, apa langkah hukumnya?',
    'Saya diteror debt collector pinjol ilegal, bagaimana lapornya?',
    'Bagaimana cara memblokir rekening penipu online?',
  ];

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: _prompts.map((prompt) {
          return GestureDetector(
            onTap: () {
              HapticFeedback.selectionClick();
              onTap(prompt);
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: HakkuColors.primary.withValues(alpha: 0.35),
                  width: 1.2,
                ),
              ),
              child: Text(
                prompt,
                style: GoogleFonts.inter(
                  fontSize: 11.5,
                  color: HakkuColors.primary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}

class _ChatInput extends StatelessWidget {
  final TextEditingController controller;
  final VoidCallback onSend;
  final VoidCallback onStop;
  final bool isGenerating;

  const _ChatInput({
    required this.controller,
    required this.onSend,
    required this.onStop,
    required this.isGenerating,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.only(
        left: 16,
        right: 8,
        top: 8,
        bottom: MediaQuery.of(context).padding.bottom + 8,
      ),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: HakkuColors.border)),
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: controller,
              maxLines: 4,
              minLines: 1,
              textInputAction: TextInputAction.send,
              onSubmitted: (_) => isGenerating ? null : onSend(),
              style: GoogleFonts.inter(fontSize: 13),
              decoration: InputDecoration(
                hintText: isGenerating
                    ? 'Hakki sedang menyusun jawaban...'
                    : 'Tanyakan masalah hukummu...',
                hintStyle: GoogleFonts.inter(
                  fontSize: 12.5,
                  color: HakkuColors.textMuted,
                ),
                border: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(24)),
                  borderSide: BorderSide(color: HakkuColors.border),
                ),
                enabledBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(24)),
                  borderSide: BorderSide(color: HakkuColors.border),
                ),
                focusedBorder: const OutlineInputBorder(
                  borderRadius: BorderRadius.all(Radius.circular(24)),
                  borderSide:
                      BorderSide(color: HakkuColors.primary, width: 2),
                ),
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 44,
            height: 44,
            child: FloatingActionButton(
              mini: true,
              elevation: 0,
              backgroundColor:
                  isGenerating ? HakkuColors.danger : HakkuColors.primary,
              onPressed: isGenerating ? onStop : onSend,
              child: Icon(
                isGenerating ? Icons.stop_rounded : Icons.send_rounded,
                size: 20,
                color: Colors.white,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
