import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { privateCacheControl, publicPageCacheControl, SESSION_COOKIE } from './config/cache-policy';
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

  // Page routes — intl locale routing + security headers
  const response = intlMiddleware(request);
  // Redirects (locale negotiation) are never shared; real pages get the short public window.
  if (!response.headers.has('location')) {
    const cacheControl = publicPageCacheControl(
      pathname,
      request.method,
      request.cookies.has(SESSION_COOKIE),
      routing.locales,
    );
    if (cacheControl) response.headers.set('Cache-Control', cacheControl);
  }
  return applySecurityHeaders(response);
}

export const config = {
  matcher: [
    // All routes except static assets and SEO files — /api is included so rate limiting applies
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|llms.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)).*)',
  ],
};
