"use client";

import { useEffect, useState } from "react";
import samples from "@/public/samples/samples.json";
import { verifyBundle, type VerificationResult } from "@/lib/verify";
import { Timeline } from "./Timeline";
import { Section, VerdictBanner, button } from "./ui";

interface Loaded { name: string; bytes: Uint8Array; result: VerificationResult }

export function Viewer({ sample }: { sample?: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [pin, setPin] = useState("");
  const [dragging, setDragging] = useState(false);
  const [share, setShare] = useState<{ url?: string; error?: string; persistent?: boolean } | null>(null);

  async function load(name: string, bytes: Uint8Array, usePin: string) {
    setShare(null);
    setLoaded({ name, bytes, result: await verifyBundle(bytes, usePin.trim() || undefined) });
  }

  async function onFile(file: File | undefined) {
    if (file) await load(file.name, new Uint8Array(await file.arrayBuffer()), pin);
  }

  async function trySample(file: string) {
    const bytes = new Uint8Array(await (await fetch(`/samples/${file}`)).arrayBuffer());
    setPin(samples.signer_fingerprint); // samples are signed by the published demo key
    await load(file, bytes, samples.signer_fingerprint);
  }

  // Sidebar links open a sample through ?sample=; only the listed files are fetched.
  useEffect(() => {
    if (sample && samples.samples.some((s) => s.file === sample)) void trySample(sample);
  }, [sample]); // eslint-disable-line react-hooks/exhaustive-deps

  async function createLink() {
    if (!loaded) return;
    const response = await fetch("/api/share", { method: "POST", body: loaded.bytes as BodyInit });
    const body = await response.json();
    setShare(response.ok ? { url: new URL(body.path, location.origin).href, persistent: body.persistent } : { error: body.error });
  }

  return (
    <>
      <Section title="Open a Passport" description="The file is read and verified on this page. It is not uploaded.">
        <div className="space-y-4">
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); void onFile(e.dataTransfer.files[0]); }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors
              ${dragging ? "border-primary bg-[var(--primary-tint)]" : "border-input hover:bg-accent"}`}
          >
            <span className="text-sm font-medium text-strong">Drop a <code>.sentinel</code> file here</span>
            <span className="mt-1 text-[13px] text-muted-foreground">or click to choose one</span>
            <input type="file" accept=".sentinel,application/zip" className="sr-only" data-testid="file-input"
                   onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">Try a sample:</span>
            {samples.samples.map((s) => (
              <button key={s.file} onClick={() => void trySample(s.file)} className={button.outline}>{s.title}</button>
            ))}
          </div>
          <p className="text-xs text-subtle">Samples are synthetic Changes signed by a published demo key.</p>

          <div>
            <label className="text-[13px] font-medium text-strong" htmlFor="pin">Expected signer fingerprint</label>
            <div className="mt-1.5 flex gap-2">
              <input id="pin" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="XXXXXXXX-XXXXXXXX-…"
                     className="h-8 w-full rounded-md border border-input bg-card px-3 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40" />
              {loaded && <button onClick={() => void load(loaded.name, loaded.bytes, pin)} className={button.outline}>Re-check</button>}
            </div>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              Optional. A valid signature proves the bundle is unchanged since signing. VALID also needs the signer to be a key you
              expect, the same rule as <code>sentinel verify --fingerprint</code>.
            </p>
          </div>
        </div>
      </Section>

      {loaded && (
        <>
          <VerdictBanner verdict={loaded.result.verdict} reason={loaded.result.reason} />
          {loaded.result.signatureValid && (
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => void createLink()} className={button.primary}>Create shareable link</button>
              {share?.url && <a href={share.url} className="break-all font-mono text-xs text-primary underline" data-testid="share-link">{share.url}</a>}
              {share?.error && <span className="text-[13px] text-danger">{share.error}</span>}
              {share?.url && !share.persistent && <span className="text-xs text-warn">(temporary: no store configured)</span>}
            </div>
          )}
          {loaded.result.claims && (
            <Section title="Timeline" description={`${loaded.name} · stages of the Change in order (a Passport carries no per-event timestamps)`}>
              <Timeline result={loaded.result} />
            </Section>
          )}
        </>
      )}
    </>
  );
}
