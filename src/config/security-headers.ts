/**
 * Baseline security headers, shared by the middleware (admin/API/preview/root) and
 * `next.config.ts` `headers()` (public locale pages, which bypass the middleware so they stay
 * cacheable). Plain data only: safe to import from `next.config.ts`.
 */
export function securityHeaders(production: boolean): { key: string; value: string }[] {
  const headers = [
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-XSS-Protection', value: '1; mode=block' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
    { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
    // Script-neutral CSP: blocks clickjacking, <base> hijack, plugins and cross-site form posts.
    {
      key: 'Content-Security-Policy',
      value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
    },
  ];
  // HSTS only in production — localhost does not support HTTPS
  if (production) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000; includeSubDomains; preload',
    });
  }
  return headers;
}
