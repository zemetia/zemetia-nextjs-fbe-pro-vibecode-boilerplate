import type { PayloadRequest } from 'payload';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { requireTurnstileOnLogin } from './hook';

const run = (
  operation: string,
  headers: Record<string, string> = {},
  payloadAPI = 'REST',
  url = 'https://x.test/api/users/login',
) =>
  requireTurnstileOnLogin({
    operation,
    req: { headers: new Headers(headers), payloadAPI, url } as unknown as PayloadRequest,
  } as never);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('requireTurnstileOnLogin', () => {
  it('exempts the first-register bootstrap (no widget can render there)', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 's');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'k');
    await expect(
      run('login', {}, 'REST', 'https://x.test/api/users/first-register'),
    ).resolves.toBeUndefined();
  });

  it('lets everything through when Turnstile is not configured', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(run('login')).resolves.toBeUndefined();
  });

  it('rejects a login without a token with 403 before any credential check', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 's');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'k');
    await expect(run('login')).rejects.toMatchObject({ status: 403 });
  });

  it('rejects when Cloudflare refuses the token, accepts when it approves', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 's');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'k');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ success: false })),
    );
    await expect(run('login', { 'x-turnstile-token': 't' })).rejects.toMatchObject({ status: 403 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ success: true })),
    );
    await expect(run('login', { 'x-turnstile-token': 't' })).resolves.toBeUndefined();
  });

  it('ignores other operations and trusted Local API calls', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 's');
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'k');
    await expect(run('read')).resolves.toBeUndefined();
    await expect(run('login', {}, 'local')).resolves.toBeUndefined();
  });
});
