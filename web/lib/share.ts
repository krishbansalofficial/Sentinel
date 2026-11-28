// Shared-result store: metadata only, keyed by the signed payload's SHA-256. The bundle
// bytes are verified server-side and discarded; no code, diff or journal content is kept.
//
// Uses Upstash Redis over its REST API when configured (Vercel Marketplace sets
// KV_REST_API_URL/KV_REST_API_TOKEN). Without it, an in-memory map, so local runs and CI work.
// ponytail: in-memory fallback loses links on restart; configure Upstash for real hosting.

import type { VerificationResult } from "./verify";

// No verdict is stored: VALID depends on which signer the *reader* trusts, so the shared
// page asks each visitor for their own expected fingerprint instead of reusing the uploader's.
export interface SharedPassport {
  payloadSha256: string;
  changeId: string;
  signerFingerprint: string;
  signerIdentity: string;
  signerProvider: string;
  verifiedAt: string;
  summary: {
    lifecycleState: string; riskLevel: string; executionBoundary: string; issuedAt: string;
    policyDecision: string; policyPreset: string | null; policyDenials: string[];
    checksPassed: boolean | null; diffExercised: string; coverage: string | null;
    confinedChecks: string; journalEvents: number; journalIntegrity: string;
    launches: number; checkRuns: number;
  };
}

export const HASH = /^[0-9a-f]{64}$/;
const TTL_SECONDS = 60 * 60 * 24 * 90;
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
// On globalThis because Next bundles the API route and the page separately.
const memory: Map<string, string> = ((globalThis as { __sentinelShares?: Map<string, string> }).__sentinelShares ??= new Map());
export const persistent = Boolean(url && token);

export function toShared(result: VerificationResult): SharedPassport {
  const c = result.claims!;
  const d = c.diff_coverage;
  return {
    payloadSha256: result.payloadSha256!, changeId: result.changeId!, signerFingerprint: result.signerFingerprint!,
    signerIdentity: result.signerIdentity!, signerProvider: result.signerProvider!,
    verifiedAt: new Date().toISOString(),
    summary: {
      lifecycleState: c.lifecycle_state, riskLevel: c.risk_level, executionBoundary: c.execution_boundary,
      issuedAt: c.issued_at, policyDecision: c.policy_decision ?? "UNSELECTED",
      policyPreset: c.policy_preset_name ? `${c.policy_preset_name} ${c.policy_preset_version ?? ""}`.trim() : null,
      policyDenials: c.policy_denials ?? [], checksPassed: d.checks_passed, diffExercised: d.diff_exercised,
      coverage: d.measured_percent_text ?? null, confinedChecks: c.confined_checks ?? "UNKNOWN",
      journalEvents: c.journal_event_count, journalIntegrity: c.journal_integrity,
      launches: c.launch_records.length, checkRuns: c.check_runs?.length ?? 0,
    },
  };
}

async function redis(command: string[]): Promise<unknown> {
  const response = await fetch(url!, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(command), cache: "no-store",
  });
  if (!response.ok) throw new Error(`Share store returned ${response.status}`);
  return ((await response.json()) as { result: unknown }).result;
}

/** Create-only: the first verified upload of a payload wins and is never rewritten. */
export async function saveShared(record: SharedPassport): Promise<void> {
  const key = `passport:${record.payloadSha256}`;
  const value = JSON.stringify(record);
  if (persistent) await redis(["SET", key, value, "EX", String(TTL_SECONDS), "NX"]);
  else if (!memory.has(key)) memory.set(key, value);
}

export async function loadShared(hash: string): Promise<SharedPassport | null> {
  if (!HASH.test(hash)) return null;
  const key = `passport:${hash}`;
  const value = persistent ? await redis(["GET", key]) : memory.get(key);
  return typeof value === "string" ? (JSON.parse(value) as SharedPassport) : null;
}
