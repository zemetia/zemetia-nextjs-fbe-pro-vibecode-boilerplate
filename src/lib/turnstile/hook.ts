import { APIError, type CollectionBeforeOperationHook } from 'payload';

import { TURNSTILE_HEADER, verifyTurnstile } from './verify';

/**
 * `beforeOperation` hook for an auth collection. Runs before Payload looks up the user or hashes
 * the password, so a failed challenge never touches D1. Trusted server code (Local API) is exempt.
 */
export const requireTurnstileOnLogin: CollectionBeforeOperationHook = async ({
  operation,
  req,
}) => {
  if (operation !== 'login' || req.payloadAPI === 'local') return;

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
