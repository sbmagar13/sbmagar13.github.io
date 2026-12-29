// UTF-8 safe base64 in both directions, standard and URL-safe alphabets.
// Errors come back as values; nothing here throws.

export type DecodeResult = { ok: true; text: string; bytes: number } | { ok: false; error: string };

export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function bytesToBinary(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

export function encodeBase64(text: string, urlSafe = false): string {
  const b64 = btoa(bytesToBinary(utf8Bytes(text)));
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

// Accepts either alphabet, with or without padding, and ignores whitespace.
export function decodeBase64(text: string): DecodeResult {
  const compact = text.replace(/\s+/g, '');
  if (!compact) return { ok: true, text: '', bytes: 0 };

  const normalised = compact.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const bad = normalised.match(/[^A-Za-z0-9+/]/);
  if (bad) {
    const at = normalised.indexOf(bad[0]) + 1;
    return { ok: false, error: `Character "${bad[0]}" at position ${at} is not base64.` };
  }
  if (normalised.length % 4 === 1) {
    return { ok: false, error: `${normalised.length} characters is not a valid base64 length (one too many or one too few).` };
  }
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);

  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    return { ok: false, error: 'That is not valid base64.' };
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, text: decoded, bytes: bytes.length };
  } catch {
    return {
      ok: false,
      error: `Decoded ${bytes.length} bytes, but they are not valid UTF-8 text. This is probably binary data.`,
    };
  }
}

// base64url without padding, as used by JWTs.
export function decodeBase64Url(text: string): DecodeResult {
  return decodeBase64(text);
}

// Does the plain text look like something that was never meant to be
// "encoded" for safety? Base64 is not encryption, and it is worth saying.
export function looksSecret(text: string): boolean {
  return /\b(password|passwd|secret|api[_-]?key|private[_-]?key|access[_-]?token|bearer)\b/i.test(text);
}
