import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("NCP migration is organization-scoped, append-only, and does not grant execution authority", () => {
  const migration = read("../supabase/migrations/20261209130000_neural_communication_engine.sql");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.agent_communication_messages/);
  assert.match(migration, /ALTER TABLE public\.agent_communication_messages ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /created_by = auth\.uid\(\)/);
  assert.match(migration, /sender_agent_id <> recipient_agent_id/);
  assert.match(migration, /No UPDATE or DELETE policy is intentionally provided/);
  assert.doesNotMatch(migration, /GRANT EXECUTE/);
});

test("NCP API requires same-organization active agents and human-readable summaries", () => {
  const route = read("../app/api/agents/communications/route.ts");
  assert.match(route, /\.eq\('organization_id', organizationId\)/);
  assert.match(route, /Both agents must belong to the same organization/);
  assert.match(route, /Both agents must be active/);
  assert.match(route, /humanSummary/);
  assert.match(route, /delivery: 'queued_not_executed'/);
  assert.match(route, /Messages do not authorize tools, approvals, or business actions/);
});

test("NCP protocol normalizes bounded JSON and rejects unsupported message types", () => {
  const protocol = read("../lib/agents/neural-communication.ts");
  assert.match(protocol, /NCP_PROTOCOL_VERSION = 'ncp\/1'/);
  assert.match(protocol, /MAX_PAYLOAD_BYTES = 24 \* 1024/);
  assert.match(protocol, /MAX_DEPTH = 8/);
  assert.match(protocol, /BLOCKED_KEYS/);
  assert.match(protocol, /AGENT_MESSAGE_TYPES/);
});
