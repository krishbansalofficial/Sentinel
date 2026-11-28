import type { Verdict } from "@/lib/verify";

export type Tone = "good" | "bad" | "warn" | "neutral";

const TONES: Record<Tone, string> = {
  good: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  bad: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  warn: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  neutral: "bg-slate-500/15 text-slate-300 ring-slate-500/30",
};

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ${TONES[tone]}`}>{children}</span>;
}

export const verdictTone = (v: Verdict): Tone => (v === "VALID" ? "good" : v === "INVALID" ? "bad" : "warn");

export function VerdictBanner({ verdict, reason }: { verdict: Verdict; reason: string }) {
  const tone = verdictTone(verdict);
  const ring = tone === "good" ? "border-emerald-500/40" : tone === "bad" ? "border-rose-500/40" : "border-amber-500/40";
  return (
    <div className={`rounded-lg border ${ring} bg-slate-900 p-4`} data-testid="verdict">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={tone}>{verdict}</Badge>
        <span className="text-sm text-slate-300">{reason}</span>
      </div>
    </div>
  );
}

export function Hash({ value, full = false }: { value: string | null | undefined; full?: boolean }) {
  if (!value) return <span className="text-slate-500">none</span>;
  return <code className="font-mono text-xs text-slate-400 break-all" title={value}>{full ? value : `${value.slice(0, 12)}…`}</code>;
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="w-40 shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}
