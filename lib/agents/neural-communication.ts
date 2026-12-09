export const NCP_PROTOCOL_VERSION = 'ncp/1' as const

export const AGENT_MESSAGE_TYPES = [
  'context',
  'question',
  'task',
  'result',
  'status',
  'handoff',
  'acknowledgement',
] as const

export type AgentMessageType = (typeof AGENT_MESSAGE_TYPES)[number]
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type NormalizedAgentPayload = {
  protocol: typeof NCP_PROTOCOL_VERSION
  type: AgentMessageType
  data: JsonValue
}

const MAX_DEPTH = 8
const MAX_NODES = 500
const MAX_STRING_LENGTH = 4000
const MAX_ARRAY_LENGTH = 100
const MAX_OBJECT_KEYS = 100
const MAX_PAYLOAD_BYTES = 24 * 1024
const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor'])

function normalizeJson(value: unknown, depth: number, budget: { nodes: number }): JsonValue {
  budget.nodes += 1
  if (budget.nodes > MAX_NODES) throw new Error('Message payload contains too many values.')
  if (depth > MAX_DEPTH) throw new Error('Message payload is nested too deeply.')

  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) throw new Error('A message string is too long.')
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Message numbers must be finite.')
    return value
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) throw new Error('A message array is too large.')
    return value.map((item) => normalizeJson(item, depth + 1, budget))
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length > MAX_OBJECT_KEYS) throw new Error('A message object has too many fields.')
    const normalized: Record<string, JsonValue> = {}
    for (const [key, item] of entries.sort(([a], [b]) => a.localeCompare(b))) {
      if (!key || key.length > 100 || BLOCKED_KEYS.has(key)) throw new Error('Message contains an invalid field name.')
      normalized[key] = normalizeJson(item, depth + 1, budget)
    }
    return normalized
  }
  throw new Error('Message payload must contain JSON-compatible values only.')
}

export function normalizeAgentMessage(
  type: unknown,
  data: unknown,
): NormalizedAgentPayload {
  if (typeof type !== 'string' || !AGENT_MESSAGE_TYPES.includes(type as AgentMessageType)) {
    throw new Error('Unsupported agent message type.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Message data must be a JSON object.')
  }

  const normalized = normalizeJson(data, 0, { nodes: 0 })
  const envelope: NormalizedAgentPayload = {
    protocol: NCP_PROTOCOL_VERSION,
    type: type as AgentMessageType,
    data: normalized,
  }
  if (new TextEncoder().encode(JSON.stringify(envelope)).byteLength > MAX_PAYLOAD_BYTES) {
    throw new Error('Message payload exceeds the 24 KB limit.')
  }
  return envelope
}

export function isAgentMessageType(value: unknown): value is AgentMessageType {
  return typeof value === 'string' && AGENT_MESSAGE_TYPES.includes(value as AgentMessageType)
}
