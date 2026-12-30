import type { AgentApprovalGate } from "./agent-orchestrator";

export function matchesReceipt(
  gate: Pick<AgentApprovalGate, "id" | "toolName">,
  decision: "approve" | "reject",
  data: unknown
): boolean {
  if (!data || typeof data !== "object") return false;
  const result = data as Record<string, unknown>;
  if (result.gateId !== gate.id || result.toolName !== gate.toolName) return false;
  if (decision === "reject") return result.status === "rejected" && result.result == null;
  if (decision !== "approve" || result.status !== "approved") return false;
  const action = result.result as Record<string, unknown>;
  if (!action || typeof action !== "object") return false;
  switch (gate.toolName) {
    case "create_case_record":
    case "update_case_status":
      if (typeof action.caseCode !== "string" || !/^HK-\d{4}-[A-Z0-9]{3,20}$/.test(action.caseCode)) return false;
      return gate.toolName === "create_case_record"
        ? Array.isArray(action.knownFacts) && Array.isArray(action.checklist)
        : ["active", "awaiting_help", "resolved", "closed"].includes(String(action.newStatus)) && typeof action.newStatus === "string";
    case "prepare_legal_document":
      return action.webHref === "/dokumen" && action.mobileRoute === "/perangkat/dokumen" &&
        typeof (action.prefill as Record<string, unknown>)?.docType === "string";
    case "schedule_legal_reminder":
      return typeof action.targetDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(action.targetDate) &&
        typeof action.icsContent === "string" && action.icsContent.startsWith("BEGIN:VCALENDAR");
    case "trigger_emergency_protocol":
      return action.webHref === "/darurat" && action.mobileRoute === "/darurat";
    default:
      return false;
  }
}
