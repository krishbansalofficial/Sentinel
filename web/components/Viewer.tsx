"use client";

import { useState } from "react";
import samples from "@/public/samples/samples.json";
import { verifyBundle, type VerificationResult } from "@/lib/verify";
import { Timeline } from "./Timeline";
import { VerdictBanner } from "./ui";

interface Loaded { name: string; bytes: Uint8Array; result: VerificationResult }

export function Viewer() {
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

  async function createLink() {
    if (!loaded) return;
    const query = pin.trim() ? `?pin=${encodeURIComponent(pin.trim())}` : "";
    const response = await fetch(`/api/share${query}`, { method: "POST", body: loaded.bytes as BodyInit });
    const body = await response.json();
    setShare(response.ok ? { url: new URL(body.path, location.origin).href, persistent: body.persistent } : { error: body.error });
  }

  return (
    <div className="space-y-6">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void onFile(e.dataTransfer.files[0]); }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition
          ${dragging ? "border-sky-400 bg-sky-500/5" : "border-slate-700 hover:border-slate-500"}`}
      >
        <span className="text-slate-200">Drop a <code className="font-mono">.sentinel</code> Passport here, or click to choose one</span>
        <span className="mt-1 text-xs text-slate-500">The file is read and verified on this page. It is not uploaded.</span>
        <input type="file" accept=".sentinel,application/zip" className="sr-only" data-testid="file-input"
               onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-400">Try a sample:</span>
        {samples.samples.map((s) => (
          <button key={s.file} onClick={() => void trySample(s.file)}
                  className="rounded-md bg-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700">
            {s.title}
          </button>
        ))}
        <span className="text-xs text-slate-500">Synthetic Changes signed by a published demo key.</span>
      </div>

      <div>
        <label className="text-sm text-slate-400" htmlFor="pin">Expected signer fingerprint (optional)</label>
        <div className="mt-1 flex gap-2">
          <input id="pin" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="XXXXXXXX-XXXXXXXX-…"
                 className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs" />
          {loaded && (
            <button onClick={() => void load(loaded.name, loaded.bytes, pin)}
                    className="whitespace-nowrap rounded-md bg-slate-800 px-3 text-sm hover:bg-slate-700">Re-check</button>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          A valid signature proves the bundle is unchanged since signing. VALID also needs the signer to be a key you expect, the same rule as <code>sentinel verify --fingerprint</code>.
        </p>
      </div>

      {loaded && (
        <section>
          <h2 className="mb-2 text-sm text-slate-400">{loaded.name}</h2>
          <VerdictBanner verdict={loaded.result.verdict} reason={loaded.result.reason} />
          {loaded.result.signatureValid && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button onClick={() => void createLink()} className="rounded-md bg-sky-600 px-3 py-1.5 text-sm text-white hover:bg-sky-500">
                Create shareable link
              </button>
              {share?.url && (
                <a href={share.url} className="font-mono text-xs text-sky-300 underline break-all" data-testid="share-link">{share.url}</a>
              )}
              {share?.error && <span className="text-sm text-rose-300">{share.error}</span>}
              {share?.url && !share.persistent && <span className="text-xs text-amber-300">(temporary: no store configured)</span>}
            </div>
          )}
          {loaded.result.claims && <Timeline result={loaded.result} />}
        </section>
      )}
    </div>
  );
}
