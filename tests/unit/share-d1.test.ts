import { describe, expect, it } from 'vitest';
import {
  handleShareApi,
  shareD1Enabled,
  type ShareD1Database,
} from '../../workers/share-d1';

const fakeDb = {} as ShareD1Database;

type ShareRow = {
  payload: string;
  expires_at: string;
  revoked: number;
  schema_version: number;
};

/** In-memory D1 stub for Worker handler tests (no Cloudflare). */
function memoryShareDb() {
  const byHash = new Map<string, ShareRow & { id: string; token_hash: string; bytes: number }>();
  const db: ShareD1Database = {
    prepare(query: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async run() {
              if (/INSERT INTO shares/i.test(query)) {
                const [id, tokenHash, payload, schemaVersion, createdAt, expiresAt, bytes] = args as [
                  string,
                  string,
                  string,
                  number,
                  string,
                  string,
                  number,
                ];
                byHash.set(tokenHash, {
                  id,
                  token_hash: tokenHash,
                  payload,
                  schema_version: schemaVersion,
                  created_at: createdAt,
                  expires_at: expiresAt,
                  revoked: 0,
                  bytes,
                } as ShareRow & { id: string; token_hash: string; bytes: number; created_at: string });
              }
              return {};
            },
            async first<T>() {
              if (/SELECT payload/i.test(query)) {
                const tokenHash = args[0] as string;
                const row = byHash.get(tokenHash);
                return (row
                  ? {
                      payload: row.payload,
                      expires_at: row.expires_at,
                      revoked: row.revoked,
                      schema_version: row.schema_version,
                    }
                  : null) as T | null;
              }
              return null;
            },
          };
        },
      };
    },
  };
  return { db, byHash };
}

describe('share D1 gate', () => {
  it('is disabled without flag and binding', () => {
    expect(shareD1Enabled({})).toBe(false);
    expect(shareD1Enabled({ SHARE_D1_ENABLED: 'true' })).toBe(false);
    expect(shareD1Enabled({ SHARE_D1_ENABLED: 'false', SHARE_DB: fakeDb })).toBe(false);
  });

  it('enables only with flag and binding', () => {
    expect(shareD1Enabled({ SHARE_D1_ENABLED: 'true', SHARE_DB: fakeDb })).toBe(true);
  });

  it('stays off in production-like environments without force flag', () => {
    expect(
      shareD1Enabled({
        SHARE_D1_ENABLED: 'true',
        SHARE_DB: fakeDb,
        ENVIRONMENT: 'production',
      }),
    ).toBe(false);
    expect(
      shareD1Enabled({
        SHARE_D1_ENABLED: 'true',
        SHARE_DB: fakeDb,
        ENVIRONMENT: 'production',
        SHARE_D1_FORCE_ENABLE: 'true',
      }),
    ).toBe(true);
  });
});

describe('handleShareApi', () => {
  it('returns short_link_disabled when gate is off', async () => {
    const res = await handleShareApi(
      new Request('https://example.test/api/share', { method: 'GET' }),
      {},
      new URL('https://example.test/api/share'),
    );
    expect(res).not.toBeNull();
    expect(res!.status).toBe(404);
    const body = await res!.json();
    expect(body.error).toBe('short_link_disabled');
  });

  it('creates and resolves a short-link payload with fake DB', async () => {
    const { db } = memoryShareDb();
    const env = { SHARE_D1_ENABLED: 'true', SHARE_DB: db, APP_ORIGIN: 'https://example.test' };

    const post = await handleShareApi(
      new Request('https://example.test/api/share', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ payload: 'v2.encoded.snapshot' }),
      }),
      env,
      new URL('https://example.test/api/share'),
    );
    expect(post!.status).toBe(200);
    const created = (await post!.json()) as { ok: boolean; url: string };
    expect(created.ok).toBe(true);
    const token = new URL(created.url).searchParams.get('s');
    expect(token).toBeTruthy();

    const get = await handleShareApi(
      new Request(`https://example.test/api/share/${encodeURIComponent(token!)}`),
      env,
      new URL(`https://example.test/api/share/${encodeURIComponent(token!)}`),
    );
    expect(get!.status).toBe(200);
    const resolved = (await get!.json()) as { ok: boolean; payload: string };
    expect(resolved.ok).toBe(true);
    expect(resolved.payload).toBe('v2.encoded.snapshot');
  });

  it('rejects oversized payloads', async () => {
    const { db } = memoryShareDb();
    const env = { SHARE_D1_ENABLED: 'true', SHARE_DB: db };
    const huge = 'x'.repeat(50_000);
    const res = await handleShareApi(
      new Request('https://example.test/api/share', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ payload: huge }),
      }),
      env,
      new URL('https://example.test/api/share'),
    );
    expect(res!.status).toBe(413);
    const body = await res!.json();
    expect(body.error).toBe('payload_too_large');
  });

  it('rejects obvious workspace dumps', async () => {
    const { db } = memoryShareDb();
    const env = { SHARE_D1_ENABLED: 'true', SHARE_DB: db };
    const res = await handleShareApi(
      new Request('https://example.test/api/share', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          payload: { mylists: [], workspace: true, favs: [], recent: [] },
        }),
      }),
      env,
      new URL('https://example.test/api/share'),
    );
    expect(res!.status).toBe(400);
    const body = await res!.json();
    expect(body.error).toBe('workspace_not_allowed');
  });
});
