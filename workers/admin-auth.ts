/**
 * Admin session tokens for Cloudflare Workers (no durable session store).
 * v2: time-bound HMAC tokens (random nonce + expiry).
 * v1: legacy SHA-256(password) still accepted until cookie max-age elapses.
 */

export const ADMIN_COOKIE = 'stuti_admin';
/** Session lifetime for newly issued cookies (7 days). */
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SESSION_TTL_MS = ADMIN_COOKIE_MAX_AGE * 1000;
const MAX_JSON_BYTES = 256_000;
const MAX_PUBLISH_JSON_BYTES = 1_500_000;

function bytesToHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToHex(buf);
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(sig);
}

/** Constant-time string compare for equal-length hex/token strings. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Legacy deterministic token (v1). Kept for existing cookies only. */
export async function legacyAdminSessionToken(password: string): Promise<string> {
  return sha256Hex(`stuti-admin-v1|${password}`);
}

/** Mint a time-bound HMAC session token. */
export async function mintAdminSessionToken(password: string, now = Date.now()): Promise<string> {
  const exp = now + SESSION_TTL_MS;
  const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const payload = `v2|${exp}|${nonce}`;
  const mac = await hmacSha256Hex(`stuti-admin-hmac-v2|${password}`, payload);
  return `v2.${exp}.${nonce}.${mac}`;
}

export async function verifyAdminSessionToken(
  password: string,
  token: string,
  now = Date.now(),
): Promise<boolean> {
  if (!token || !password) return false;

  if (token.startsWith('v2.')) {
    const parts = token.split('.');
    if (parts.length !== 4) return false;
    const [, expStr, nonce, mac] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < now) return false;
    if (!nonce || !/^[0-9a-f]+$/i.test(nonce)) return false;
    if (!mac || !/^[0-9a-f]{64}$/i.test(mac)) return false;
    const payload = `v2|${exp}|${nonce}`;
    const expected = await hmacSha256Hex(`stuti-admin-hmac-v2|${password}`, payload);
    return timingSafeEqual(expected, mac.toLowerCase());
  }

  // Legacy v1: SHA-256 of password — accept until those cookies expire/logout.
  const legacy = await legacyAdminSessionToken(password);
  return timingSafeEqual(legacy, token);
}

export function adminCookieHeader(token: string, clear = false): string {
  if (clear) {
    return `${ADMIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  }
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${ADMIN_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}

export function parseCookie(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

/** Same-origin (or configured APP_ORIGIN) check for cookie-setting / mutating admin routes. */
export function isAllowedAdminOrigin(request: Request, appOrigin: string): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) {
    // Same-origin navigations / some clients omit Origin; require Sec-Fetch-Site when present.
    const site = request.headers.get('Sec-Fetch-Site');
    if (!site || site === 'same-origin' || site === 'none') return true;
    return false;
  }
  try {
    const allowed = new URL(appOrigin).origin;
    return origin === allowed;
  } catch {
    return false;
  }
}

export async function readJsonLimited<T>(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; value: T } | { ok: false; error: 'too_large' | 'bad_json' }> {
  const len = request.headers.get('content-length');
  if (len && Number(len) > maxBytes) return { ok: false, error: 'too_large' };
  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes) return { ok: false, error: 'too_large' };
  try {
    const text = new TextDecoder().decode(buf);
    return { ok: true, value: JSON.parse(text) as T };
  } catch {
    return { ok: false, error: 'bad_json' };
  }
}

export const BODY_LIMITS = {
  default: MAX_JSON_BYTES,
  publish: MAX_PUBLISH_JSON_BYTES,
  login: 4_096,
} as const;
