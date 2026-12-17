import { isTurnstileEnforced, readTurnstileEnv } from '@/lib/turnstile/verify';

import { TurnstileWidget } from './TurnstileWidget';

/** Server component: reads the site key at request time so it never needs a rebuild. */
export function LoginTurnstile() {
  const env = readTurnstileEnv();
  if (!isTurnstileEnforced(env) || !env.siteKey) return null;
  return <TurnstileWidget siteKey={env.siteKey} />;
}
