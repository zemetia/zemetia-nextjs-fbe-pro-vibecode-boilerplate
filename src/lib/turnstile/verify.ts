/**
 * Server-side Cloudflare Turnstile verification (plain `fetch`, no SDK).
 *
 * Enforcement is on only when BOTH `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
 * are set. Without a site key the widget cannot render, so enforcing would lock everyone out;
 * without a secret there is nothing to verify against. Either gap logs a warning and skips.
 */

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_HEADER = 'x-turnstile-token';

export type TurnstileResult =
  | { ok: true; skipped: boolean }
  | { ok: false; reason: 'missing-token' | 'rejected' | 'unreachable'; codes?: string[] };

export interface TurnstileEnv {
  secret?: string | undefined;
  siteKey?: string | undefined;
}

export function readTurnstileEnv(): TurnstileEnv {
  return {
    secret: process.env['TURNSTILE_SECRET_KEY'] || undefined,
    siteKey: process.env['NEXT_PUBLIC_TURNSTILE_SITE_KEY'] || undefined,
  };
}

export function isTurnstileEnforced(env: TurnstileEnv = readTurnstileEnv()): boolean {
  return Boolean(env.secret && env.siteKey);
}

let warned = false;
function warnOnce(env: TurnstileEnv) {
  if (warned) return;
  warned = true;
  const missing = [
    !env.secret && 'TURNSTILE_SECRET_KEY',
    !env.siteKey && 'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  ].filter(Boolean);
  console.warn(`[turnstile] ${missing.join(' + ')} not set — login verification is skipped.`);
}

/** Verifies a token with Cloudflare. Call BEFORE checking credentials. */
export async function verifyTurnstile(
  token: string | null | undefined,
  options: { ip?: string | null; env?: TurnstileEnv; fetcher?: typeof fetch } = {},
): Promise<TurnstileResult> {
  const env = options.env ?? readTurnstileEnv();
  if (!isTurnstileEnforced(env)) {
    warnOnce(env);
    return { ok: true, skipped: true };
  }
  if (!token) return { ok: false, reason: 'missing-token' };

  const body = new URLSearchParams({ secret: env.secret as string, response: token });
  if (options.ip) body.set('remoteip', options.ip);

  try {
    const res = await (options.fetcher ?? fetch)(SITEVERIFY_URL, { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (data.success) return { ok: true, skipped: false };
    return { ok: false, reason: 'rejected', codes: data['error-codes'] ?? [] };
  } catch {
    // Fail closed: if Cloudflare is unreachable we cannot prove the visitor is human.
    return { ok: false, reason: 'unreachable' };
  }
}
