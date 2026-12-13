// Web Crypto only: this module runs both in Edge middleware and in Node.
export const SESSION_COOKIE = "admin_session";
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const FUTURE_SKEW_MS = 60 * 1000;

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(message: string, secret: string): Promise<Uint8Array> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return new Uint8Array(sig);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signSession(issuedAt: number, secret: string): Promise<string> {
  const sig = await hmac(String(issuedAt), secret);
  return `${issuedAt}.${toHex(sig)}`;
}

export async function verifySession(
  token: string | undefined,
  secret: string,
  now: number,
): Promise<boolean> {
  if (!token || !secret) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const issuedAtStr = token.slice(0, dot);
  if (!/^\d+$/.test(issuedAtStr)) return false;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isSafeInteger(issuedAt)) return false;

  const expected = encoder.encode(await signSession(issuedAt, secret));
  const actual = encoder.encode(token);
  if (!constantTimeEqual(expected, actual)) return false;

  if (now - issuedAt > SESSION_MAX_AGE_MS) return false;
  if (issuedAt - now > FUTURE_SKEW_MS) return false;
  return true;
}

export async function checkPassword(input: string, expected: string): Promise<boolean> {
  // Fixed key: only used to hash both strings to equal length before comparing.
  const [a, b] = await Promise.all([hmac(input, "password-compare"), hmac(expected, "password-compare")]);
  return constantTimeEqual(a, b);
}
