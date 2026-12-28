import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentProfile } from '@/lib/repositories/profile'
import { normalizeAgentMessage, isAgentMessageType } from '@/lib/agents/neural-communication'

const MAX_REQUEST_BYTES = 32 * 1024
const MAX_SUMMARY_LENGTH = 1200
const MAX_ID_LENGTH = 200

export async function GET(request: Request) {
  const supabase = await createClient()
  const { profile, user, error: profileError } = await getCurrentProfile(supabase)
  if (profileError && user) return NextResponse.json({ error: 'Unable to verify organization membership.' }, { status: 500 })
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const organizationId = profile?.organization_id
  if (!organizationId) return NextResponse.json({ error: 'Organization membership required.' }, { status: 403 })

  const url = new URL(request.url)
  const agentId = url.searchParams.get('agentId')?.trim() ?? ''
  if (!agentId || agentId.length > MAX_ID_LENGTH) return NextResponse.json({ error: 'A valid agentId is required.' }, { status: 400 })

  const { data: agent, error: agentError } = await supabase
    .from('agents')
    .select('id')
    .eq('id', agentId)
    .eq('organization_id', organizationId)
    .maybeSingle()
  if (agentError) return NextResponse.json({ error: 'Unable to verify the receiving agent.' }, { status: 500 })
  if (!agent) return NextResponse.json({ error: 'Agent not found in this organization.' }, { status: 404 })

  const { data, error } = await supabase
    .from('agent_communication_messages')
    .select('id,protocol_version,message_type,payload,human_summary,sender_agent_id,recipient_agent_id,agent_run_id,status,created_at,delivered_at,acknowledged_at')
    .eq('organization_id', organizationId)
    .eq('recipient_agent_id', agentId)
    .in('status', ['queued', 'delivered', 'acknowledged'])
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) return NextResponse.json({ error: 'Unable to load agent messages.' }, { status: 500 })
  return NextResponse.json({ protocol: 'ncp/1', messages: data ?? [] })
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: 'Communication request is too large.' }, { status: 413 })
  }

  const supabase = await createClient()
  const { profile, user, error: profileError } = await getCurrentProfile(supabase)
  if (profileError && user) return NextResponse.json({ error: 'Unable to verify organization membership.' }, { status: 500 })
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const organizationId = profile?.organization_id
  if (!organizationId) return NextResponse.json({ error: 'Organization membership required.' }, { status: 403 })

  const rawBody = await request.text()
  if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: 'Communication request is too large.' }, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 })
  }

  const payload = body as Record<string, unknown>
  const senderAgentId = typeof payload.senderAgentId === 'string' ? payload.senderAgentId.trim() : ''
  const recipientAgentId = typeof payload.recipientAgentId === 'string' ? payload.recipientAgentId.trim() : ''
  const agentRunId = typeof payload.agentRunId === 'string' ? payload.agentRunId.trim() : null
  const humanSummary = typeof payload.humanSummary === 'string' ? payload.humanSummary.trim() : ''
  const idempotencyKey = typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey.trim() : null

  if (!senderAgentId || !recipientAgentId || senderAgentId === recipientAgentId ||
      senderAgentId.length > MAX_ID_LENGTH || recipientAgentId.length > MAX_ID_LENGTH) {
    return NextResponse.json({ error: 'Valid, distinct senderAgentId and recipientAgentId values are required.' }, { status: 400 })
  }
  if (!isAgentMessageType(payload.messageType)) {
    return NextResponse.json({ error: 'Unsupported messageType.' }, { status: 400 })
  }
  if (!humanSummary || humanSummary.length > MAX_SUMMARY_LENGTH) {
    return NextResponse.json({ error: 'A human-readable summary of up to 1,200 characters is required.' }, { status: 400 })
  }
  if (agentRunId && agentRunId.length > MAX_ID_LENGTH) {
    return NextResponse.json({ error: 'agentRunId is too long.' }, { status: 400 })
  }
  if (idempotencyKey !== null && (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey))) {
    return NextResponse.json({ error: 'idempotencyKey must be 8–128 characters using letters, numbers, dots, underscores, colons, or hyphens.' }, { status: 400 })
  }

  let envelope
  try {
    envelope = normalizeAgentMessage(payload.messageType, payload.data)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid agent message.' }, { status: 400 })
  }

  const { data: agents, error: agentsError } = await supabase
    .from('agents')
    .select('id,status')
    .eq('organization_id', organizationId)
    .in('id', [senderAgentId, recipientAgentId])
  if (agentsError) return NextResponse.json({ error: 'Unable to verify communicating agents.' }, { status: 500 })
  if (agents?.length !== 2) return NextResponse.json({ error: 'Both agents must belong to the same organization.' }, { status: 404 })
  if (agents.some((agent) => !['active', 'running'].includes(String(agent.status)))) {
    return NextResponse.json({ error: 'Both agents must be active before exchanging messages.' }, { status: 409 })
  }

  if (agentRunId) {
    const { data: run, error: runError } = await supabase
      .from('agent_runs')
      .select('id,agent_id')
      .eq('id', agentRunId)
      .eq('organization_id', organizationId)
      .eq('agent_id', senderAgentId)
      .maybeSingle()
    if (runError) return NextResponse.json({ error: 'Unable to verify the originating agent run.' }, { status: 500 })
    if (!run) return NextResponse.json({ error: 'agentRunId must belong to the sending agent and organization.' }, { status: 404 })
  }

  const messageFields = 'id,protocol_version,message_type,payload,human_summary,sender_agent_id,recipient_agent_id,agent_run_id,status,created_at'
  const { data: message, error } = await supabase
    .from('agent_communication_messages')
    .insert({
      organization_id: organizationId,
      sender_agent_id: senderAgentId,
      recipient_agent_id: recipientAgentId,
      agent_run_id: agentRunId,
      created_by: user.id,
      idempotency_key: idempotencyKey,
      protocol_version: envelope.protocol,
      message_type: envelope.type,
      payload: envelope.data,
      human_summary: humanSummary,
      status: 'queued',
    })
    .select(messageFields)
    .single()

  if (error?.code === '23505' && idempotencyKey) {
    const { data: existing, error: lookupError } = await supabase
      .from('agent_communication_messages')
      .select(messageFields)
      .eq('organization_id', organizationId)
      .eq('created_by', user.id)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle()

    if (lookupError || !existing) {
      return NextResponse.json({ error: 'Unable to verify the previous communication request.' }, { status: 500 })
    }

    let existingPayload: string | null = null
    try {
      existingPayload = JSON.stringify(normalizeAgentMessage(existing.message_type, existing.payload).data)
    } catch {
      existingPayload = null
    }
    const sameRequest =
      existing.sender_agent_id === senderAgentId &&
      existing.recipient_agent_id === recipientAgentId &&
      existing.agent_run_id === agentRunId &&
      existing.message_type === envelope.type &&
      existing.human_summary === humanSummary &&
      existingPayload === JSON.stringify(envelope.data)

    if (!sameRequest) {
      return NextResponse.json({ error: 'This idempotencyKey was already used for a different communication request.' }, { status: 409 })
    }

    const { payload: _payload, ...safeExisting } = existing
    return NextResponse.json({
      message: safeExisting,
      delivery: 'queued_not_executed',
      duplicate: true,
      note: 'The original message was returned; no duplicate was created.',
    }, { status: 200 })
  }

  if (error) return NextResponse.json({ error: 'Unable to queue agent communication.' }, { status: 500 })
  const { payload: _payload, ...safeMessage } = message
  return NextResponse.json({
    message: safeMessage,
    delivery: 'queued_not_executed',
    duplicate: false,
    note: 'Messages do not authorize tools, approvals, or business actions.',
  }, { status: 201 })
}
