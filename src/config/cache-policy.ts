/**
 * HTTP caching policy. Plain data/functions only (no `next/*` or Payload imports) so
 * `next.config.ts`, the middleware and tests can all share it.
 *
 *  - Hashed build assets (`/_next/static/*`) are served by the assets binding with `immutable`
 *    headers (vinext emits `_headers`); the Worker never runs for them.
 *  - Media bytes (`/api/media/file/*`) are cached by `src/lib/cache/r2-edge-cache.ts`.
 *  - Public locale pages are cached by vinext's response store (`export const revalidate = N`).
 *    They MUST bypass the middleware (see `middleware.ts` matcher): vinext marks every route the
 *    middleware matches as dynamic (`X-Vinext-Cache: BYPASS`), and a hand-set public
 *    `Cache-Control` also makes it classify the response as non-cacheable.
 *  - Admin, API and preview stay on the middleware and are forced `private, no-store`.
 */

export const PRIVATE_CACHE_CONTROL = 'private, no-store';

const PRIVATE_PATH = /^\/(?:admin|api|preview|monitoring)(?:\/|$)/;
// Media is public and cached by its own route handler.
const PUBLIC_API_PATH = /^\/api\/media\/file\//;

/** Cache-Control the middleware must force, or `null` to leave the route's own header alone. */
export function privateCacheControl(pathname: string, method: string): string | null {
  if (!PRIVATE_PATH.test(pathname)) return null;
  if (PUBLIC_API_PATH.test(pathname) && (method === 'GET' || method === 'HEAD')) return null;
  return PRIVATE_CACHE_CONTROL;
}
