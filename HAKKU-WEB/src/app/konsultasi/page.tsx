"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Send,
  Scale,
  MessageSquare,
  FileText,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FolderPlus,
  Clock,
  ChevronRight,
  Bookmark,
  History,
  Trash2,
  Plus,
  X,
} from "lucide-react";
import { HakkiDuoInteractive } from "@/components/mascot/HakkiDuoInteractive";
import {
  ChatMessage,
  ConsultationAssessment,
  MAX_CONSULTATION_TURNS,
  MAX_USER_MESSAGE_LENGTH,
  TURN_WARNING_THRESHOLD,
} from "@/modules/ai/consultation";
import { triggerConfetti } from "@/lib/confetti";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { AgentActionCards } from "@/components/consultation/AgentActionCards";
import { AgentWorkflowPanel } from "@/components/consultation/AgentWorkflowPanel";

const DEFAULT_TACTICAL_CHIPS = [
  "Bagaimana jika perusahaan menolak perundingan bipartit?",
  "Kapan batas waktu lapor mediasi ke Disnaker?",
  "Berapa estimasi pesangon yang berhak saya terima?",
  "Apa langkah hukum jika ijazah asli ditahan perusahaan?",
  "Bagaimana cara somasi pemilik kontrakan yang menahan deposit?",
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "welcome-1",
    role: "assistant",
    content: `Halo! Saya Hakki si Kancil, sahabat sadar hukum dan pendamping paralegal digital Anda di HAKKU.

Selamat datang di Ruang Wawancara dan Konsultasi Hukum. Saya akan mendampingi Anda membedah duduk perkara, menelaah pasal undang-undang yang relevan, serta menyusun langkah taktis yang aman.

Ceritakan apa yang terjadi: siapa pihak yang terlibat, apa yang disepakati, dan apa kerugian yang Anda alami? Saya siap menyimak dan menganalisis dasar hukumnya.`,
    timestamp: "Baru saja",
  },
];

interface SavedConsultationSession {
  id: string;
  title: string;
  savedAt: string;
  messages: ChatMessage[];
  assessment: ConsultationAssessment | null;
}

const SAVED_SESSIONS_KEY = "hakku_saved_consultations_v1";

