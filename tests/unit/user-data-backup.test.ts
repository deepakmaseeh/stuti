/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { exportUserData, importUserData } from '../../src/lib/storage';

describe('exportUserData / importUserData', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('round-trips stuti: prefs keys', async () => {
    localStorage.setItem('stuti:prefs', JSON.stringify({ theme: 'dark', size: 3 }));
    localStorage.setItem('other', 'ignore-me');
    const json = exportUserData();
    const parsed = JSON.parse(json) as { app: string; local: Record<string, unknown> };
    expect(parsed.app).toBe('stuti');
    expect(parsed.local['stuti:prefs']).toMatchObject({ theme: 'dark', size: 3 });
    expect(parsed.local.other).toBeUndefined();

    localStorage.clear();
    const result = await importUserData(json);
    expect(result).toEqual({ ok: true, keys: 1, reports: 0 });
    expect(JSON.parse(localStorage.getItem('stuti:prefs') || '{}')).toMatchObject({
      theme: 'dark',
      size: 3,
    });
  });

  it('accepts legacy flat backups', async () => {
    const legacy = JSON.stringify({
      exportedAt: '2026-12-08T00:00:00.000Z',
      'stuti:prefs': { theme: 'light' },
    });
    const result = await importUserData(legacy);
    expect(result.ok).toBe(true);
    expect(JSON.parse(localStorage.getItem('stuti:prefs') || '{}')).toMatchObject({ theme: 'light' });
  });

  it('rejects empty or invalid files', async () => {
    expect(await importUserData('not-json')).toEqual({ ok: false, reason: 'invalid' });
    expect(await importUserData(JSON.stringify({ app: 'stuti', local: {} }))).toEqual({
      ok: false,
      reason: 'empty',
    });
  });
});
