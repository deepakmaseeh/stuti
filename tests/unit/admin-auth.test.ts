import { describe, expect, it } from 'vitest';
import {
  isAllowedAdminOrigin,
  mintAdminSessionToken,
  timingSafeEqual,
  verifyAdminSessionToken,
  legacyAdminSessionToken,
} from '../../workers/admin-auth';

describe('admin-auth', () => {
  it('timingSafeEqual compares equal strings', () => {
    expect(timingSafeEqual('abcd', 'abcd')).toBe(true);
    expect(timingSafeEqual('abcd', 'abce')).toBe(false);
    expect(timingSafeEqual('a', 'ab')).toBe(false);
  });

  it('mints verifiable time-bound tokens', async () => {
    const token = await mintAdminSessionToken('secret-pass');
    expect(token.startsWith('v2.')).toBe(true);
    expect(await verifyAdminSessionToken('secret-pass', token)).toBe(true);
    expect(await verifyAdminSessionToken('wrong', token)).toBe(false);
  });

  it('rejects expired tokens', async () => {
    const past = Date.now() - 60_000;
    const token = await mintAdminSessionToken('secret-pass', past - 8 * 24 * 3600_000);
    expect(await verifyAdminSessionToken('secret-pass', token, Date.now())).toBe(false);
  });

  it('still accepts legacy v1 tokens', async () => {
    const legacy = await legacyAdminSessionToken('secret-pass');
    expect(await verifyAdminSessionToken('secret-pass', legacy)).toBe(true);
  });

  it('checks admin origin against APP_ORIGIN', () => {
    const ok = new Request('https://stutisong.in/api/admin/login', {
      method: 'POST',
      headers: { Origin: 'https://stutisong.in' },
    });
    const bad = new Request('https://stutisong.in/api/admin/login', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
    });
    expect(isAllowedAdminOrigin(ok, 'https://stutisong.in')).toBe(true);
    expect(isAllowedAdminOrigin(bad, 'https://stutisong.in')).toBe(false);
  });
});
