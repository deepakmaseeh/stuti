/**
 * Optional D1 short-link share handlers.
 * Production stays disabled unless SHARE_D1_ENABLED=true AND a D1 binding exists.
 * Never stores full workspaces — only an explicitly posted share snapshot.
 */

/** Local stub — avoids requiring @cloudflare/workers-types in app check. */
export type ShareD1Database = {
  prepare: (query: string) => {
    bind: (...args: unknown[]) => {
      run: () => Promise<unknown>;
      first: <T>() => Promise<T | null>;
    };
  };
};

export type ShareEnv = {
  SHARE_DB?: ShareD1Database;
  /** Must be the string "true" to enable routes. Default: disabled. */
  SHARE_D1_ENABLED?: string;
  /**
   * Extra production kill-switch. When "production", short-links stay off
   * unless SHARE_D1_FORCE_ENABLE is also "true" (never set in prod wrangler.toml).
   */
  CF_PAGES_BRANCH?: string;
  ENVIRONMENT?: string;
  SHARE_D1_FORCE_ENABLE?: string;
  APP_ORIGIN?: string;
  SHARE_LIMIT?: { limit: (opts: { key: string }) => Promise<{ success: boolean }> };
};

const MAX_PAYLOAD_BYTES = 48_000;
const DEFAULT_TTL_HOURS = 72;
const SCHEMA_VERSION = 1;

export function shareD1Enabled(env: ShareEnv): boolean {
  if (env.SHARE_D1_ENABLED !== 'true' || !env.SHARE_DB) return false;
  const envName = (env.ENVIRONMENT || '').toLowerCase();
  const isProdLike = envName === 'production' || envName === 'prod';
  if (isProdLike && env.SHARE_D1_FORCE_ENABLE !== 'true') return false;
  return true;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function handleShareApi(request: Request, env: ShareEnv, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/share')) return null;

  if (!shareD1Enabled(env)) {
    return json(
      {
        ok: false,
        error: 'short_link_disabled',
        message: 'Optional short-link sharing is not enabled. Encoded share URLs still work offline.',
      },
      404,
    );
  }

  const db = env.SHARE_DB!;

  if (url.pathname === '/api/share' && request.method === 'POST') {
    if (env.SHARE_LIMIT) {
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      const gate = await env.SHARE_LIMIT.limit({ key: `share:${ip}` });
      if (!gate.success) return json({ ok: false, error: 'rate_limited' }, 429);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'invalid_json' }, 400);
    }
    if (!body || typeof body !== 'object') return json({ ok: false, error: 'invalid_body' }, 400);
    const payload = (body as { payload?: unknown }).payload;
    if (payload == null) return json({ ok: false, error: 'missing_payload' }, 400);

    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const bytes = new TextEncoder().encode(serialized).byteLength;
    if (bytes > MAX_PAYLOAD_BYTES) {
      return json({ ok: false, error: 'payload_too_large', maxBytes: MAX_PAYLOAD_BYTES }, 413);
    }

    // Reject obvious workspace dumps (privacy boundary).
    if (/mylists|favourites|"stuti:|workspace/i.test(serialized) && /"favs"|"recent"/i.test(serialized)) {
      return json({ ok: false, error: 'workspace_not_allowed' }, 400);
    }

    const token = randomToken();
    const tokenHash = await sha256Hex(token);
    const id = crypto.randomUUID();
    const created = new Date();
    const expires = new Date(created.getTime() + DEFAULT_TTL_HOURS * 3600_000);

    await db
      .prepare(
        `INSERT INTO shares (id, token_hash, payload, schema_version, created_at, expires_at, revoked, bytes)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .bind(id, tokenHash, serialized, SCHEMA_VERSION, created.toISOString(), expires.toISOString(), bytes)
      .run();

    const origin = env.APP_ORIGIN || url.origin;
    return json({
      ok: true,
      id,
      url: `${origin}/sets/view/?s=${encodeURIComponent(token)}`,
      expiresAt: expires.toISOString(),
    });
  }

  const getMatch = url.pathname.match(/^\/api\/share\/([^/]+)$/);
  if (getMatch && request.method === 'GET') {
    const token = decodeURIComponent(getMatch[1]!);
    const tokenHash = await sha256Hex(token);
    const row = await db
      .prepare(
        `SELECT payload, expires_at, revoked, schema_version FROM shares WHERE token_hash = ? LIMIT 1`,
      )
      .bind(tokenHash)
      .first<{ payload: string; expires_at: string; revoked: number; schema_version: number }>();

    if (!row) return json({ ok: false, error: 'not_found' }, 404);
    if (row.revoked) return json({ ok: false, error: 'revoked' }, 410);
    if (Date.parse(row.expires_at) < Date.now()) return json({ ok: false, error: 'expired' }, 410);

    let payload: unknown = row.payload;
    try {
      payload = JSON.parse(row.payload);
    } catch {
      /* keep string */
    }
    return json({ ok: true, schemaVersion: row.schema_version, payload, expiresAt: row.expires_at });
  }

  return json({ ok: false, error: 'not_found' }, 404);
}
