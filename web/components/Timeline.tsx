import type { VerificationResult } from "@/lib/verify";
import { Badge, Hash, Row, type Tone } from "./ui";

const DOT: Record<Tone, string> = { good: "bg-ok", bad: "bg-danger", warn: "bg-warn", neutral: "bg-[var(--status-muted)]" };

function Step({ title, tone, status, children }: { title: string; tone: Tone; status: string; children: React.ReactNode }) {
  return (
    <li className="relative pb-7 pl-7 last:pb-0" data-testid="timeline-step">
      <span className="absolute left-[4.5px] top-3 h-full w-px bg-border" aria-hidden />
      <span className={`absolute left-0 top-1.5 size-2.5 rounded-full ring-4 ring-card ${DOT[tone]}`} aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold text-strong">{title}</h3>
        <Badge tone={tone}>{status}</Badge>
      </div>
      <div className="mt-2 space-y-1">{children}</div>
    </li>
  );
}

const boundaryTone = (b: string | null | undefined): Tone =>
  b === "APPCONTAINER" || b === "LINUX_SANDBOX" ? "good" : b === "UNKNOWN" || !b ? "warn" : "bad";
const triTone = (v: string | null | undefined): Tone =>
  v === "PASS" || v === "CURRENT" ? "good" : v === "FAIL" || v === "STALE" ? "bad" : "warn";
const note = "text-xs leading-5 text-subtle";

export function Timeline({ result }: { result: VerificationResult }) {
  const c = result.claims!;
  const d = c.diff_coverage;
  const boundaries = new Map((c.launch_boundaries ?? []).map((b) => [b.run_id, b]));
  const launches = c.launch_records.length;
  return (
    <ol className="py-1">
      <Step title="Change opened" tone="neutral" status={c.lifecycle_state}>
        <Row label="Change ID"><Hash value={c.change_id} full /></Row>
        <Row label="Revision">{c.change_revision}</Row>
        <Row label="Risk level">{c.risk_level}</Row>
        <Row label="Change contract"><Hash value={c.contract_digest} /></Row>
      </Step>

      <Step title={`Agent ran (${launches} launch${launches === 1 ? "" : "es"})`} tone={boundaryTone(c.execution_boundary)} status={c.execution_boundary}>
        {c.launch_records.map((launch) => {
          const b = boundaries.get(launch.run_id);
          return (
            <Row key={launch.run_id} label={`Run ${launch.run_id.slice(0, 8)}`}>
              <span className="inline-flex flex-wrap items-center gap-2">
                {launch.status} <Badge tone={boundaryTone(b?.boundary)}>{b?.boundary ?? "UNKNOWN"}</Badge> record <Hash value={launch.record_digest} />
              </span>
            </Row>
          );
        })}
        <p className={note}>The overall boundary is the weakest launch. Agent output is never exported, only a digest of its record.</p>
      </Step>

      <Step title={`Journal: ${c.journal_event_count} hash-chained events`} tone={triTone(c.journal_integrity)} status={c.journal_integrity}>
        <Row label="Head"><Hash value={c.journal_head} /></Row>
        {result.journal && result.journal.length > 0 && (
          <details>
            <summary className="cursor-pointer text-[13px] text-muted-foreground hover:text-strong">Show chain links</summary>
            <ol className="mt-2 space-y-0.5 font-mono text-xs text-subtle">
              {result.journal.map((link) => (
                <li key={link.seq}>#{link.seq} {link.event_hash.slice(0, 16)}… ← {link.prev_event_hash?.slice(0, 16) ?? "start"}</li>
              ))}
            </ol>
          </details>
        )}
      </Step>

      <Step title="Checks" tone={d.checks_passed ? "good" : d.checks_passed === false ? "bad" : "warn"}
            status={d.checks_passed ? "PASSED" : d.checks_passed === false ? "FAILED" : "UNKNOWN"}>
        <Row label="Confined checks"><Badge tone={triTone(c.confined_checks)}>{c.confined_checks ?? "UNKNOWN"}</Badge></Row>
        {(c.check_runs ?? []).map((run) => (
          <Row key={run.check_run_id} label={`Check ${run.check_run_id.slice(0, 8)}`}>
            <Badge tone={boundaryTone(run.boundary)}>{run.boundary ?? "UNESTABLISHED"}</Badge>
          </Row>
        ))}
      </Step>

      <Step title="Did tests execute the changed lines?" tone={triTone(d.diff_exercised)} status={d.diff_exercised}>
        <Row label="Executed / changed">
          {d.executed_changed_lines ?? "?"} / {d.changed_executable_lines ?? "?"} lines{d.measured_percent_text ? ` (${d.measured_percent_text})` : ""}
        </Row>
        <Row label="Freshness"><Badge tone={triTone(d.freshness)}>{d.freshness}</Badge></Row>
        <Row label="Measured in">{d.collection_boundary}</Row>
        <p className={note}>Caveat from the Passport: {d.caveat}</p>
      </Step>

      <Step title={`Policy${c.policy_preset_name ? `: ${c.policy_preset_name} ${c.policy_preset_version ?? ""}` : ""}`}
            tone={c.policy_decision === "ALLOW" ? "good" : "bad"} status={c.policy_decision ?? "UNSELECTED"}>
        {(c.policy_denials ?? []).length > 0 ? (
          <ul className="list-disc pl-5 text-[13px] text-danger">{c.policy_denials!.map((x) => <li key={x}>{x}</li>)}</ul>
        ) : <p className="text-[13px] text-muted-foreground">No denials.</p>}
      </Step>

      <Step title="Passport signed" tone={result.signatureValid ? "good" : "bad"} status={result.signerProvider ?? "?"}>
        <Row label="Issued">{new Date(c.issued_at).toUTCString()}</Row>
        <Row label="Signer">{result.signerIdentity}</Row>
        <Row label="Fingerprint"><code className="break-all text-xs">{result.signerFingerprint}</code></Row>
        <Row label="Payload SHA-256"><Hash value={result.payloadSha256} full /></Row>
        {c.limitations.length > 0 && (
          <Row label="Stated limitations"><ul className="list-disc pl-5">{c.limitations.map((x) => <li key={x}>{x}</li>)}</ul></Row>
        )}
      </Step>
    </ol>
  );
}