export default function KonsultasiPage() {
  // Selalu mulai sesi baru setiap kali halaman/tab dibuka ulang
  const [sessionId, setSessionId] = useState<string>(() => `sess_${Date.now()}`);
  const [savedSessions, setSavedSessions] = useState<SavedConsultationSession[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [sessionToast, setSessionToast] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"interview" | "discussion">("interview");
  const [assessment, setAssessment] = useState<ConsultationAssessment | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [savedCaseCode, setSavedCaseCode] = useState("");
  const [mobileTab, setMobileTab] = useState<"chat" | "dossier">("chat");
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);

  // Rate Limiting & Session Turn Limit States
  const [turnInfo, setTurnInfo] = useState<{
    currentTurn: number;
    maxTurns: number;
    remainingTurns: number;
    isLimitReached: boolean;
  }>({
    currentTurn: 0,
    maxTurns: MAX_CONSULTATION_TURNS,
    remainingTurns: MAX_CONSULTATION_TURNS,
    isLimitReached: false,
  });
  const [rateLimitCooldown, setRateLimitCooldown] = useState<number>(0);

  // Active cooldown countdown timer
  useEffect(() => {
    if (rateLimitCooldown <= 0) return;
    const timer = setInterval(() => {
      setRateLimitCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitCooldown]);

  const messagesRef = useRef<ChatMessage[]>(INITIAL_MESSAGES);
  const isSendingRef = useRef(false);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Muat daftar riwayat tersimpan (tanpa memulihkan otomatis — selalu mulai sesi baru)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_SESSIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedConsultationSession[];
        if (Array.isArray(parsed)) setSavedSessions(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const showTimedToast = useCallback((msg: string) => {
    setSessionToast(msg);
    setTimeout(() => setSessionToast(null), 3000);
  }, []);

  const handleSaveSession = useCallback(() => {
    const userMsgs = messages.filter((m) => m.role === "user");
    if (userMsgs.length === 0) {
      showTimedToast("Mulai percakapan dulu sebelum menyimpan sesi.");
      return;
    }
    const first = userMsgs[0].content.trim();
    const title = first.length > 56 ? `${first.slice(0, 56)}...` : first;
    const entry: SavedConsultationSession = {
      id: sessionId,
      title,
      savedAt: new Date().toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      messages,
      assessment,
    };
    setSavedSessions((prev) => {
      const next = [entry, ...prev.filter((s) => s.id !== sessionId)].slice(0, 30);
      try {
        localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showTimedToast("Sesi wawancara disimpan. Buka kapan saja di Riwayat.");
  }, [messages, assessment, sessionId, showTimedToast]);

  const handleLoadSession = useCallback((s: SavedConsultationSession) => {
    setSessionId(s.id);
    setMessages(s.messages);
    setAssessment(s.assessment);
    setShowHistoryModal(false);
    showTimedToast("Sesi wawancara dibuka kembali.");
  }, [showTimedToast]);

  const handleDeleteSession = useCallback((id: string) => {
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem(SAVED_SESSIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleStartFreshSession = useCallback(() => {
    setSessionId(`sess_${Date.now()}`);
    setMessages(INITIAL_MESSAGES);
    setAssessment(null);
    setIsSaved(false);
    setSavedCaseCode("");
    setShowHistoryModal(false);
  }, []);

  // Keep messagesRef in sync with messages state without triggering re-renders
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Smooth scroll ONLY the chat messages container — never jolting the whole browser window
  const scrollToBottom = useCallback((smooth = true) => {
    if (chatScrollContainerRef.current) {
      chatScrollContainerRef.current.scrollTo({
        top: chatScrollContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    }
  }, []);

  // Auto-scroll chat container when messages or loading state changes
  useEffect(() => {
    scrollToBottom(true);
  }, [messages, isLoading, scrollToBottom]);

  const userTurns = messages.filter((m) => m.role === "user").length;
  const isLimitReached = userTurns >= MAX_CONSULTATION_TURNS || turnInfo.isLimitReached;
  const remainingTurns = Math.max(0, MAX_CONSULTATION_TURNS - userTurns);

  // Reliable, single-dispatch message handler (prevents duplicate responses)
  const handleSendMessage = useCallback(async (textToSend?: string) => {
    const rawText = (textToSend !== undefined ? textToSend : inputText).trim();
    if (!rawText || isSendingRef.current || isLimitReached || rateLimitCooldown > 0) return;

    // Enforce character limit per message
    const text = rawText.slice(0, MAX_USER_MESSAGE_LENGTH);

    // Set locks & state immediately
    isSendingRef.current = true;
    setIsLoading(true);
    setInputText("");
    setIsTyping(false);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    };

    const nextMessages = [...messagesRef.current, userMsg];
    setMessages(nextMessages);

    try {
      const response = await fetch("/api/consultation/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          mode,
        }),
      });

      // Handle HTTP 401 Unauthorized (Fitur AI Memerlukan Login)
      if (response.status === 401) {
        const json = await response.json().catch(() => null);
        const authMsg: ChatMessage = {
          id: `assistant-auth-${Date.now()}`,
          role: "assistant",
          content: `${
            json?.error ||
            "Akses ditolak. Fitur Wawancara AI hanya dapat digunakan oleh pengguna yang telah masuk dengan akun Google."
          } Silakan masuk ke akun HAKKU untuk melanjutkan sesi ini.`,
          timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((current) => [...current, authMsg]);
        return;
      }

      // Handle HTTP 429 Rate Limiting
      if (response.status === 429) {
        const json = await response.json().catch(() => null);
        const retrySec = json?.rateLimit?.retryAfterSec || 30;
        setRateLimitCooldown(retrySec);

        const rateLimitMsg: ChatMessage = {
          id: `assistant-ratelimit-${Date.now()}`,
          role: "assistant",
          content:
            json?.error ||
            `Anda mengirim pesan terlalu cepat. Silakan tunggu ${retrySec} detik sebelum mengirim pesan berikutnya demi menjaga stabilitas layanan.`,
          timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((current) => [...current, rateLimitMsg]);
        return;
      }

      if (response.ok) {
        const json = await response.json();
        if (json.success && json.data) {
          if (json.data.turnInfo) {
            setTurnInfo(json.data.turnInfo);
          }

          const assistantMsg: ChatMessage = {
            id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: "assistant",
            content: json.data.reply,
            actions: Array.isArray(json.data.actions) ? json.data.actions : undefined,
            agentPlan: json.data.agentPlan || undefined,
            approvalGates: Array.isArray(json.data.approvalGates)
              ? json.data.approvalGates
              : undefined,
            timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          };
          setMessages((current) => [...current, assistantMsg]);
          if (json.data.assessment) {
            setAssessment(json.data.assessment);
          }
          return;
        }
      }

      // Safe fallback response if backend response is unsuccessful
      const fallbackMsg: ChatMessage = {
        id: `assistant-fallback-${Date.now()}`,
        role: "assistant",
        content: `Saya menerima pesan Anda. Berdasarkan regulasi hukum positif Indonesia, pastikan Anda selalu mengamankan bukti tertulis, bukti transfer, dan riwayat percakapan sebelum mengambil langkah perundingan bipartit atau somasi resmi.`,
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((current) => [...current, fallbackMsg]);
    } catch (err) {
      console.error("Error in consultation chat:", err);
      const networkErrorMsg: ChatMessage = {
        id: `assistant-error-${Date.now()}`,
        role: "assistant",
        content: `Koneksi ke asisten hukum terputus sementara. Silakan periksa jaringan internet Anda lalu kirim ulang pesan Anda.`,
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((current) => [...current, networkErrorMsg]);
    } finally {
      setIsLoading(false);
      isSendingRef.current = false;
    }
  }, [inputText, mode, isLimitReached, rateLimitCooldown]);

  // Initial story ingestion from sessionStorage (runs once on mount)
  const hasIngestedRef = useRef(false);
  useEffect(() => {
    if (typeof window !== "undefined" && !hasIngestedRef.current) {
      hasIngestedRef.current = true;
      const stored = sessionStorage.getItem("hakku_initial_story");
      if (stored && stored.trim().length > 5) {
        sessionStorage.removeItem("hakku_initial_story");
        handleSendMessage(stored.trim());
      }
    }
  }, [handleSendMessage]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    setIsTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setIsTyping(false);
    }, 600);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleSaveToCase = async () => {
    if (!assessment) return;
    try {
      const userMessagesText =
        messages
          .filter((m) => m.role === "user")
          .map((m) => m.content)
          .join("\n\n") ||
        `Konsultasi hukum terkait ${assessment.categoryLabel}`;

      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `Konsultasi: ${assessment.categoryLabel}`,
          factSummary: {
            originalStory: userMessagesText,
            category: assessment.category,
            categoryLabel: assessment.categoryLabel,
            urgencyLevel: assessment.urgencyLevel,
            knownFacts:
              assessment.confirmedFacts.length > 0
                ? assessment.confirmedFacts
                : ["Kronologi awal tercatat melalui wawancara interaktif."],
            unknownFacts: assessment.missingEvidence,
            clarifications: [],
          },
          legalSource: {
            id: `src-${assessment.category}`,
            title:
              assessment.articlesCited[0]?.articleLabel ||
              "Peraturan Perundang-Undangan Terkait",
            sourceUrl: "https://jdih.go.id",
            articles:
              assessment.articlesCited.length > 0
                ? assessment.articlesCited.map((a, idx) => ({
                    id: `art-${idx + 1}`,
                    lawNumber: a.topic,
                    article: a.articleLabel,
                    summary: a.explanation,
                    relevanceNote: "Relevan dengan duduk perkara hasil wawancara.",
                  }))
                : [
                    {
                      id: "art-1",
                      lawNumber: "Hukum Positif Indonesia",
                      article: "Ketentuan Terkait",
                      summary: assessment.recommendedAction,
                      relevanceNote: "Evaluasi awal wawancara.",
                    },
                  ],
            actionOptions: [
              {
                title: "Langkah Penyelesaian yang Direkomendasikan",
                rationale: assessment.recommendedAction,
              },
            ],
            uncertainties: assessment.missingEvidence,
          },
          checklistItems: assessment.missingEvidence.map((ev, i) => ({
            id: `item-${i + 1}`,
            title: ev,
            description: "Dokumen pendukung untuk memperkuat pembuktian perkara.",
            required: i === 0,
            isCompleted: false,
          })),
        }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setIsSaved(true);
          setSavedCaseCode(json.data.caseCode);
          triggerConfetti({ particleCount: 70, spread: 60 });
        }
      }
    } catch (err) {
      console.error("Gagal menyimpan berkas:", err);
    }
  };

  const handleResetChat = () => {
    setMessages(INITIAL_MESSAGES);
    setAssessment(null);
    setIsSaved(false);
    setSavedCaseCode("");
    setInputText("");
    setIsLoading(false);
    isSendingRef.current = false;
    setTurnInfo({
      currentTurn: 0,
      maxTurns: MAX_CONSULTATION_TURNS,
      remainingTurns: MAX_CONSULTATION_TURNS,
      isLimitReached: false,
    });
    setRateLimitCooldown(0);
  };

  return (
    <div className="flex-1 bg-brand-bg flex flex-col min-h-[calc(100vh-8rem)]">
      {/* Subheader Toolbar */}
      <div className="bg-white border-b border-brand-border px-4 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto space-y-2">
          <Breadcrumbs
            items={[
              { label: "Ruang Konsultasi & Wawancara" },
            ]}
          />
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-brand-primary text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold text-brand-text leading-tight">
                    Ruang Wawancara & Konsultasi Hukum Hakki
                  </h1>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E8EEF5] text-brand-primary border border-[#1B365D]/25">
                    AI Paralegal
                  </span>
                </div>
                <p className="text-[11px] text-brand-muted hidden sm:block">
                  Wawancara interaktif dua arah berlandaskan hukum positif Indonesia
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-2">
              {/* Session Turn Limit Indicator */}
              <div
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-brand-border text-xs font-semibold text-brand-text shadow-2xs"
                title={`Sesi tanya-jawab: ${userTurns} dari ${MAX_CONSULTATION_TURNS}`}
              >
                <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                <span className="tabular-nums">
                  Sesi: {userTurns}/{MAX_CONSULTATION_TURNS}
                </span>
                <div className="w-10 sm:w-14 h-1.5 bg-gray-200 rounded-full overflow-hidden ml-0.5">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isLimitReached
                        ? "bg-[#1B365D]"
                        : userTurns >= TURN_WARNING_THRESHOLD
                        ? "bg-amber-500"
                        : "bg-brand-primary"
                    }`}
                    style={{
                      width: `${Math.min(100, (userTurns / MAX_CONSULTATION_TURNS) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Mode Toggle Switcher */}
              <div className="inline-flex rounded-lg border border-brand-border p-0.5 bg-gray-50 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMode("interview")}
                  className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                    mode === "interview"
                      ? "bg-white text-brand-primary shadow-xs"
                      : "text-brand-muted hover:text-brand-text"
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Wawancara</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("discussion")}
                  className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                    mode === "discussion"
                      ? "bg-white text-brand-primary shadow-xs"
                      : "text-brand-muted hover:text-brand-text"
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Diskusi Terbuka</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1B365D]/30 bg-[#E8EEF5] text-[#1B365D] hover:bg-[#dce6f2] text-xs font-bold transition-colors min-touch-target"
                title="Simpan Sesi Wawancara"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Simpan Sesi</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors min-touch-target"
                title="Buka Riwayat Sesi Tersimpan"
              >
                <History className="w-3.5 h-3.5" />
                <span>Riwayat ({savedSessions.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowResetConfirmModal(true)}
                className="p-2 text-brand-muted hover:text-brand-text hover:bg-gray-100 rounded-lg transition-colors border border-transparent hover:border-brand-border min-touch-target"
                title="Mulai Sesi Baru"
                aria-label="Mulai Sesi Baru"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Tab Switcher (Visible only on screens below lg) */}
      <div className="lg:hidden max-w-7xl mx-auto w-full px-4 pt-3 pb-1">
        <div className="flex items-center p-1 bg-gray-100 border border-brand-border rounded-xl">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 min-h-[40px] ${
              mobileTab === "chat"
                ? "bg-white text-brand-primary shadow-xs"
                : "text-brand-muted hover:text-brand-text"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Obrolan Wawancara</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("dossier")}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 min-h-[40px] ${
              mobileTab === "dossier"
                ? "bg-white text-brand-primary shadow-xs"
                : "text-brand-muted hover:text-brand-text"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Berkas & Hasil Hukum</span>
            {assessment && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#E8EEF5] text-brand-primary font-bold">
                {assessment.strengthScore}%
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Workspace: Split-Screen Chat & Live Legal Assessment Panel */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Chat Conversation Stream (7 Cols on desktop, tab-controlled on mobile) */}
        <div
          className={`lg:col-span-7 flex flex-col bg-white border border-brand-border rounded-2xl shadow-xs overflow-hidden h-[68vh] sm:h-[74vh] lg:h-[78vh] ${
            mobileTab === "chat" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Messages Scroll Area — strictly isolated scroll container to prevent page jumping */}
          <div
            ref={chatScrollContainerRef}
            className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4"
          >
            {messages.map((m) => {
              const isAssistant = m.role === "assistant";
              return (
                <div
                  key={m.id}
                  className={`flex items-start gap-2.5 sm:gap-3 ${
                    isAssistant ? "justify-start" : "justify-end"
                  }`}
                >
                  {isAssistant && (
                    <div className="shrink-0 mt-0.5">
                      <div className="w-8 h-8 rounded-full bg-[#E8EEF5] border border-[#1B365D]/25 flex items-center justify-center text-brand-primary shadow-2xs">
                        <Scale className="w-4 h-4" />
                      </div>
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] sm:max-w-[82%] rounded-2xl p-3.5 sm:p-4 text-xs sm:text-sm leading-relaxed ${
                      isAssistant
                        ? "bg-gray-50 border border-brand-border text-brand-text"
                        : "bg-brand-primary text-white shadow-xs"
                    }`}
                  >
                    <div className="whitespace-pre-wrap font-sans">
                      {m.content}
                    </div>
                    {isAssistant && m.actions && m.actions.length > 0 && (
                      <AgentActionCards
                        actions={m.actions}
                        onSaveCaseProposal={() => handleSaveToCase()}
                        isCaseSaved={isSaved}
                      />
                    )}
                    {isAssistant &&
                      (m.agentPlan || (m.approvalGates && m.approvalGates.length > 0)) && (
                        <AgentWorkflowPanel
                          plan={m.agentPlan}
                          approvalGates={m.approvalGates}
                          onGateResolved={(_, decision, result) => {
                            if (
                              decision === "approved" &&
                              typeof result?.caseCode === "string"
                            ) {
                              setIsSaved(true);
                              setSavedCaseCode(result.caseCode);
                              triggerConfetti();
                              showTimedToast(
                                `Berkas ${result.caseCode} tersimpan ke Kasus Saya.`
                              );
                            }
                          }}
                        />
                      )}
                    <div
                      className={`text-[10px] mt-1.5 flex items-center justify-end gap-1 ${
                        isAssistant ? "text-brand-muted" : "text-white/80"
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      <span>{m.timestamp}</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-start gap-2.5 sm:gap-3">
                <div className="w-8 h-8 rounded-full bg-[#E8EEF5] border border-[#1B365D]/25 flex items-center justify-center text-brand-primary shadow-2xs shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <div className="bg-gray-50 border border-brand-border rounded-2xl p-3.5 text-xs text-brand-muted flex items-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-brand-primary border-t-transparent rounded-full animate-spin shrink-0" />
                  <span>Hakki sedang menelaah pasal hukum dan fakta perkara Anda...</span>
                </div>
              </div>
            )}
          </div>

          {/* Cooldown Alert Banner */}
          {rateLimitCooldown > 0 && (
            <div className="px-4 py-2.5 bg-red-50 border-t border-red-200 text-red-800 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                Batas pengiriman tercapai. Silakan tunggu jeda {rateLimitCooldown} detik demi kestabilan layanan.
              </span>
              <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                {rateLimitCooldown}s
              </span>
            </div>
          )}

          {/* Session Limit Approaching Warning */}
          {userTurns >= TURN_WARNING_THRESHOLD && !isLimitReached && rateLimitCooldown === 0 && (
            <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-amber-900 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Tersisa <strong>{remainingTurns} sesi wawancara</strong>. Rangkum inti permasalahan Anda agar berkas siap disusun.
              </span>
              <span className="text-[11px] font-bold text-amber-700 tabular-nums shrink-0">
                {userTurns}/{MAX_CONSULTATION_TURNS}
              </span>
            </div>
          )}

          {/* Session Conclusion Panel (When 15 turns reached) */}
          {isLimitReached ? (
            <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-50/90 via-indigo-50/80 to-slate-50 border-t-2 border-brand-primary space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#1B365D] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Wawancara Hukum Selesai ({userTurns}/{MAX_CONSULTATION_TURNS} Sesi)
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Poin-poin fakta, undang-undang sah, dan inventarisasi bukti Anda telah lengkap tersusun di panel samping. Silakan simpan berkas perkara atau buat draf dokumen hukum (Somasi / Bipartit) untuk ditindaklanjuti.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveToCase}
                  disabled={isSaved}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#1B365D] text-white hover:bg-[#1B365D] disabled:opacity-50 shadow-xs flex items-center gap-1.5 transition-all min-h-[38px]"
                >
                  <FolderPlus className="w-4 h-4" />
                  {isSaved ? "Berkas Tersimpan" : "Simpan Berkas Kasus"}
                </button>
                <Link
                  href="/dokumen"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-brand-primary text-white hover:bg-brand-primary-hover shadow-xs flex items-center gap-1.5 transition-all min-h-[38px]"
                >
                  <FileText className="w-4 h-4" />
                  Buat Draf Surat Hukum
                </Link>
                <button
                  type="button"
                  onClick={() => setShowResetConfirmModal(true)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-white border border-brand-border text-slate-700 hover:bg-slate-50 shadow-2xs flex items-center gap-1.5 transition-all min-h-[38px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Mulai Kasus Baru
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tactical Quick Action Chips */}
              {!isLoading && rateLimitCooldown === 0 && (
                <div className="px-4 py-2.5 border-t border-brand-border bg-gray-50/80 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-muted shrink-0 flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 text-[#1B365D]" />
                    Tanya Taktis:
                  </span>
                  {(assessment?.quickPrompts && assessment.quickPrompts.length > 0
                    ? assessment.quickPrompts
                    : DEFAULT_TACTICAL_CHIPS
                  ).map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSendMessage(prompt)}
                      className="px-3 py-1.5 rounded-full text-[11px] font-medium bg-white hover:bg-[#E8EEF5] border border-brand-border hover:border-brand-primary text-brand-text hover:text-brand-primary transition-all whitespace-nowrap shrink-0 shadow-2xs min-h-[32px]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {/* Chat Input Bar */}
              <div className="p-3 sm:p-4 border-t border-brand-border bg-white">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-end gap-2"
                >
                  <div className="flex-1 relative">
                    <textarea
                      rows={2}
                      value={inputText}
                      onChange={handleInputChange}
                      onKeyDown={handleKeyDown}
                      maxLength={MAX_USER_MESSAGE_LENGTH}
                      disabled={isLoading || rateLimitCooldown > 0}
                      placeholder={
                        rateLimitCooldown > 0
                          ? `Mohon tunggu ${rateLimitCooldown}s sebelum pesan berikutnya...`
                          : mode === "interview"
                          ? "Jawab pertanyaan Hakki atau jelaskan kronologi lanjutan..."
                          : "Tanyakan apa saja seputar hak hukum dan strategi Anda..."
                      }
                      /* text-base on mobile prevents iOS Safari from automatically zooming into the input */
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm text-brand-text bg-gray-50 border border-brand-border rounded-xl focus:bg-white focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors resize-none placeholder:text-gray-400 disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!inputText.trim() || isLoading || rateLimitCooldown > 0}
                    className="inline-flex items-center justify-center p-3 rounded-xl text-white bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-40 transition-colors shadow-xs shrink-0 min-w-[44px] min-h-[44px]"
                    aria-label="Kirim Pesan"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
                <div className="flex items-center justify-between mt-2 text-[10px] text-brand-muted">
                  <span>Tekan Enter untuk kirim, Shift + Enter baris baru</span>
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        inputText.length >= MAX_USER_MESSAGE_LENGTH
                          ? "text-red-600 font-bold"
                          : inputText.length >= MAX_USER_MESSAGE_LENGTH - 100
                          ? "text-amber-600 font-semibold"
                          : "text-brand-muted"
                      }
                    >
                      {inputText.length}/{MAX_USER_MESSAGE_LENGTH}
                    </span>
                    <span className="hidden sm:inline">Kerahasiaan dilindungi UU PDP</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Column: Live Legal Assessment Dossier (5 Cols on desktop, tab-controlled on mobile) */}
        <div
          className={`lg:col-span-5 space-y-4 ${
            mobileTab === "dossier" ? "block" : "hidden lg:block"
          }`}
        >
          {/* Mascot Status Card */}
          <div className="bg-white border border-brand-border rounded-2xl p-4 sm:p-5 shadow-xs flex items-center gap-4">
            <HakkiDuoInteractive
              mood={
                isLoading
                  ? "analyzing"
                  : isTyping
                  ? "listening"
                  : assessment?.urgencyLevel === "urgent_safety"
                  ? "empathetic"
                  : (assessment?.strengthScore || 0) >= 75
                  ? "encouraging"
                  : "welcoming"
              }
              size="sm"
              showSpeechBubble={false}
            />
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">
                Hakki si Kancil • Asisten Paralegal
              </span>
              <h3 className="text-sm font-bold text-brand-text leading-tight">
                {isLoading
                  ? "Sedang Menelaah Regulasi Sah..."
                  : isTyping
                  ? "Menyimak Penjelasan Anda..."
                  : assessment?.urgencyLevel === "urgent_safety"
                  ? "Mendampingi Kondisi Mendesak"
                  : "Mendampingi Wawancara Hukum"}
              </h3>
              <p className="text-[11px] text-brand-muted leading-relaxed">
                Setiap detail fakta yang Anda ceritakan otomatis dipetakan ke korpus hukum sah Republik Indonesia.
              </p>
            </div>
          </div>

          {/* Dossier Card */}
          <div className="bg-white border border-brand-border rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-primary" />
                <h3 className="text-xs font-bold text-brand-text uppercase tracking-wider">
                  Berkas Analisis Wawancara
                </h3>
              </div>
              {assessment && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8EEF5] text-brand-primary border border-[#1B365D]/25">
                  {assessment.categoryLabel}
                </span>
              )}
            </div>

            {/* Real-time Bargaining Power & Legal Position Score */}
            <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-brand-text flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-brand-primary" />
                  <span>Bargaining Power (Kekuatan Posisi):</span>
                </span>
                <span
                  className={`font-mono text-sm font-black ${
                    (assessment?.strengthScore || 50) >= 75
                      ? "text-[#1B365D]"
                      : (assessment?.strengthScore || 50) >= 50
                      ? "text-[#1B365D]"
                      : "text-amber-600"
                  }`}
                >
                  {assessment ? `${assessment.strengthScore}%` : "50% (Awal)"}
                </span>
              </div>

              {/* Multi-tier colored progress bar */}
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    (assessment?.strengthScore || 50) >= 75
                      ? "bg-[#1B365D]"
                      : (assessment?.strengthScore || 50) >= 50
                      ? "bg-brand-primary"
                      : "bg-amber-500"
                  }`}
                  style={{ width: `${assessment ? assessment.strengthScore : 50}%` }}
                />
              </div>

              {/* Sub-breakdown indicators */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
                <div className="bg-white p-1.5 rounded border border-slate-200 text-center">
                  <span className="text-slate-500 block">Alat Bukti</span>
                  <strong className="text-slate-800">
                    {assessment && assessment.confirmedFacts.length > 1 ? "Tercatat" : "Diperlukan"}
                  </strong>
                </div>
                <div className="bg-white p-1.5 rounded border border-slate-200 text-center">
                  <span className="text-slate-500 block">Kesesuaian UU</span>
                  <strong className="text-slate-800">
                    {assessment && assessment.articlesCited.length > 0 ? "Valid" : "Proses"}
                  </strong>
                </div>
                <div className="bg-white p-1.5 rounded border border-slate-200 text-center">
                  <span className="text-slate-500 block">Status Daluwarsa</span>
                  <strong className="text-[#1B365D]">Aman</strong>
                </div>
              </div>

              <p className="text-[10px] text-slate-600 leading-tight">
                {assessment && assessment.strengthScore >= 75
                  ? "Posisi hukum Anda sangat kuat untuk mengajukan somasi tertulis atau permohonan bipartit."
                  : assessment && assessment.strengthScore >= 50
                  ? "Fakta dasar telah terpenuhi. Tambahkan bukti percakapan atau tanda terima agar posisi semakin kokoh."
                  : "Ceritakan kronologi, nominal kerugian, dan bukti yang Anda miliki untuk menaikkan skor posisi tawar."}
              </p>
            </div>

            {/* Confirmed Facts Checklist */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-text block">
                Fakta Hukum Terkonfirmasi:
              </span>
              <div className="space-y-1.5">
                {(assessment?.confirmedFacts || ["Uraian kronologi awal disampaikan"]).map((fact, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-brand-text">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-success shrink-0 mt-0.5" />
                    <span>{fact}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Missing Evidence Warning */}
            {assessment?.missingEvidence && assessment.missingEvidence.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-amber-900 text-[11px]">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Bukti yang Dianjurkan Dilengkapi:</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-amber-950 text-[11px]">
                  {assessment.missingEvidence.map((ev, idx) => (
                    <li key={idx}>{ev}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Articles Cited Box */}
            {assessment?.articlesCited && assessment.articlesCited.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-brand-border">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-text block">
                  Dasar Hukum Sah yang Relevan:
                </span>
                <div className="space-y-2">
                  {assessment.articlesCited.slice(0, 2).map((art, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-[#E8EEF5]/40 border border-[#1B365D]/25/60 text-xs space-y-1">
                      <div className="font-bold text-brand-primary text-[11px] flex items-center gap-1.5">
                        <Scale className="w-3 h-3 shrink-0" />
                        <span>{art.articleLabel}</span>
                      </div>
                      <p className="text-[11px] text-brand-muted line-clamp-2">
                        {art.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons to Integrated Modules */}
            <div className="space-y-2 pt-2 border-t border-brand-border">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-muted block">
                Tindakan Konkret Pemecahan Masalah:
              </span>

              <div className="grid grid-cols-1 gap-2">
                <Link
                  href="/dokumen"
                  className="p-3 rounded-xl border border-brand-border hover:border-brand-primary bg-white hover:bg-[#E8EEF5]/30 transition-all text-xs flex items-center justify-between group min-h-[44px]"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E8EEF5] flex items-center justify-center text-brand-primary shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-brand-text group-hover:text-brand-primary block">
                        Cetak Draf Surat Somasi / Bipartit
                      </span>
                      <span className="text-[10px] text-brand-muted">
                        Format resmi berlandaskan pasal sah
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-brand-muted group-hover:text-brand-primary shrink-0" />
                </Link>

                <Link
                  href="/kalkulator"
                  className="p-3 rounded-xl border border-brand-border hover:border-brand-primary bg-white hover:bg-[#E8EEF5]/30 transition-all text-xs flex items-center justify-between group min-h-[44px]"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#E8EEF5] flex items-center justify-center text-[#1B365D] shrink-0">
                      <Calculator className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-brand-text group-hover:text-brand-primary block">
                        Hitung Hak Pesangon (PP 35/2021)
                      </span>
                      <span className="text-[10px] text-brand-muted">
                        Simulasi nominal kompensasi & pesangon
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-brand-muted group-hover:text-brand-primary shrink-0" />
                </Link>

                <button
                  type="button"
                  onClick={handleSaveToCase}
                  disabled={!assessment || isSaved}
                  className="w-full inline-flex items-center justify-center gap-2 p-3 rounded-xl border border-[#1B365D]/25 bg-[#E8EEF5] hover:bg-[#E8EEF5] text-[#1B365D] transition-colors text-xs font-bold disabled:opacity-60 min-h-[44px]"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>
                    {isSaved ? `Tersimpan! (Kode: ${savedCaseCode})` : "Simpan Berkas Wawancara ke Akun"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Modal Konfirmasi Reset Wawancara */}
      <ConfirmDialog
        open={showResetConfirmModal}
        title="Mulai Sesi Wawancara Baru?"
        description="Seluruh riwayat dialog percakapan dan telaah berkas sementara saat ini akan direset. Tindakan ini tidak dapat dibatalkan jika berkas belum disimpan ke Ruang Kerja."
        confirmLabel="Ya, Reset Sesi"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={() => {
          handleResetChat();
          setSessionId(`sess_${Date.now()}`);
          setShowResetConfirmModal(false);
        }}
        onCancel={() => setShowResetConfirmModal(false)}
      />

      {/* Modal Riwayat Sesi Wawancara Tersimpan */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat Sesi Wawancara"
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#1B365D]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Riwayat Wawancara Tersimpan
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartFreshSession}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1B365D] text-white text-xs font-bold hover:bg-[#13294B]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Sesi Baru</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(false)}
                  aria-label="Tutup riwayat"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {savedSessions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Belum ada sesi wawancara yang disimpan. Klik <strong>Simpan Sesi</strong> untuk menyimpan obrolan saat ini.
                </p>
              ) : (
                savedSessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSession(s)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {s.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {s.savedAt} · {s.messages.length} pesan
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadSession(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#E8EEF5] text-[#1B365D] text-xs font-bold hover:bg-[#dce6f2]"
                      >
                        Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        aria-label="Hapus sesi"
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast 3 Detik */}
      {sessionToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 bg-[#1B365D] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 animate-slide-up-fade"
        >
          <span>{sessionToast}</span>
          <button
            type="button"
            onClick={() => setSessionToast(null)}
            aria-label="Tutup notifikasi"
            className="text-white/75 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
