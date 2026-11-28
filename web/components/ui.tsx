// Primitives mirroring the desktop app's components/product.tsx and ui/button.tsx.
import type { Verdict } from "@/lib/verify";

export type Tone = "good" | "bad" | "warn" | "neutral";

const DOT: Record<Tone, string> = { good: "bg-ok", bad: "bg-danger", warn: "bg-warn", neutral: "bg-[var(--status-muted)]" };

/** Pill with a coloured dot, as the desktop's StatusLabel. */
export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--status-muted-bg)] px-2 text-xs text-foreground">
      <span className={`size-1.5 rounded-full ${DOT[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export const button = {
  primary: "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:translate-y-px",
  outline: "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-card px-3 text-[13px] font-medium transition-colors hover:bg-accent hover:text-accent-foreground active:translate-y-px",
};

export const verdictTone = (v: Verdict): Tone => (v === "VALID" ? "good" : v === "INVALID" ? "bad" : "warn");

const NOTICE: Record<Tone, string> = {
  good: "bg-[var(--status-ok-bg)] text-foreground",
  bad: "bg-[var(--status-error-bg)] text-foreground",
  warn: "bg-[var(--status-warn-bg)] text-[var(--status-warn-ink)]",
  neutral: "bg-[var(--status-muted-bg)] text-foreground",
};
const TITLE: Record<Verdict, string> = {
  VALID: "Verified",
  INDETERMINATE: "Intact, signer not confirmed",
  INVALID: "Not a valid Passport",
};

/** The desktop's Notice, carrying the verdict word so it stays machine-checkable. */
export function VerdictBanner({ verdict, reason }: { verdict: Verdict; reason: string }) {
  const tone = verdictTone(verdict);
  return (
    <div className={`flex items-start gap-3 rounded-lg px-4 py-3 text-sm ${NOTICE[tone]}`} data-testid="verdict" role="status">
      <Badge tone={tone}>{verdict}</Badge>
      <div className="min-w-0">
        <p className="font-medium text-strong">{TITLE[verdict]}</p>
        <p className="mt-0.5 leading-5">{reason}</p>
      </div>
    </div>
  );
}

export function PageHeader({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <header className="min-w-0">
      <h1 className="text-2xl font-semibold leading-tight tracking-[-0.01em] text-strong">{title}</h1>
      {description ? <div className="mt-1 max-w-[70ch] text-sm leading-5 text-muted-foreground">{description}</div> : null}
    </header>
  );
}

/** A flat, bordered panel with an optional header row. */
export function Section({ title, description, action, children, flush = false }: {
  title?: string; description?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; flush?: boolean;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border bg-card">
      {title ? (
        <header className="flex min-h-[3.25rem] items-center justify-between gap-4 border-b px-5 py-2.5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-snug text-strong">{title}</h2>
            {description ? <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{description}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      <div className={flush ? "" : "px-5 py-4"}>{children}</div>
    </section>
  );
}

export function Hash({ value, full = false }: { value: string | null | undefined; full?: boolean }) {
  if (!value) return <span className="text-subtle">none</span>;
  return <code className="break-all text-xs text-muted-foreground" title={value}>{full ? value : `${value.slice(0, 12)}…`}</code>;
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
      <span className="w-40 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-foreground">{children}</span>
    </div>
  );
}

/** The Sentinel mark from the desktop app: a shield with a watchful eye. */
export function SentinelMark({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <path d="M16 3 5.5 7v8.2c0 6.4 4.3 11.3 10.5 13.8 6.2-2.5 10.5-7.4 10.5-13.8V7L16 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M9.5 16.2C11.2 13.4 13.4 12 16 12s4.8 1.4 6.5 4.2C20.8 19 18.6 20.4 16 20.4s-4.8-1.4-6.5-4.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="16.2" r="2.2" fill="var(--primary)" />
    </svg>
  );
}
