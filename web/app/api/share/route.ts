import { persistent, saveShared, toShared } from "@/lib/share";
import { verifyBundle } from "@/lib/verify";

// Vercel caps function request bodies at 4.5 MB; real Passports are a few KB.
const MAX_UPLOAD = 4 * 1024 * 1024;

/** POST the raw .sentinel bytes (optional ?pin=FINGERPRINT). The server re-verifies them, so a
 *  shared link never reflects a client's word, and stores only the summary metadata. */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_UPLOAD) return Response.json({ error: "Bundle is too large to share." }, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_UPLOAD) return Response.json({ error: "Bundle is too large to share." }, { status: 413 });
  const pin = new URL(request.url).searchParams.get("pin") ?? undefined;
  const result = await verifyBundle(bytes, pin);
  if (!result.signatureValid) return Response.json({ error: result.reason }, { status: 422 });
  const record = toShared(result);
  await saveShared(record);
  return Response.json({ path: `/v/${record.payloadSha256}`, persistent, verdict: record.verdict });
}
