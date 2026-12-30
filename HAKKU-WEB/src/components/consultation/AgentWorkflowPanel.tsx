"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
  XCircle,
  ArrowRight,
  Loader2,
  Cpu,
  AlertTriangle,
  CalendarPlus,
} from "lucide-react";
import type {
  AgentApprovalGate,
  AgentPlan,
} from "@/modules/ai/agent-orchestrator";

import { matchesReceipt } from "@/modules/ai/receipt";

interface AgentWorkflowPanelProps {
  plan?: AgentPlan;
  approvalGates?: AgentApprovalGate[];
  onGateResolved?: (
    gateId: string,
    decision: "approved" | "rejected",
    result?: Record<string, unknown>
  ) => void;
}

interface GateRuntimeState {
  status: "pending" | "executing" | "approved" | "rejected" | "error";
  message?: string;
  webHref?: string;
  caseCode?: string;
}

function downloadIcsFile(content: string, filename: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AgentWorkflowPanel({
  plan,
  approvalGates,
  onGateResolved,
}: AgentWorkflowPanelProps) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [gateStates, setGateStates] = useState<Record<string, GateRuntimeState>>(
    () => {
      const init: Record<string, GateRuntimeState> = {};
      for (const g of approvalGates || []) {
        init[g.id] = { status: g.status, webHref: g.webHref };
      }
      return init;
    }
  );

  const remaining = (approvalGates ?? []).filter(gate =>
    !["approved", "rejected"].includes(gateStates[gate.id]?.status ?? gate.status)
  ).length;
  const approved = (approvalGates ?? []).filter(gate => gateStates[gate.id]?.status === "approved").length;
  const hasRealToolSteps = Boolean(
    plan &&
      plan.steps.some((step) => step.toolName !== "legal_intake_analyzer")
  );
  const hasGates = Boolean(approvalGates && approvalGates.length > 0);
  const hasPlan = Boolean(plan && (hasRealToolSteps || hasGates) && plan.steps.length > 0);
  if (!hasPlan && !hasGates) return null;

  const handleDecision = async (
    gate: AgentApprovalGate,
    decision: "approve" | "reject"
  ) => {
    setGateStates((prev) => ({
      ...prev,
      [gate.id]: { ...prev[gate.id], status: "executing" },
    }));

    let confirmed = false;
    try {
      const res = await fetch("/api/agent/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateId: gate.id,
          decision,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !matchesReceipt(gate, decision, json.data)) {
        setGateStates((prev) => ({
          ...prev,
          [gate.id]: {
            status: "error",
            message: json?.error || "Gagal mengeksekusi aksi.",
          },
        }));
        return;
      }

      confirmed = true;
      const data = json.data as {
        status: "approved" | "rejected";
        message: string;
        result?: Record<string, unknown>;
      };

      const resultWebHref =
        typeof data.result?.webHref === "string"
          ? data.result.webHref
          : undefined;
      const caseCode =
        typeof data.result?.caseCode === "string"
          ? data.result.caseCode
          : undefined;

      setGateStates((prev) => ({
        ...prev,
        [gate.id]: {
          status: data.status,
          message: data.message,
          webHref: resultWebHref,
          caseCode,
        },
      }));

      onGateResolved?.(gate.id, data.status, data.result);

      if (data.status === "approved") {
        if (
          gate.toolName === "schedule_legal_reminder" &&
          typeof data.result?.icsContent === "string"
        ) {
          downloadIcsFile(
            data.result.icsContent,
            String(data.result.icsFilename || "hakku-pengingat.ics")
          );
        } else if (
          gate.toolName === "prepare_legal_document" &&
          resultWebHref
        ) {
          if (typeof window !== "undefined" && data.result?.prefill) {
            try {
              sessionStorage.setItem(
                "hakku_prefill_prepare_document",
                JSON.stringify({
                  ...(data.result.prefill as Record<string, unknown>),
                  savedAt: Date.now(),
                })
              );
            } catch {
              // ignore storage errors
            }
          }
          router.push(resultWebHref);
        } else if (
          gate.toolName === "trigger_emergency_protocol" &&
          resultWebHref
        ) {
          router.push(resultWebHref);
        }
      }
    } catch {
      setGateStates((prev) => ({
        ...prev,
        [gate.id]: {
          ...prev[gate.id],
          status: confirmed ? (decision === "approve" ? "approved" : "rejected") : "error",
          message: confirmed
            ? "Keputusan tercatat. Langkah di perangkat gagal. Periksa hasil di akun Anda."
            : "Koneksi terputus saat memproses persetujuan.",
        },
      }));
    }
  };

  return (
    <div className="mt-3 space-y-2.5 w-full min-w-0" aria-live="polite">
      {/* 1. Ringkasan Rencana Kerja Agen (Collapsible agar layar tetap bersih) */}
      {hasPlan && plan && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="w-4 h-4 text-[#1B365D] shrink-0" />
              <span className="text-xs font-bold text-slate-800 truncate">
                Alur Agen: {plan.completedSteps} selesai{approved > 0 ? ` · ${approved} disetujui` : ""}
                {remaining > 0
                  ? ` · ${remaining} butuh persetujuan`
                  : ""}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-semibold text-[#1B365D]">
              <span>{expanded ? "Tutup" : "Lihat"}</span>
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </div>
          </button>

          {expanded && (
            <div className="border-t border-slate-200/80 px-3.5 py-2.5 space-y-2 bg-white">
              {plan.steps.map((step, idx) => {
                const matchingGate = approvalGates?.find(
                  (g) => g.stepId === step.id
                );
                const runtimeStatus = matchingGate
                  ? gateStates[matchingGate.id]?.status
                  : undefined;

                const isApproved =
                  step.status === "completed" ||
                  step.status === "executed" ||
                  runtimeStatus === "approved";
                const isRejected =
                  step.status === "rejected" || step.status === "failed" || runtimeStatus === "rejected";

                return (
                  <div
                    key={step.id}
                    className="flex items-start gap-2.5 text-xs min-w-0"
                  >
                    <div className="mt-0.5 shrink-0">
                      {isApproved ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : isRejected ? (
                        <XCircle className="w-4 h-4 text-slate-400" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-800 break-words">
                          {idx + 1}. {step.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            step.category === "approval_gated"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {step.category === "approval_gated"
                            ? "Persetujuan"
                            : "Otomatis"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                        {step.status === "failed" ? "Gagal. " + step.outputSummary :
                          matchingGate && runtimeStatus !== "pending" && runtimeStatus
                          ? gateStates[matchingGate.id].message || "Keputusan sedang dikirim."
                          : step.outputSummary}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. Gerbang Persetujuan (Human-in-the-Loop Checkpoints) */}
      {hasGates &&
        approvalGates?.map((gate) => {
          const st = gateStates[gate.id] || {
            status: gate.status,
            webHref: gate.webHref,
          };
          const isHighRisk = gate.riskLevel === "high";

          return (
            <div
              key={gate.id}
              className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                isHighRisk
                  ? "bg-red-50/90 border-red-200"
                  : "bg-white border-[#1B365D]/25 shadow-xs"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isHighRisk
                      ? "bg-red-600 text-white"
                      : "bg-[#1B365D] text-white"
                  }`}
                >
                  {isHighRisk ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : gate.toolName === "schedule_legal_reminder" ? (
                    <CalendarPlus className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <span
                    className={`inline-block text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md ${
                      isHighRisk
                        ? "bg-red-100 text-red-800"
                        : "bg-[#E8EEF5] text-[#1B365D]"
                    }`}
                  >
                    {gate.badge}
                  </span>

                  <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                    {gate.title}
                  </h4>

                  <p className="text-xs text-slate-600 leading-relaxed break-words">
                    {gate.impactDescription}
                  </p>

                  {gate.parameters.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {gate.parameters.map((p, i) => (
                        <div
                          key={`${gate.id}-p-${i}`}
                          className="bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 min-w-0"
                        >
                          <div className="text-[10px] font-semibold uppercase text-slate-500">
                            {p.label}
                          </div>
                          <div className="text-xs font-bold text-slate-900 break-words">
                            {p.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Status / Action Buttons */}
                  <div className="pt-2">
                    {st.status === "pending" || st.status === "error" ? (
                      <div className="space-y-1.5">
                        {st.status === "error" && st.message && (
                          <p className="text-xs font-medium text-red-700">
                            {st.message}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDecision(gate, "approve")}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer ${
                              isHighRisk
                                ? "bg-red-600 hover:bg-red-700"
                                : "bg-[#1B365D] hover:bg-[#13294B]"
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{gate.approveLabel}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDecision(gate, "reject")}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{gate.rejectLabel}</span>
                          </button>
                        </div>
                      </div>
                    ) : st.status === "executing" ? (
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Menjalankan aksi yang disetujui...</span>
                      </div>
                    ) : st.status === "approved" ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{st.message || "Disetujui & dijalankan"}</span>
                        </span>
                        {st.webHref && (
                          <Link
                            href={st.webHref}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1B365D] hover:underline"
                          >
                            <span>
                              {st.caseCode
                                ? `Buka Berkas ${st.caseCode}`
                                : "Buka Hasil"}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Dibatalkan oleh pengguna</span>
                      </span>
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
