-- Tables used only by the application role. Avoid exposing proposals through PostgREST.
CREATE TABLE IF NOT EXISTS public.agent_approvals (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  tool_name text NOT NULL,
  payload jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','executed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  decided_at timestamptz,
  executed_at timestamptz
);
CREATE INDEX IF NOT EXISTS agent_pending_expiry ON public.agent_approvals(expires_at) WHERE status='pending';

-- Record lifecycle events in the same transaction as the state change.
-- No case text, tool arguments, tokens or contact details belong in this table.
CREATE TABLE IF NOT EXISTS public.agent_approval_events (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  approval_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  tool_name text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('pending','approved','executed','rejected','expired','failed')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS agent_events_owner ON public.agent_approval_events(owner_id, recorded_at);
CREATE OR REPLACE FUNCTION public.record_approval_event() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.agent_approval_events(approval_id,owner_id,tool_name,event_type)
    VALUES (NEW.id,NEW.user_id,NEW.tool_name,NEW.status);
  END IF;
  RETURN NEW;
END
$$;
CREATE OR REPLACE TRIGGER record_approval_event
AFTER INSERT OR UPDATE OF status ON public.agent_approvals
FOR EACH ROW EXECUTE FUNCTION public.record_approval_event();

CREATE TABLE IF NOT EXISTS public.ai_usage_windows (
  owner_id uuid NOT NULL,
  period_seconds integer NOT NULL CHECK (period_seconds IN (60,3600,86400)),
  started_at timestamptz NOT NULL DEFAULT now(),
  requests integer NOT NULL DEFAULT 1,
  PRIMARY KEY (owner_id, period_seconds)
);

CREATE TABLE IF NOT EXISTS public.consultation_turns (
  owner_id uuid NOT NULL,
  session_hash text NOT NULL,
  turns integer NOT NULL CHECK (turns > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, session_hash)
);

CREATE INDEX IF NOT EXISTS consultation_last_turn ON public.consultation_turns(updated_at);
REVOKE ALL ON public.agent_approvals, public.agent_approval_events, public.ai_usage_windows, public.consultation_turns FROM PUBLIC;
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.agent_approvals, public.agent_approval_events, public.ai_usage_windows, public.consultation_turns FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
