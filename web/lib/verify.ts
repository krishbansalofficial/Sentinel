// Browser/Node port of Sentinel's offline Passport verifier (backend/app/passport/verify.py,
// pinned-only mode used by `portable_verify` and the verify-passport GitHub Action).
// Uses only Web Crypto, so the bundle never leaves the visitor's machine.
//
// Not ported: re-rendering visuals/passport.{html,svg} and comparing them to the claims,
// and full pydantic schema validation. Both cards are still covered by the signed manifest
// digests; the viewer renders claims from passport.json, never from the cards.

import { canonicalize, parseCanonical, type Json } from "./jcs";
import { readStoredZip } from "./zip";

export type Verdict = "VALID" | "INVALID" | "INDETERMINATE";

export interface LaunchRecord { run_id: string; status: string; record_digest: string }
export interface LaunchBoundary { run_id: string; boundary: string; package_sid?: string | null }
export interface CheckRun { check_run_id: string; boundary?: string | null }
export interface DiffCoverage {
  checks_passed: boolean | null; diff_exercised: string; freshness: string;
  changed_executable_lines: number | null; executed_changed_lines: number | null;
  measured_percent_text?: string | null; head_sha?: string | null; artifact_digest?: string | null;
  collection_boundary: string; caveat: string;
}
export interface Claims {
  change_id: string; change_revision: number; lifecycle_state: string; risk_level: string;
  contract_digest?: string | null; journal_head: string | null; journal_event_count: number;
  journal_integrity: string; launch_records: LaunchRecord[]; execution_boundary: string;
  diff_coverage: DiffCoverage; limitations: string[]; issued_at: string;
  policy_preset_name?: string | null; policy_preset_version?: string | null;
  policy_decision?: string; policy_denials?: string[]; product_version?: string | null;
  confined_checks?: string; check_runs?: CheckRun[]; launch_boundaries?: LaunchBoundary[];
}
export interface JournalLink { seq: number; prev_event_hash: string | null; event_hash: string }

export interface VerificationResult {
  verdict: Verdict;
  reason: string;
  signatureValid: boolean;
  changeId?: string;
  payloadSha256?: string;
  signerFingerprint?: string;
  signerIdentity?: string;
  signerProvider?: string;
  claims?: Claims;
  journal?: JournalLink[];
}

const DIGEST = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIA_TYPES: Record<string, string> = {
  "passport.json": "application/json",
  "evidence/records.json": "application/json",
  "journal/events.jsonl": "application/x-ndjson",
  "visuals/passport.svg": "image/svg+xml",
  "visuals/passport.html": "text/html",
};
const WITH_JOURNAL = ["manifest.json", "passport.json", "evidence/records.json", "journal/events.jsonl",
  "visuals/passport.svg", "visuals/passport.html", "signature.json"];
const WITHOUT_JOURNAL = WITH_JOURNAL.filter((n) => n !== "journal/events.jsonl");

type Obj = { [key: string]: Json };

