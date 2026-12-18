import type { NextResponse } from 'next/server';

import { securityHeaders } from '../config/security-headers';

export function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const { key, value } of securityHeaders(process.env['NODE_ENV'] === 'production')) {
    response.headers.set(key, value);
  }
  return response;
}
