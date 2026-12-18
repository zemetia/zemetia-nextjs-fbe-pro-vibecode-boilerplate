import { APIError, type CollectionBeforeOperationHook } from 'payload';

import { TURNSTILE_HEADER, verifyTurnstile } from './verify';

function isFirstRegister(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return /\/first-register\/?$/.test(new URL(url, 'http://localhost').pathname);
  } catch {
    return false;
  }
}

/**
 * `beforeOperation` hook for an auth collection. Runs before Payload looks up the user or hashes
 * the password, so a failed challenge never touches D1. Trusted server code (Local API) is exempt.
 */
export const requireTurnstileOnLogin: CollectionBeforeOperationHook = async ({
  operation,
  req,
}) => {
  if (operation !== 'login' || req.payloadAPI === 'local') return;
  // `/api/users/first-register` creates the first admin and then logs in internally. Payload's
  // create-first-user view has no login slots (no widget can render) and the route only works while
  // zero users exist, so it is exempt; otherwise the owner could never bootstrap the admin.
  if (isFirstRegister(req.url)) return;

  const result = await verifyTurnstile(req.headers.get(TURNSTILE_HEADER), {
    ip: req.headers.get('cf-connecting-ip'),
  });
  if (result.ok) return;

  throw new APIError(
    result.reason === 'missing-token'
      ? 'Please complete the security check and try again.'
      : 'Security check failed. Refresh the page and try again.',
    403,
    undefined,
    true,
  );
};
