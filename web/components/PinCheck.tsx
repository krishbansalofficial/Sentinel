"use client";

import { useState } from "react";
import { normalizeFingerprint } from "@/lib/verify";
import { VerdictBanner } from "./ui";

/** The reader decides trust: VALID only when the signer is the key *they* expect. */
export function PinCheck({ signer }: { signer: string }) {
  const [pin, setPin] = useState("");
  let verdict: "VALID" | "INDETERMINATE" = "INDETERMINATE";
  let reason = "Signature is intact. Enter the signer fingerprint you expect to decide whether to trust it.";
  if (pin.trim()) {
    try {
      const match = normalizeFingerprint(pin) === signer;
      verdict = match ? "VALID" : "INDETERMINATE";
      reason = match ? "Signature and your pinned key match." : "Signer does not match the key you entered.";
    } catch {
      reason = "That is not a valid fingerprint.";
    }
  }
  return (
    <div className="space-y-2">
      <VerdictBanner verdict={verdict} reason={reason} />
      <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Expected signer fingerprint"
             aria-label="Expected signer fingerprint"
             className="h-8 w-full rounded-md border border-input bg-card px-3 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40" />
    </div>
  );
}
