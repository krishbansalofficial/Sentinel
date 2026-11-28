import { persistent, saveShared, toShared } from "@/lib/share";
import { verifyBundle } from "@/lib/verify";

// Vercel caps function request bodies at 4.5 MB; real Passports are a few KB.
const MAX_UPLOAD = 4 * 1024 * 1024;

/** Read at most `limit` bytes from the body, without trusting Content-Length. */
async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

/** POST the raw .sentinel bytes. The server re-verifies them, so a shared link never reflects
 *  a client's word, and stores only summary metadata (no code, diff, journal or bundle). */
export async function POST(request: Request) {
  const bytes = await readCapped(request, MAX_UPLOAD);
  if (!bytes) return Response.json({ error: "Bundle is too large to share." }, { status: 413 });
  const result = await verifyBundle(bytes);
  if (!result.signatureValid) return Response.json({ error: result.reason }, { status: 422 });
  const record = toShared(result);
  await saveShared(record);
  return Response.json({ path: `/v/${record.payloadSha256}`, persistent });
}
