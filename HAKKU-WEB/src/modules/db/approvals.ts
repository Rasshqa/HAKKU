import type { AgentApprovalGate } from "../ai/agent-orchestrator";
import { getCaseSchema, getDatabasePool } from "./client";
import { PostgresCaseRepository } from "./repository";

type Proposal = Pick<AgentApprovalGate, "toolName" | "payload">;

function requirePool() {
  const pool = getDatabasePool();
  if (!pool) throw new Error("Approval storage unavailable");
  return pool;
}

export async function stageProposals(owner: string, gates: Pick<AgentApprovalGate, "id" | "toolName" | "payload">[]) {
  if (!gates.length) return;
  const pool = requirePool();
  await expireProposals();
  const proposals = gates.map(gate => ({
    id: gate.id, tool: gate.toolName, payload: gate.payload,
  }));
  await pool.query(`INSERT INTO public.agent_approvals(id,user_id,tool_name,payload)
    SELECT id,$1,tool,payload FROM jsonb_to_recordset($2::jsonb)
    AS p(id uuid, tool text, payload jsonb)`, [owner, JSON.stringify(proposals)]);
}

export async function decideProposal(
  owner: string, id: string, decision: "approve" | "reject",
  execute: (proposal: Proposal, repo: PostgresCaseRepository) => Promise<Response>
): Promise<Response | null> {
  const pool = requirePool();
  await getCaseSchema(pool);
  const client = await pool.connect();
  let claimed = false;
  async function rollbackDecision() {
    await client.query("ROLLBACK");
    if (!claimed) return;
    await client.query(`INSERT INTO public.agent_approval_events(approval_id,owner_id,tool_name,event_type)
      SELECT id,user_id,tool_name,'failed' FROM public.agent_approvals
      WHERE id=$1 AND user_id=$2`, [id, owner]);
  }
  try {
    await client.query("BEGIN");
    // The conditional write serializes competing decisions. A failed tool rolls back the claim.
    const claim = await client.query<Proposal & {status: string}>(`
      UPDATE public.agent_approvals SET
        status=CASE WHEN expires_at <= clock_timestamp() THEN 'expired'
                    WHEN $3='reject' THEN 'rejected' ELSE 'approved' END,
        decided_at=clock_timestamp()
      WHERE id=$1 AND user_id=$2 AND status='pending'
      RETURNING tool_name AS "toolName",payload,status`, [id, owner, decision]);
    const proposal = claim.rows[0];
    if (!proposal) {
      await client.query("ROLLBACK");
      return null;
    }
    claimed = true;
    const expired = proposal.status === "expired";
    const response = expired ? null : await execute(proposal, new PostgresCaseRepository(owner, client));
    if (response && !response.ok) {
      await rollbackDecision();
      return response;
    }
    await client.query(`UPDATE public.agent_approvals SET payload=NULL,
      status=CASE WHEN status='approved' THEN 'executed' ELSE status END,
      executed_at=CASE WHEN status='approved' THEN clock_timestamp() END
      WHERE id=$1 AND user_id=$2`, [id, owner]);
    claimed = false;
    await client.query("COMMIT");
    return response;
  } catch (error) {
    await rollbackDecision();
    throw error;
  } finally {
    client.release();
  }
}


// Run on a schedule even during idle periods. Keep only the minimal decision trail.
export async function expireProposals() {
  const pool = requirePool();
  await pool.query(`UPDATE public.agent_approvals SET status='expired', payload=NULL, decided_at=now()
    WHERE status='pending' AND expires_at <= now()`);
}
