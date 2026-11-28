// RFC 8785 JCS for Sentinel's integer/string-only JSON profile (backend/app/passport/jcs.py).

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function render(value: Json): string {
  if (value === null || typeof value === "boolean") return String(value);
  if (typeof value === "string") {
    if (!value.isWellFormed()) throw new Error("Unpaired Unicode surrogate is not valid JCS");
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("Passport JCS profile allows only exact integers");
    return String(value);
  }
  if (Array.isArray(value)) return "[" + value.map(render).join(",") + "]";
  // Default sort compares UTF-16 code units, which is what JCS requires.
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => render(k) + ":" + render(value[k])).join(",") + "}";
}

export function canonicalize(value: Json): string {
  return render(value);
}

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Parse bytes and require that they already are the canonical form (rejects BOM,
 *  whitespace, duplicate keys, floats and escapes JCS would not produce). */
export function parseCanonical(raw: Uint8Array): Json {
  let text: string;
  let parsed: Json;
  try {
    text = utf8.decode(raw);
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Malformed JCS JSON");
  }
  if (canonicalize(parsed) !== text) throw new Error("JSON is not JCS canonical");
  return parsed;
}
