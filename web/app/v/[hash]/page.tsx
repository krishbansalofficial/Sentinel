import Link from "next/link";
import { notFound } from "next/navigation";
import { PinCheck } from "@/components/PinCheck";
import { Badge, Hash, Row } from "@/components/ui";
import { loadShared } from "@/lib/share";

export const dynamic = "force-dynamic";

export default async function SharedPassport({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const record = await loadShared(hash);
  if (!record) notFound();
  const s = record.summary;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-50">Shared Passport result</h1>
        <p className="mt-2 text-sm text-slate-400">
          The viewer's server re-verified this bundle on {new Date(record.verifiedAt).toUTCString()} and kept only the
          metadata below. To check it yourself, verify the original <code>.sentinel</code> file and compare its payload hash.
        </p>
      </header>
      <PinCheck signer={record.signerFingerprint} />
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-4">
        <Row label="Payload SHA-256"><Hash value={record.payloadSha256} full /></Row>
        <Row label="Change ID"><Hash value={record.changeId} full /></Row>
        <Row label="Signer">{record.signerIdentity} ({record.signerProvider})</Row>
        <Row label="Fingerprint"><code className="font-mono text-xs break-all">{record.signerFingerprint}</code></Row>
        <Row label="Issued">{new Date(s.issuedAt).toUTCString()}</Row>
        <Row label="Lifecycle / risk">{s.lifecycleState} · {s.riskLevel}</Row>
        <Row label="Agent boundary">{s.executionBoundary} · {s.launches} launch(es)</Row>
        <Row label="Journal">{s.journalEvents} events · {s.journalIntegrity}</Row>
        <Row label="Checks">{s.checksPassed ? "passed" : s.checksPassed === false ? "failed" : "unknown"} · confined {s.confinedChecks} · {s.checkRuns} run(s)</Row>
        <Row label="Changed lines executed">{s.diffExercised}{s.coverage ? ` (${s.coverage})` : ""}</Row>
        <Row label="Policy">
          <Badge tone={s.policyDecision === "ALLOW" ? "good" : "bad"}>{s.policyDecision}</Badge> {s.policyPreset ?? ""}
        </Row>
        {s.policyDenials.length > 0 && (
          <Row label="Denials"><ul className="list-disc pl-5">{s.policyDenials.map((x) => <li key={x}>{x}</li>)}</ul></Row>
        )}
      </div>
      <Link href="/" className="text-sm text-sky-300 underline">Verify a Passport yourself</Link>
    </div>
  );
}
