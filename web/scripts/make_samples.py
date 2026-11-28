"""Generate the viewer's sample .sentinel bundles with Sentinel's own exporter pieces.

Run from the repository root:  python web/scripts/make_samples.py
Each bundle is signed by a throwaway demo key and then checked by Sentinel's Python
verifier, so the browser verifier is tested against bundles the real one accepts.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import zipfile
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils

from backend.app.contracts.models import PassportV2Payload
from backend.app.passport.card import render_html, render_svg
from backend.app.passport.es256 import fingerprint
from backend.app.passport.format import serialize_archive
from backend.app.passport.jcs import canonicalize
from backend.app.passport.verify import verify_bundle

OUT = Path(__file__).resolve().parents[1] / "public" / "samples"
IDENTITY = "Sentinel installation demo"


def _hex(seed: str) -> str:
    return hashlib.sha256(seed.encode()).hexdigest()


def _journal(count: int) -> tuple[bytes, str | None]:
    lines, previous = [], None
    for seq in range(1, count + 1):
        event = _hex(f"event-{seq}-{previous}")
        lines.append(canonicalize({"seq": seq, "prev_event_hash": previous, "event_hash": event}) + b"\n")
        previous = event
    return b"".join(lines), previous


def build(claims: dict, key: ec.EllipticCurvePrivateKey) -> bytes:
    journal, head = _journal(claims["journal_event_count"])
    claims["journal_head"] = head
    payload_model = PassportV2Payload.model_validate(claims)
    spki = key.public_key().public_bytes(serialization.Encoding.DER,
                                         serialization.PublicFormat.SubjectPublicKeyInfo)
    signer_fp = fingerprint(spki)
    passport = {"schema_version": 2, "claims": payload_model.model_dump(mode="json"),
                "signer": {"fingerprint": signer_fp, "provider": "SOFTWARE_FILE", "identity": IDENTITY}}
    payload = canonicalize(passport)
    digest = hashlib.sha256(payload).hexdigest()
    evidence = canonicalize({
        "schema_version": 1, "journal_head": payload_model.journal_head,
        "journal_event_count": payload_model.journal_event_count,
        "launch_records": [r.model_dump(mode="json") for r in payload_model.launch_records],
        "diff_artifact_digest": payload_model.diff_coverage.artifact_digest,
    })
    members = [("passport.json", payload, "application/json"),
               ("evidence/records.json", evidence, "application/json"),
               ("journal/events.jsonl", journal, "application/x-ndjson"),
               ("visuals/passport.svg", render_svg(passport, payload_digest=digest), "image/svg+xml"),
               ("visuals/passport.html", render_html(passport, payload_digest=digest), "text/html")]
    manifest = canonicalize({
        "schema_version": 2, "change_id": claims["change_id"], "payload_sha256": digest,
        "members": [{"path": p, "sha256": hashlib.sha256(c).hexdigest(), "size": len(c), "media_type": m}
                    for p, c, m in members]})
    r, s = utils.decode_dss_signature(key.sign(manifest, ec.ECDSA(hashes.SHA256())))
    signature = canonicalize({
        "schema_version": 2, "algorithm": "ES256", "fingerprint": signer_fp, "provider": "SOFTWARE_FILE",
        "public_spki_b64": base64.b64encode(spki).decode(),
        "signature_b64": base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode()})
    return serialize_archive([("manifest.json", manifest), *[(p, c) for p, c, _ in members],
                              ("signature.json", signature)])


def main() -> None:
    key = ec.generate_private_key(ec.SECP256R1())
    run_a, run_b = "3f1c2a8e-0b1d-4c55-9a77-1e2f3a4b5c6d", "7a9b0c1d-2e3f-4a5b-8c6d-7e8f9a0b1c2d"
    check = "9c8b7a6d-5e4f-4321-8fed-cba987654321"
    passing = {
        "change_id": "0d6f3e2a-4b5c-4d7e-8f90-a1b2c3d4e5f6", "change_revision": 4,
        "lifecycle_state": "REVIEW_READY", "risk_level": "LOW", "contract_digest": _hex("contract"),
        "journal_event_count": 12, "journal_integrity": "PASS",
        "launch_records": [{"run_id": run_a, "status": "EXITED", "record_digest": _hex("launch-a")}],
        "execution_boundary": "APPCONTAINER",
        "diff_coverage": {"checks_passed": True, "diff_exercised": "PASS", "freshness": "CURRENT",
                          "changed_executable_lines": 41, "executed_changed_lines": 38,
                          "measured_percent_text": "92.7%", "head_sha": "4e1d" + "0" * 36,
                          "status_digest": _hex("status"), "artifact_digest": _hex("coverage"),
                          "collection_boundary": "APPCONTAINER"},
        "limitations": ["Assertion quality is not measured."],
        "issued_at": "2026-10-08T14:22:05Z", "signer_provider": "SOFTWARE_FILE",
        "policy_preset_name": "standard", "policy_preset_version": "1.4.0", "policy_change_type": "code",
        "policy_decision": "ALLOW", "product_version": "0.1.0", "confined_checks": "PASS",
        "check_runs": [{"check_run_id": check, "boundary": "APPCONTAINER"}],
        "launch_boundaries": [{"run_id": run_a, "boundary": "APPCONTAINER", "package_sid": "S-1-15-2-1-demo"}],
    }
    denied = {
        **passing, "change_id": "5b4a3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d", "change_revision": 2,
        "lifecycle_state": "CHECKED", "risk_level": "HIGH", "journal_event_count": 7,
        "launch_records": [{"run_id": run_a, "status": "EXITED", "record_digest": _hex("launch-c")},
                           {"run_id": run_b, "status": "EXITED", "record_digest": _hex("launch-d")}],
        "execution_boundary": "RESTRICTED_TOKEN",
        "diff_coverage": {"checks_passed": False, "diff_exercised": "FAIL", "freshness": "CURRENT",
                          "changed_executable_lines": 63, "executed_changed_lines": 11,
                          "measured_percent_text": "17.5%", "collection_boundary": "UNCONFINED",
                          "artifact_digest": _hex("coverage-2")},
        "issued_at": "2026-10-09T09:03:44Z", "policy_preset_name": "strict", "policy_decision": "DENY",
        "policy_denials": ["Checks did not pass.", "Changed lines were not exercised by tests.",
                           "Agent ran outside a verified AppContainer."],
        "confined_checks": "FAIL", "check_runs": [{"check_run_id": check, "boundary": "UNCONFINED"}],
        "launch_boundaries": [{"run_id": run_a, "boundary": "APPCONTAINER", "package_sid": "S-1-15-2-1-demo"},
                              {"run_id": run_b, "boundary": "RESTRICTED_TOKEN", "package_sid": None}],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    good, bad = build(passing, key), build(denied, key)
    # Tampered: the passing bundle with one signed claim edited and the ZIP rebuilt, so the
    # archive is well formed and only the manifest digest (and signature) catch the edit.
    with zipfile.ZipFile(io.BytesIO(good)) as archive:
        parts = [(i.filename, archive.read(i)) for i in archive.infolist()]
    tampered = serialize_archive([(n, c.replace(b'"risk_level":"LOW"', b'"risk_level":"NONE"'))
                                  for n, c in parts])
    assert tampered != good
    spki = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = fingerprint(spki)
    samples = [("passing.sentinel", good, "Passing change", "VALID"),
               ("policy-denied.sentinel", bad, "Signed, but policy denied", "VALID"),
               ("tampered.sentinel", tampered, "Tampered after signing", "INVALID")]
    for name, data, _, expected in samples:
        (OUT / name).write_bytes(data)
        result = verify_bundle(OUT / name, expected_fingerprint=signer, use_registry=False)
        assert result.verdict == expected, (name, result)
    # Test fixture, not a public sample: a well-formed bundle whose signature covers a
    # different manifest, so only the ES256 check can catch it.
    r, s = utils.decode_dss_signature(key.sign(b"another manifest", ec.ECDSA(hashes.SHA256())))
    other = base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
    with zipfile.ZipFile(io.BytesIO(good)) as archive:
        parts = [(i.filename, archive.read(i)) for i in archive.infolist()]
    sig = json.loads(parts[-1][1])
    forged = serialize_archive([*parts[:-1], ("signature.json", parts[-1][1].replace(
        sig["signature_b64"].encode(), other))])
    fixtures = OUT.parents[1] / "tests" / "fixtures"
    fixtures.mkdir(parents=True, exist_ok=True)
    (fixtures / "bad-signature.sentinel").write_bytes(forged)
    result = verify_bundle(fixtures / "bad-signature.sentinel", expected_fingerprint=signer, use_registry=False)
    assert result.verdict == "INVALID" and "signature is invalid" in result.reason, result
    (OUT / "samples.json").write_text(json.dumps({"signer_fingerprint": signer, "samples": [
        {"file": n, "title": t, "expected": e} for n, _, t, e in samples]}, indent=2) + "\n")
    print("wrote", len(samples), "samples; signer", signer)


if __name__ == "__main__":
    main()
