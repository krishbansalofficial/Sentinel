# Sentinel Passport Viewer

A small Next.js app that verifies a Sentinel Change Passport (`.sentinel` bundle) and shows
what the AI coding agent did: where it ran, the hash-chained journal, checks, whether tests
executed the changed lines, the policy decision, and who signed it.

## How verification works

Verification runs **in the browser**. The server is not needed for it.

- Passports are signed with ES256 (ECDSA P-256 + SHA-256). The signature is stored as raw 64-byte
  `r‖s`, which is the format Web Crypto's `crypto.subtle.verify` takes, so no crypto library is needed.
- Bundles are ZIP files with STORED (uncompressed) members. `lib/zip.ts` is a strict reader:
  no compression, no extra fields, members back to back. Any other layout is rejected rather
  than interpreted.
- `lib/jcs.ts` re-serializes each JSON file to RFC 8785 canonical form and requires byte equality.
- `lib/verify.ts` ports `backend/app/passport/verify.py` in pinned-only mode:
  - checks the manifest, member and payload digests, the evidence references and the journal chain
  - checks the signer and the ES256 signature over `manifest.json`
  - returns VALID only when the signer matches a fingerprint you pinned. Without a pin, an intact
    bundle is INDETERMINATE, the same rule as `sentinel verify --fingerprint`.

Not ported:
- Re-rendering the HTML/SVG cards to compare them with the claims. The cards are still covered by
  the signed manifest digests, and the viewer renders from `passport.json`, not from the cards.
- Full pydantic schema validation.

## Shareable links

`POST /api/share` takes the bundle bytes (read as a stream and capped at 4 MB) and verifies them
again on the server. It then stores only summary metadata under the payload's SHA-256, with a 90-day
expiry. Writes are create-only, so a stored record is never rewritten. Code, diffs, journal contents
and the bundle itself are never stored. No verdict is stored either: VALID depends on which signer
the *reader* trusts, so `/v/<sha256>` asks each visitor for the fingerprint they expect.

Storage is Upstash Redis (free tier) over its REST API, read from `KV_REST_API_URL` and
`KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL`/`_TOKEN`). Without those variables it uses
an in-memory map, which is fine for local runs and CI. On a host, links stored that way are lost
when the server restarts.

## Develop

```bash
cd web
npm install
npm run dev          # http://localhost:3000
npm test             # parsing and verification unit tests (Vitest)
npm run build && npx playwright install chromium && npm run test:e2e
```

## Sample bundles

`public/samples/*.sentinel` are synthetic Changes signed by a throwaway demo key. They are built
by `scripts/make_samples.py` with Sentinel's own canonicalizer, card renderer and ZIP layout, and
each one is checked by Sentinel's Python verifier before it is written. CI runs the Python
verifier against the committed samples again, so both verifiers must agree on them. To regenerate,
run this from the repository root with the backend installed:

```bash
python web/scripts/make_samples.py
```
