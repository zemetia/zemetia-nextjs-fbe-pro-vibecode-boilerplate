import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { privateCacheControl } from './config/cache-policy';
import { routing } from './i18n/routing';
import { applyRateLimit } from './proxy/rate-limit';
import { applySecurityHeaders } from './proxy/security-headers';

const intlMiddleware = createMiddleware(routing);

// Payload admin, API, live preview, and Sentry tunnel must bypass locale prefix redirects.
const BYPASS_INTL = /^\/(?:admin|api|preview|monitoring)(?:\/|$)/;

export async function middleware(request: NextRequest) {
  // Rate limit — returns 429 early for /api/* if threshold exceeded
  const rateLimited = await applyRateLimit(request);
  if (rateLimited) return rateLimited;

  // Admin, API, preview, and monitoring routes — skip intl routing, only security headers
  const { pathname } = request.nextUrl;
  if (BYPASS_INTL.test(pathname)) {
    const response = NextResponse.next();
    // Admin, API and preview responses must never sit in a shared cache.
    const cacheControl = privateCacheControl(pathname, request.method);
    if (cacheControl) response.headers.set('Cache-Control', cacheControl);
    return applySecurityHeaders(response);
  }

  // Remaining page routes (e.g. `/` locale negotiation) — intl routing + security headers.
  // Locale-prefixed public pages never reach this function (see matcher).
  return applySecurityHeaders(intlMiddleware(request));
}

export const config = {
  matcher: [
    // Locale-prefixed public pages (/en, /id, /en/about, /en/any/cms/slug) are excluded on purpose:
    // vinext treats every route matched by middleware as dynamic (X-Vinext-Cache: BYPASS), which
    // disables the response-store HTML cache. Their security headers come from next.config.ts
    // `headers()`. `forbidden` stays on middleware. Keep the locale list in sync with i18n/routing.
    // Everything else except static assets, R2 media files and SEO files — /api is included so rate limiting applies.
    '/((?!(?:en|id)(?:/(?!forbidden(?:/|$))|$)|_next/static|_next/image|api/media/file/|favicon\\.ico|sitemap\\.xml|robots\\.txt|llms\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)).*)',
  ],
};