function object(raw: Uint8Array, name: string): Obj {
  const value = parseCanonical(raw);
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be a JSON object`);
  return value;
}

function sameKeys(value: Obj, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  return actual.length === keys.length && [...keys].sort().every((k, i) => k === actual[i]);
}

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (data: Uint8Array) => hex(await crypto.subtle.digest("SHA-256", data as BufferSource));

function base64Strict(value: unknown): Uint8Array {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Invalid base64");
  }
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** Grouped base32 SHA-256 of the SPKI, the same string `sentinel` prints. */
export async function fingerprint(spki: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", spki as BufferSource));
  let bits = 0, acc = 0, out = "";
  for (const byte of digest) {
    acc = (acc << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(acc >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) out += B32[(acc << (5 - bits)) & 31];
  return out.match(/.{1,8}/g)!.join("-");
}

export function normalizeFingerprint(value: string): string {
  const compact = value.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[A-Z2-7]{52}$/.test(compact)) throw new Error("Invalid grouped base32 SHA-256 fingerprint");
  return compact.match(/.{1,8}/g)!.join("-");
}

function checkClaims(claims: Obj, changeId: string): Claims {
  const c = claims as unknown as Claims;
  const str = (v: unknown) => typeof v === "string" && v.length > 0;
  if (claims.schema_version !== 2 || c.change_id !== changeId || !Number.isInteger(c.change_revision) ||
      !str(c.lifecycle_state) || !str(c.risk_level) || !str(c.issued_at) ||
      !Number.isInteger(c.journal_event_count) || c.journal_event_count < 0 ||
      !(c.journal_head === null || DIGEST.test(String(c.journal_head))) ||
      !Array.isArray(c.launch_records) || !Array.isArray(c.limitations) ||
      typeof c.diff_coverage !== "object" || c.diff_coverage === null) {
    throw new Error("Passport claims schema mismatch");
  }
  return c;
}

/** Verify a .sentinel bundle. With `pin`, VALID requires the signer to match it, exactly as
 *  `python -m backend.app.passport.portable_verify --fingerprint`. */
export async function verifyBundle(raw: Uint8Array, pin?: string): Promise<VerificationResult> {
  try {
    const content = readStoredZip(raw);
    const names = [...content.keys()];
    if (names.join("\n") !== WITH_JOURNAL.join("\n") && names.join("\n") !== WITHOUT_JOURNAL.join("\n")) {
      throw new Error("Missing, unexpected or out-of-order ZIP member");
    }
    const get = (n: string) => content.get(n)!;

    const manifest = object(get("manifest.json"), "Manifest");
    if (!sameKeys(manifest, ["schema_version", "change_id", "payload_sha256", "members"]) || manifest.schema_version !== 2) {
      throw new Error("Manifest schema mismatch");
    }
    const changeId = manifest.change_id;
    const payloadDigest = manifest.payload_sha256;
    if (typeof changeId !== "string" || !UUID.test(changeId)) throw new Error("Invalid Change ID");
    if (typeof payloadDigest !== "string" || !DIGEST.test(payloadDigest)) throw new Error("Invalid payload digest");
    if (await sha256(get("passport.json")) !== payloadDigest) throw new Error("Passport payload digest mismatch");
    const members = manifest.members;
    const inner = names.slice(1, -1);
    if (!Array.isArray(members) || members.length !== inner.length) throw new Error("Manifest member list mismatch");
    for (let i = 0; i < inner.length; i++) {
      const record = members[i] as Obj;
      const body = get(inner[i]);
      if (!record || typeof record !== "object" || !sameKeys(record, ["path", "sha256", "size", "media_type"]) ||
          record.path !== inner[i]) throw new Error("Manifest member metadata mismatch");
      if (record.size !== body.length || record.sha256 !== await sha256(body)) {
        throw new Error(`Member digest or size mismatch: ${inner[i]}`);
      }
      if (record.media_type !== MEDIA_TYPES[inner[i]]) throw new Error("Invalid member media type");
    }

    const passport = object(get("passport.json"), "Passport");
    if (!sameKeys(passport, ["schema_version", "claims", "signer"]) || passport.schema_version !== 2 ||
        typeof passport.claims !== "object" || passport.claims === null || Array.isArray(passport.claims)) {
      throw new Error("Unsupported Passport schema");
    }
    const claims = checkClaims(passport.claims as Obj, changeId);

    const evidence = object(get("evidence/records.json"), "Evidence");
    const expected = {
      schema_version: 1, journal_head: claims.journal_head, journal_event_count: claims.journal_event_count,
      launch_records: claims.launch_records, diff_artifact_digest: claims.diff_coverage.artifact_digest ?? null,
    } as unknown as Json;
    if (canonicalize(evidence) !== canonicalize(expected)) throw new Error("Evidence references differ from Passport claims");

    const journal: JournalLink[] = [];
    const rawJournal = content.get("journal/events.jsonl");
    if ((claims.journal_event_count > 0) !== (rawJournal !== undefined)) throw new Error("Journal link export does not match claim");
    if (rawJournal) {
      if (rawJournal[rawJournal.length - 1] !== 0x0a) throw new Error("Journal link export is malformed");
      let start = 0;
      let previous: string | null = null;
      for (let i = 0; i < rawJournal.length; i++) {
        if (rawJournal[i] !== 0x0a) continue;
        const item = object(rawJournal.subarray(start, i), "Journal link");
        start = i + 1;
        if (!sameKeys(item, ["seq", "prev_event_hash", "event_hash"]) || item.seq !== journal.length + 1 ||
            item.prev_event_hash !== previous || typeof item.event_hash !== "string" || !DIGEST.test(item.event_hash)) {
          throw new Error("Journal link mismatch");
        }
        previous = item.event_hash;
        journal.push(item as unknown as JournalLink);
      }
      if (journal.length !== claims.journal_event_count) throw new Error("Journal link count mismatch");
      if (previous !== claims.journal_head) throw new Error("Journal head mismatch");
    }

    const signature = object(get("signature.json"), "Signature");
    if (!sameKeys(signature, ["schema_version", "algorithm", "fingerprint", "provider", "public_spki_b64", "signature_b64"])) {
      throw new Error("Signature schema mismatch");
    }
    if (signature.schema_version !== 2 || signature.algorithm !== "ES256") throw new Error("Unsupported signature schema or algorithm");
    const spki = base64Strict(signature.public_spki_b64);
    const signed = base64Strict(signature.signature_b64);
    const actualFp = await fingerprint(spki);
    if (signature.fingerprint !== actualFp) throw new Error("Signature fingerprint mismatch");
    const signer = passport.signer as Obj;
    if (!signer || typeof signer !== "object" || !sameKeys(signer, ["fingerprint", "provider", "identity"]) ||
        signer.fingerprint !== actualFp || signer.provider !== signature.provider ||
        !["TPM", "SOFTWARE", "SOFTWARE_FILE"].includes(String(signer.provider)) ||
        typeof signer.identity !== "string" || !signer.identity.startsWith("Sentinel installation ")) {
      throw new Error("Signer claims differ from signature");
    }
    let ok = false;
    if (signed.length === 64) {
      try {
        const key = await crypto.subtle.importKey("spki", spki as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signed as BufferSource, get("manifest.json") as BufferSource);
      } catch { ok = false; }
    }
    if (!ok) throw new Error("ES256 manifest signature is invalid");

    const common = {
      signatureValid: true, changeId, payloadSha256: payloadDigest, signerFingerprint: actualFp,
      signerIdentity: signer.identity, signerProvider: String(signer.provider), claims, journal,
    };
    if (!pin) return { verdict: "INDETERMINATE", reason: "Signature is intact, but no signer fingerprint was pinned.", ...common };
    let pinned: string;
    try { pinned = normalizeFingerprint(pin); } catch {
      return { verdict: "INDETERMINATE", reason: "Pinned fingerprint is malformed.", ...common };
    }
    if (pinned !== actualFp) return { verdict: "INDETERMINATE", reason: "Signer does not match the pinned key.", ...common };
    return { verdict: "VALID", reason: "Signature and pinned key match.", ...common };
  } catch (error) {
    return { verdict: "INVALID", signatureValid: false,
      reason: `Portable Passport invalid: ${error instanceof Error ? error.message : "unknown error"}` };
  }
}
