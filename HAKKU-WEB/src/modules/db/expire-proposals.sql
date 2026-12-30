-- Schedule every five minutes with the application database role.
UPDATE public.agent_approvals SET status='expired', payload=NULL, decided_at=now()
    WHERE status='pending' AND expires_at <= now();
