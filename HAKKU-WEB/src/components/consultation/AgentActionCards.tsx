"use client";

import React from "react";
import Link from "next/link";
import {
  Calculator,
  FileText,
  FileSearch,
  Clock,
  ClipboardCheck,
  Building2,
  FolderOpen,
  FolderPlus,
  AlertTriangle,
  ArrowRight,
  Phone,
} from "lucide-react";
import type { AgentActionCard } from "@/modules/ai/actions";

interface AgentActionCardsProps {
  actions: AgentActionCard[];
  onSaveCaseProposal?: (card: AgentActionCard) => void;
  isCaseSaved?: boolean;
}

function getActionIcon(type: AgentActionCard["type"]) {
  switch (type) {
    case "calculate_severance":
      return Calculator;
    case "prepare_document":
      return FileText;
    case "analyze_contract":
      return FileSearch;
    case "check_deadline":
      return Clock;
    case "open_evidence":
      return ClipboardCheck;
    case "find_legal_aid":
      return Building2;
    case "open_case":
      return FolderOpen;
    case "save_case_proposal":
      return FolderPlus;
    case "emergency_alert":
      return AlertTriangle;
  }
}

export function AgentActionCards({
  actions,
  onSaveCaseProposal,
  isCaseSaved,
}: AgentActionCardsProps) {
  if (!actions || actions.length === 0) return null;

  const handleBeforeNavigate = (card: AgentActionCard) => {
    if (!card.prefill || typeof window === "undefined") return;
    try {
      sessionStorage.setItem(
        `hakku_prefill_${card.type}`,
        JSON.stringify({
          ...card.prefill,
          savedAt: Date.now(),
        })
      );
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <div className="mt-3 space-y-2.5 w-full">
      {actions.map((card) => {
        const Icon = getActionIcon(card.type);
        const isUrgent = Boolean(card.isUrgent || card.type === "emergency_alert");

        return (
          <div
            key={card.id}
            className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
              isUrgent
                ? "bg-red-50/90 border-red-200"
                : "bg-slate-50/90 border-slate-200"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isUrgent
                    ? "bg-red-600 text-white"
                    : "bg-[#1B365D] text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md ${
                      isUrgent
                        ? "bg-red-100 text-red-800"
                        : "bg-[#E8EEF5] text-[#1B365D]"
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                  {card.title}
                </h4>

                <p className="text-xs text-slate-600 leading-relaxed break-words">
                  {card.summary}
                </p>

                {card.metrics && card.metrics.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {card.metrics.map((m, idx) => (
                      <div
                        key={`${card.id}-m-${idx}`}
                        className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-2 min-w-0"
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {m.label}
                        </div>
                        <div className="text-xs font-bold text-slate-900 break-words mt-0.5">
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {card.type === "save_case_proposal" && onSaveCaseProposal ? (
                    <button
                      type="button"
                      disabled={isCaseSaved}
                      onClick={() => onSaveCaseProposal(card)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1B365D] text-white hover:bg-[#13294B] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <span>{isCaseSaved ? "Tersimpan di Kasus Saya" : card.primaryLabel}</span>
                      {!isCaseSaved && <ArrowRight className="w-3.5 h-3.5" />}
                    </button>
                  ) : (
                    <Link
                      href={card.webHref}
                      onClick={() => handleBeforeNavigate(card)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        isUrgent
                          ? "bg-red-600 text-white hover:bg-red-700"
                          : "bg-[#1B365D] text-white hover:bg-[#13294B]"
                      }`}
                    >
                      <span>{card.primaryLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {card.phone && (
                    <a
                      href={`tel:${card.phone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Hubungi {card.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
