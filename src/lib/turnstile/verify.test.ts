import { describe, expect, it, vi } from 'vitest';

import { isTurnstileEnforced, verifyTurnstile } from './verify';

const env = { secret: 's3cret', siteKey: 'site' };
const reply = (body: unknown) => vi.fn(async () => Response.json(body));

describe('verifyTurnstile', () => {
  it('skips (never locks out) when keys are missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await verifyTurnstile(undefined, { env: {} })).toEqual({ ok: true, skipped: true });
    expect(await verifyTurnstile('x', { env: { secret: 'only-secret' } })).toEqual({
      ok: true,
      skipped: true,
    });
    expect(isTurnstileEnforced({ siteKey: 'only-site' })).toBe(false);
    warn.mockRestore();
  });

  it('rejects a missing token without calling Cloudflare', async () => {
    const fetcher = reply({ success: true });
    expect(await verifyTurnstile(null, { env, fetcher })).toEqual({
      ok: false,
      reason: 'missing-token',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('posts secret, token and ip to siteverify', async () => {
    const fetcher = reply({ success: true });
    expect(await verifyTurnstile('tok', { env, ip: '1.2.3.4', fetcher })).toEqual({
      ok: true,
      skipped: false,
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/turnstile/v0/siteverify');
    const body = init.body as URLSearchParams;
    expect(body.get('secret')).toBe('s3cret');
    expect(body.get('response')).toBe('tok');
    expect(body.get('remoteip')).toBe('1.2.3.4');
  });

  it('rejects when Cloudflare says no, and fails closed when unreachable', async () => {
    const no = reply({ success: false, 'error-codes': ['invalid-input-response'] });
    expect(await verifyTurnstile('bad', { env, fetcher: no })).toEqual({
      ok: false,
      reason: 'rejected',
      codes: ['invalid-input-response'],
    });
    const down = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await verifyTurnstile('tok', { env, fetcher: down })).toEqual({
      ok: false,
      reason: 'unreachable',
    });
  });
});
