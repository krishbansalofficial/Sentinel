import Link from "next/link";
import { notFound } from "next/navigation";
import { PinCheck } from "@/components/PinCheck";
import { Badge, Hash, PageHeader, Row, Section, button } from "@/components/ui";
import { loadShared } from "@/lib/share";

export const dynamic = "force-dynamic";

export default async function SharedPassport({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const record = await loadShared(hash);
  if (!record) notFound();
  const s = record.summary;
  return (
    <>
      <PageHeader
        title="Shared Passport result"
        description={<>The viewer&apos;s server re-verified this bundle on {new Date(record.verifiedAt).toUTCString()} and kept only the
          metadata below. To check it yourself, verify the original <code>.sentinel</code> file and compare its payload hash.</>}
      />
      <Section title="Do you trust the signer?" description="VALID depends on which key you expect, so it is decided here, by you.">
        <PinCheck signer={record.signerFingerprint} />
      </Section>
      <Section title="Summary">
        <div className="space-y-2">
          <Row label="Payload SHA-256"><Hash value={record.payloadSha256} full /></Row>
          <Row label="Change ID"><Hash value={record.changeId} full /></Row>
          <Row label="Signer">{record.signerIdentity} ({record.signerProvider})</Row>
          <Row label="Fingerprint"><code className="break-all text-xs">{record.signerFingerprint}</code></Row>
          <Row label="Issued">{new Date(s.issuedAt).toUTCString()}</Row>
          <Row label="Lifecycle / risk">{s.lifecycleState} · {s.riskLevel}</Row>
          <Row label="Agent boundary">{s.executionBoundary} · {s.launches} launch(es)</Row>
          <Row label="Journal">{s.journalEvents} events · {s.journalIntegrity}</Row>
          <Row label="Checks">{s.checksPassed ? "passed" : s.checksPassed === false ? "failed" : "unknown"} · confined {s.confinedChecks} · {s.checkRuns} run(s)</Row>
          <Row label="Changed lines executed">{s.diffExercised}{s.coverage ? ` (${s.coverage})` : ""}</Row>
          <Row label="Policy"><span className="inline-flex items-center gap-2"><Badge tone={s.policyDecision === "ALLOW" ? "good" : "bad"}>{s.policyDecision}</Badge>{s.policyPreset ?? ""}</span></Row>
          {s.policyDenials.length > 0 && (
            <Row label="Denials"><ul className="list-disc pl-5 text-danger">{s.policyDenials.map((x) => <li key={x}>{x}</li>)}</ul></Row>
          )}
        </div>
      </Section>
      <Link href="/" className={button.outline}>Verify a Passport yourself</Link>
    </>
  );
}
