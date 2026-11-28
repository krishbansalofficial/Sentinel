import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalize, parseCanonical } from "../lib/jcs";
import { fingerprint, normalizeFingerprint, verifyBundle } from "../lib/verify";
import { crc32, readStoredZip } from "../lib/zip";

const dir = new URL("../public/samples/", import.meta.url);
const sample = (name: string) => new Uint8Array(readFileSync(new URL(name, dir)));
const { signer_fingerprint: PIN } = JSON.parse(readFileSync(new URL("samples.json", dir), "utf8"));
const enc = (s: string) => new TextEncoder().encode(s);

describe("jcs", () => {
  it("sorts keys and renders compact JSON", () => {
    expect(canonicalize({ b: 1, a: [true, null, "é"] })).toBe('{"a":[true,null,"é"],"b":1}');
  });
  it.each([
    ['{ "a":1}', "whitespace"], ['{"b":1,"a":2}', "unsorted keys"], ['{"a":1,"a":1}', "duplicate key"],
    ['{"a":1.0}', "float spelling"], ['{"a":"\\u0041"}', "needless escape"], ["﻿{}", "BOM"],
  ])("rejects %s (%s)", (raw) => {
    expect(() => parseCanonical(enc(raw))).toThrow();
  });
  it("rejects floats, unsafe integers and lone surrogates", () => {
    expect(() => canonicalize({ a: 1.5 })).toThrow();
    expect(() => canonicalize(2 ** 53)).toThrow();
    expect(() => parseCanonical(enc('"\\ud800"'))).toThrow();
  });
});

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(enc("123456789"))).toBe(0xcbf43926);
  });
  it("reads members in archive order", () => {
    expect([...readStoredZip(sample("passing.sentinel")).keys()][0]).toBe("manifest.json");
  });
  it("rejects trailing and leading bytes", () => {
    const good = sample("passing.sentinel");
    expect(() => readStoredZip(new Uint8Array([...good, 0]))).toThrow();
    expect(() => readStoredZip(new Uint8Array([0, ...good]))).toThrow();
  });
});

describe("fingerprint", () => {
  it("normalizes grouping and case", () => {
    expect(normalizeFingerprint(PIN.replace(/-/g, "").toLowerCase())).toBe(PIN);
    expect(() => normalizeFingerprint("nope")).toThrow();
  });
});

describe("verifyBundle", () => {
  it("returns VALID for a signed sample with the right pin", async () => {
    const result = await verifyBundle(sample("passing.sentinel"), PIN);
    expect(result.verdict).toBe("VALID");
    expect(result.claims?.policy_decision).toBe("ALLOW");
    expect(result.journal).toHaveLength(result.claims!.journal_event_count);
    expect(await fingerprint(Uint8Array.from(atob(
      JSON.parse(new TextDecoder().decode(readStoredZip(sample("passing.sentinel")).get("signature.json")!)).public_spki_b64,
    ), (c) => c.charCodeAt(0)))).toBe(PIN);
  });
  it("stays VALID for a denied change: the signature says what happened, not that it was good", async () => {
    const result = await verifyBundle(sample("policy-denied.sentinel"), PIN);
    expect(result.verdict).toBe("VALID");
    expect(result.claims?.policy_decision).toBe("DENY");
  });
  it("is INDETERMINATE without a pin or with a different pin", async () => {
    expect((await verifyBundle(sample("passing.sentinel"))).verdict).toBe("INDETERMINATE");
    const other = "A".repeat(52);
    const result = await verifyBundle(sample("passing.sentinel"), other);
    expect(result.verdict).toBe("INDETERMINATE");
    expect(result.signatureValid).toBe(true);
  });
  it("catches a claim edited after signing", async () => {
    const result = await verifyBundle(sample("tampered.sentinel"), PIN);
    expect(result.verdict).toBe("INVALID");
    expect(result.reason).toMatch(/payload digest mismatch/);
  });
  it("catches a well-formed bundle whose signature covers another manifest", async () => {
    const bytes = new Uint8Array(readFileSync(new URL("fixtures/bad-signature.sentinel", import.meta.url)));
    const result = await verifyBundle(bytes, PIN);
    expect(result.verdict).toBe("INVALID");
    expect(result.reason).toMatch(/signature is invalid/);
  });
  it("catches a flipped byte (CRC-32)", async () => {
    const bytes = sample("passing.sentinel");
    bytes[200] ^= 1;
    expect((await verifyBundle(bytes, PIN)).verdict).toBe("INVALID");
  });
  it("rejects arbitrary bytes", async () => {
    expect((await verifyBundle(enc("not a zip"))).verdict).toBe("INVALID");
  });
});
