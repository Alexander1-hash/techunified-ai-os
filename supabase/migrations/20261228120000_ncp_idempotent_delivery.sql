-- NCP/1 delivery idempotency.
-- Repeated client submissions with the same key must not create duplicate messages.
-- Nullable keys preserve compatibility with existing clients and historical rows.
ALTER TABLE public.agent_communication_messages
  ADD COLUMN IF NOT EXISTS idempotency_key text;

ALTER TABLE public.agent_communication_messages
  DROP CONSTRAINT IF EXISTS agent_communication_idempotency_key_check;

ALTER TABLE public.agent_communication_messages
  ADD CONSTRAINT agent_communication_idempotency_key_check
  CHECK (idempotency_key IS NULL OR char_length(idempotency_key) BETWEEN 8 AND 128);

CREATE UNIQUE INDEX IF NOT EXISTS agent_communication_idempotency_idx
  ON public.agent_communication_messages (organization_id, created_by, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMENT ON COLUMN public.agent_communication_messages.idempotency_key IS
  'Optional client-generated retry key, unique per organization and creating user.';
