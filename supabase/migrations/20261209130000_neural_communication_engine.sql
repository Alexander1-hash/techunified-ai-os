-- Neural Communication Protocol (NCP/1): governed, inspectable agent-to-agent messaging.
-- This is a structured communication transport, not a trained latent/Neuralese codec.
CREATE TABLE IF NOT EXISTS public.agent_communication_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  sender_agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  recipient_agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  agent_run_id uuid REFERENCES public.agent_runs(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  protocol_version text NOT NULL DEFAULT 'ncp/1',
  message_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  human_summary text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  delivered_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agent_communication_protocol_check CHECK (protocol_version = 'ncp/1'),
  CONSTRAINT agent_communication_type_check CHECK (
    message_type IN ('context','question','task','result','status','handoff','acknowledgement')
  ),
  CONSTRAINT agent_communication_distinct_agents_check CHECK (sender_agent_id <> recipient_agent_id),
  CONSTRAINT agent_communication_summary_check CHECK (char_length(human_summary) BETWEEN 1 AND 1200),
  CONSTRAINT agent_communication_payload_object_check CHECK (jsonb_typeof(payload) = 'object'),
  CONSTRAINT agent_communication_status_check CHECK (
    status IN ('queued','delivered','acknowledged','failed','cancelled')
  )
);

CREATE INDEX IF NOT EXISTS agent_communication_inbox_idx
  ON public.agent_communication_messages (organization_id, recipient_agent_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_communication_sender_idx
  ON public.agent_communication_messages (organization_id, sender_agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_communication_run_idx
  ON public.agent_communication_messages (organization_id, agent_run_id)
  WHERE agent_run_id IS NOT NULL;

ALTER TABLE public.agent_communication_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agent_communication_org_select ON public.agent_communication_messages;
CREATE POLICY agent_communication_org_select
  ON public.agent_communication_messages FOR SELECT TO authenticated
  USING (organization_id = (SELECT p.organization_id FROM public.profiles p WHERE p.id = auth.uid()));

DROP POLICY IF EXISTS agent_communication_org_insert ON public.agent_communication_messages;
CREATE POLICY agent_communication_org_insert
  ON public.agent_communication_messages FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = (SELECT p.organization_id FROM public.profiles p WHERE p.id = auth.uid())
    AND created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.id = agent_communication_messages.sender_agent_id
        AND a.organization_id = agent_communication_messages.organization_id
        AND a.status IN ('active','running')
    )
    AND EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.id = agent_communication_messages.recipient_agent_id
        AND a.organization_id = agent_communication_messages.organization_id
        AND a.status IN ('active','running')
    )
    AND (
      agent_communication_messages.agent_run_id IS NULL OR EXISTS (
        SELECT 1 FROM public.agent_runs r
        WHERE r.id = agent_communication_messages.agent_run_id
          AND r.agent_id = agent_communication_messages.sender_agent_id
          AND r.organization_id = agent_communication_messages.organization_id
      )
    )
  );

-- No UPDATE or DELETE policy is intentionally provided: messages are append-only audit records.
