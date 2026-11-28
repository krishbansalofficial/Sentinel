// Strict reader for the one ZIP layout Sentinel exports (backend/app/passport/format.py):
// STORED members, no ZIP64, no extra fields or comments, members back to back from byte 0.
// Anything else is refused rather than interpreted.

export const MAX_BUNDLE_BYTES = 8 * 1024 * 1024;
export const MAX_MEMBER_BYTES = 2 * 1024 * 1024;
const MAX_ENTRIES = 7;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const utf8 = new TextDecoder("utf-8", { fatal: true });

function unsafeName(name: string): boolean {
  return (!name || name.length > 256 || name.startsWith("/") || /[\\:\0]/.test(name) ||
    name.endsWith("/") || name.split("/").some((s) => s === "" || s === "." || s === ".."));
}

/** Return members in archive order, or throw an Error naming the first violation. */
export function readStoredZip(raw: Uint8Array): Map<string, Uint8Array> {
  if (raw.length > MAX_BUNDLE_BYTES) throw new Error("Bundle is oversized");
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const end = raw.length - 22;
  if (raw.length < 22 || view.getUint32(0, true) !== 0x04034b50 ||
      view.getUint32(end, true) !== 0x06054b50 || view.getUint16(end + 20, true) !== 0) {
    throw new Error("ZIP has a prefix, trailer or archive comment");
  }
  if (view.getUint32(end + 4, true) !== 0) throw new Error("ZIP central directory counts or disk mismatch");
  const count = view.getUint16(end + 10, true);
  if (count !== view.getUint16(end + 8, true)) throw new Error("ZIP central directory counts or disk mismatch");
  const dirSize = view.getUint32(end + 12, true);
  const dirOffset = view.getUint32(end + 16, true);
  if (dirOffset + dirSize !== end) throw new Error("ZIP central directory has an unexpected boundary");
  if (count > MAX_ENTRIES) throw new Error("Too many ZIP entries");

  const members = new Map<string, Uint8Array>();
  const seen = new Set<string>();
  let cursor = dirOffset;
  let local = 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Malformed central directory");
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true);
    const csize = view.getUint32(cursor + 20, true);
    const size = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const mode = (view.getUint32(cursor + 38, true) >>> 16) & 0o170000;
    const offset = view.getUint32(cursor + 42, true);
    const name = utf8.decode(raw.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (unsafeName(name)) throw new Error("Unsafe ZIP member path");
    const folded = name.normalize("NFC").toLowerCase();
    if (seen.has(folded)) throw new Error("Duplicate normalized ZIP member");
    seen.add(folded);
    if (flags & 1) throw new Error("Encrypted ZIP member");
    if (flags & ~0x800) throw new Error("Unexpected ZIP flags");
    if (method !== 0) throw new Error("Unsupported ZIP compression");
    if (mode !== 0 && mode !== 0o100000) throw new Error("Non-file ZIP member");
    if (extraLen || commentLen) throw new Error("Unexpected ZIP member metadata");
    if (size !== csize || size > MAX_MEMBER_BYTES) throw new Error("Oversized ZIP member");
    total += size;
    if (total > MAX_BUNDLE_BYTES) throw new Error("Oversized ZIP contents");

    // The local header must sit exactly where the previous member ended and agree field by field.
    if (offset !== local || offset + 30 > dirOffset || view.getUint32(offset, true) !== 0x04034b50) {
      throw new Error("ZIP has hidden data between members");
    }
    if (view.getUint16(offset + 6, true) !== flags || view.getUint16(offset + 8, true) !== method ||
        view.getUint32(offset + 14, true) !== crc || view.getUint32(offset + 18, true) !== csize ||
        view.getUint32(offset + 22, true) !== size || view.getUint16(offset + 26, true) !== nameLen ||
        view.getUint16(offset + 28, true) !== 0) {
      throw new Error("Local ZIP header differs from central directory");
    }
    const localName = raw.subarray(offset + 30, offset + 30 + nameLen);
    if (utf8.decode(localName) !== name) throw new Error("Local ZIP name differs from central directory");
    const start = offset + 30 + nameLen;
    if (start + size > dirOffset) throw new Error("ZIP member overlaps central directory");
    const body = raw.subarray(start, start + size);
    if (crc32(body) !== crc) throw new Error(`Bad CRC-32 for ${name}`);
    members.set(name, body);
    local = start + size;
  }
  if (cursor !== end) throw new Error("ZIP central directory has an unexpected boundary");
  if (local !== dirOffset) throw new Error("ZIP has hidden data before central directory");
  return members;
}
