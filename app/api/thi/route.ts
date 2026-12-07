import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const roles = ['principal_investigator', 'researcher', 'reviewer', 'data_steward'] as const
const modalities = ['eeg', 'semg'] as const
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function text(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null
  const cleaned = value.trim()
  return cleaned.length >= min && cleaned.length <= max ? cleaned : null
}
function uuid(value: unknown) {
  return typeof value === 'string' && uuidPattern.test(value) ? value : null
}
function schemaUnavailable(error: { code?: string; message?: string } | null) {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205')
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })

  const { data: profile, error: profileError } = await supabase
    .from('profiles').select('organization_id, role').eq('id', user.id).maybeSingle()
  if (profileError || !profile?.organization_id) {
    return NextResponse.json({ error: 'Your account must belong to an organization before using THI.' }, { status: 403 })
  }

  const { data: membership, error: membershipError } = await supabase
    .from('thi_research_memberships')
    .select('research_role, assigned_at')
    .eq('organization_id', profile.organization_id)
    .eq('user_id', user.id)
    .is('revoked_at', null)
    .maybeSingle()
  if (membershipError) {
    return NextResponse.json(
      { error: schemaUnavailable(membershipError) ? 'THI research data foundation is not installed yet.' : 'Unable to verify THI access.' },
      { status: schemaUnavailable(membershipError) ? 503 : 500 }
    )
  }
  if (!membership) return NextResponse.json({ access: 'not_assigned', role: null, profileRole: profile.role, userId: user.id, counts: null, participants: [], consents: [], devices: [], sessions: [] })

  const [participants, consents, devices, sessions] = await Promise.all([
    supabase.from('thi_participants').select('id, participant_code, status, created_at', { count: 'exact' }).eq('organization_id', profile.organization_id).order('created_at', { ascending: false }).limit(50),
    supabase.from('thi_consents').select('id, participant_id, purpose, status, consented_at', { count: 'exact' }).eq('organization_id', profile.organization_id).order('consented_at', { ascending: false }).limit(50),
    supabase.from('thi_devices').select('id, device_name, vendor, model, modality, status', { count: 'exact' }).eq('organization_id', profile.organization_id).order('created_at', { ascending: false }).limit(20),
    supabase.from('thi_sessions').select('id, protocol, status, created_at, participant_id', { count: 'exact' }).eq('organization_id', profile.organization_id).order('created_at', { ascending: false }).limit(10),
  ])
  const failure = [participants, consents, devices, sessions].find((result) => result.error)
  if (failure?.error) {
    return NextResponse.json(
      { error: schemaUnavailable(failure.error) ? 'THI research data foundation is not installed yet.' : 'Unable to load THI research records.' },
      { status: schemaUnavailable(failure.error) ? 503 : 500 }
    )
  }

  return NextResponse.json({
    access: 'granted',
    role: membership.research_role,
    counts: {
      participants: participants.count ?? 0,
      consents: consents.count ?? 0,
      devices: devices.count ?? 0,
      sessions: sessions.count ?? 0,
    },
    profileRole: profile.role,
    userId: user.id,
    participants: participants.data ?? [],
    consents: consents.data ?? [],
    devices: devices.data ?? [],
    sessions: sessions.data ?? [],
  })
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > 16 * 1024) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
  let body: Record<string, unknown>
  try {
    const raw = await request.text()
    if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('organization_id').eq('id', user.id).maybeSingle()
  if (!profile?.organization_id) return NextResponse.json({ error: 'Your account must belong to an organization.' }, { status: 403 })

  const organization_id = profile.organization_id
  const created_by = user.id
  const action = body.action
  let result: { data: unknown; error: { code?: string; message?: string } | null }

  if (action === 'assign_member') {
    const user_id = uuid(body.user_id)
    const research_role = text(body.research_role, 1, 40)
    if (!user_id || !roles.includes(research_role as typeof roles[number])) return NextResponse.json({ error: 'Provide a valid team user and THI role.' }, { status: 400 })
    const existing = await supabase.from('thi_research_memberships').select('id').eq('organization_id', organization_id).eq('user_id', user_id).maybeSingle()
    if (existing.error) return NextResponse.json({ error: 'Unable to verify the existing THI assignment.' }, { status: 500 })
    result = existing.data
      ? await supabase.from('thi_research_memberships').update({ research_role, revoked_at: null }).eq('id', existing.data.id).select('id, user_id, research_role').single()
      : await supabase.from('thi_research_memberships').insert({ organization_id, user_id, research_role, assigned_by: created_by }).select('id, user_id, research_role').single()
  } else if (action === 'create_participant') {
    const participant_code = text(body.participant_code, 3, 64)
    if (!participant_code || !/^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/.test(participant_code)) return NextResponse.json({ error: 'Use a pseudonymous code with 3–64 letters, numbers, hyphens or underscores.' }, { status: 400 })
    result = await supabase.from('thi_participants').insert({ organization_id, participant_code, created_by }).select('id, participant_code, status').single()
  } else if (action === 'record_consent') {
    const participant_id = uuid(body.participant_id)
    const purpose = text(body.purpose, 10, 500)
    const protocol = text(body.protocol, 1, 160)
    const notice_version = text(body.notice_version, 1, 80)
    if (!participant_id || !purpose || !protocol || !notice_version) return NextResponse.json({ error: 'Participant, purpose, protocol and consent notice version are required.' }, { status: 400 })
    result = await supabase.from('thi_consents').insert({ organization_id, participant_id, purpose, protocol, notice_version, created_by }).select('id, participant_id, purpose, status, consented_at').single()
  } else if (action === 'register_device') {
    const device_name = text(body.device_name, 1, 120)
    const vendor = text(body.vendor, 1, 120)
    const model = text(body.model, 1, 120)
    const modality = text(body.modality, 1, 8)
    if (!device_name || !vendor || !model || !modalities.includes(modality as typeof modalities[number])) return NextResponse.json({ error: 'Provide a device name, vendor, model and valid EEG/EMG modality.' }, { status: 400 })
    result = await supabase.from('thi_devices').insert({
      organization_id, device_name, vendor, model, modality,
      firmware_version: text(body.firmware_version, 0, 80),
      adapter_version: text(body.adapter_version, 0, 80),
      created_by,
    }).select('id, device_name, vendor, model, modality, status').single()
  } else if (action === 'create_session') {
    const consent_id = uuid(body.consent_id)
    const device_id = uuid(body.device_id)
    const protocol = text(body.protocol, 1, 160)
    if (!consent_id || !device_id || !protocol) return NextResponse.json({ error: 'Active consent, registered device and protocol are required.' }, { status: 400 })
    const { data: consent, error: consentError } = await supabase.from('thi_consents')
      .select('participant_id, purpose').eq('id', consent_id).eq('organization_id', organization_id).eq('status', 'active').maybeSingle()
    if (consentError || !consent) return NextResponse.json({ error: 'An active consent record is required before creating a session.' }, { status: 403 })
    result = await supabase.from('thi_sessions').insert({
      organization_id, participant_id: consent.participant_id, consent_id, device_id,
      protocol, purpose: consent.purpose, created_by,
    }).select('id, protocol, status, created_at').single()
  } else if (action === 'withdraw_consent') {
    const consent_id = uuid(body.consent_id)
    if (!consent_id) return NextResponse.json({ error: 'A valid consent record is required.' }, { status: 400 })
    result = await supabase.from('thi_consents').update({ status: 'withdrawn', withdrawn_at: new Date().toISOString() })
      .eq('id', consent_id).eq('organization_id', organization_id).eq('status', 'active')
      .select('id, status, withdrawn_at').single()
  } else {
    return NextResponse.json({ error: 'Unsupported THI action.' }, { status: 400 })
  }

  if (result.error) {
    const denied = result.error.code === '42501' || result.error.code === '23505' || result.error.code === '23503'
    return NextResponse.json({ error: denied ? 'The action is not permitted, or the referenced research record is invalid.' : 'Unable to save the THI record.' }, { status: denied ? 403 : 500 })
  }
  return NextResponse.json({ data: result.data }, { status: 201 })
}
