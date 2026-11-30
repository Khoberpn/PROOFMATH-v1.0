/**
 * RFC 8785 JSON Canonicalization Scheme (JCS) + Web Crypto SHA-256 integrity helpers.
 * Never falls back to an improvised hash if Web Crypto is unavailable.
 */

export function isWebCryptoAvailable(): boolean {
  return (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.subtle !== 'undefined' &&
    typeof globalThis.crypto.subtle.digest === 'function'
  );
}

export function canonicalizeJCS(value: unknown): string {
  if (value === null) {
    return 'null';
  }
  const t = typeof value;
  if (t === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (t === 'number') {
    if (!Number.isFinite(value as number)) {
      throw new Error('RFC 8785 JCS / PROOFMATH records cannot contain NaN or Infinity.');
    }
    const num = Object.is(value, -0) ? 0 : (value as number);
    return num.toString();
  }
  if (t === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let i = 0; i < value.length; i++) {
      const el = value[i];
      if (el === undefined || typeof el === 'function' || typeof el === 'symbol') {
        parts.push('null');
      } else {
        parts.push(canonicalizeJCS(el));
      }
    }
    return '[' + parts.join(',') + ']';
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const entries: string[] = [];
    for (const key of keys) {
      const prop = obj[key];
      if (prop === undefined || typeof prop === 'function' || typeof prop === 'symbol') {
        continue;
      }
      entries.push(JSON.stringify(key) + ':' + canonicalizeJCS(prop));
    }
    return '{' + entries.join(',') + '}';
  }
  throw new Error(`Unsupported value type in JCS canonicalization: ${t}`);
}

export async function sha256Hex(canonicalJson: string): Promise<string> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Web Crypto API (crypto.subtle.digest) is unavailable in this context. Integrity hashing requires HTTPS or localhost.'
    );
  }
  const encoder = new TextEncoder();
  const data = encoder.encode(canonicalJson);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}
