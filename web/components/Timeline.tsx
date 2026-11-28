import type { VerificationResult } from "@/lib/verify";
import { Badge, Hash, Row, type Tone } from "./ui";

// A Passport has no per-event timestamps; steps are the stages of a Change in order.
function Step({ title, tone, status, children }: { title: string; tone: Tone; status: string; children: React.ReactNode }) {
  const dot = { good: "bg-emerald-400", bad: "bg-rose-400", warn: "bg-amber-400", neutral: "bg-slate-500" }[tone];
  return (
    <li className="relative pl-8 pb-8 last:pb-0" data-testid="timeline-step">
      <span className="absolute left-[7px] top-2 h-full w-px bg-slate-800" aria-hidden />
      <span className={`absolute left-0 top-1 h-4 w-4 rounded-full ring-4 ring-slate-950 ${dot}`} aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium text-slate-100">{title}</h3>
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

export function Timeline({ result }: { result: VerificationResult }) {
  const c = result.claims!;
  const d = c.diff_coverage;
  const boundaries = new Map((c.launch_boundaries ?? []).map((b) => [b.run_id, b]));
  const launches = c.launch_records.length;
  return (
    <ol className="mt-6">
      <Step title="Change opened" tone="neutral" status={c.lifecycle_state}>
        <Row label="Change ID"><Hash value={c.change_id} full /></Row>
        <Row label="Revision">{c.change_revision}</Row>
        <Row label="Risk level">{c.risk_level}</Row>
        <Row label="Change contract"><Hash value={c.contract_digest} /></Row>
      </Step>

      <Step title={`Agent ran (${launches} launch${launches === 1 ? "" : "es"})`}
            tone={boundaryTone(c.execution_boundary)} status={c.execution_boundary}>
        {c.launch_records.map((launch) => {
          const b = boundaries.get(launch.run_id);
          return (
            <Row key={launch.run_id} label={`Run ${launch.run_id.slice(0, 8)}`}>
              {launch.status} · <Badge tone={boundaryTone(b?.boundary)}>{b?.boundary ?? "UNKNOWN"}</Badge> · record{" "}
              <Hash value={launch.record_digest} />
            </Row>
          );
        })}
        <p className="text-xs text-slate-500">The overall boundary is the weakest launch. Agent output is never exported, only a digest of its record.</p>
      </Step>

      <Step title={`Journal: ${c.journal_event_count} hash-chained events`} tone={triTone(c.journal_integrity)} status={c.journal_integrity}>
        <Row label="Head"><Hash value={c.journal_head} /></Row>
        {result.journal && result.journal.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-slate-400 hover:text-slate-200">Show chain links</summary>
            <ol className="mt-2 space-y-0.5 font-mono text-xs text-slate-500">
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
          {d.executed_changed_lines ?? "?"} / {d.changed_executable_lines ?? "?"} lines
          {d.measured_percent_text ? ` (${d.measured_percent_text})` : ""}
        </Row>
        <Row label="Freshness"><Badge tone={triTone(d.freshness)}>{d.freshness}</Badge></Row>
        <Row label="Measured in">{d.collection_boundary}</Row>
        <p className="text-xs text-slate-500">Caveat from the Passport: {d.caveat}</p>
      </Step>

      <Step title={`Policy${c.policy_preset_name ? `: ${c.policy_preset_name} ${c.policy_preset_version ?? ""}` : ""}`}
            tone={c.policy_decision === "ALLOW" ? "good" : "bad"} status={c.policy_decision ?? "UNSELECTED"}>
        {(c.policy_denials ?? []).length > 0 ? (
          <ul className="list-disc pl-5 text-sm text-rose-200">{c.policy_denials!.map((x) => <li key={x}>{x}</li>)}</ul>
        ) : <p className="text-sm text-slate-400">No denials.</p>}
      </Step>

      <Step title="Passport signed" tone={result.signatureValid ? "good" : "bad"} status={result.signerProvider ?? "?"}>
        <Row label="Issued">{new Date(c.issued_at).toUTCString()}</Row>
        <Row label="Signer">{result.signerIdentity}</Row>
        <Row label="Fingerprint"><code className="font-mono text-xs break-all">{result.signerFingerprint}</code></Row>
        <Row label="Payload SHA-256"><Hash value={result.payloadSha256} full /></Row>
        {c.limitations.length > 0 && (
          <Row label="Stated limitations"><ul className="list-disc pl-5">{c.limitations.map((x) => <li key={x}>{x}</li>)}</ul></Row>
        )}
      </Step>
    </ol>
  );
}
