import { describe, expect, it } from 'vitest';

import { privateCacheControl, PRIVATE_CACHE_CONTROL } from './cache-policy';
import { securityHeaders } from './security-headers';

describe('privateCacheControl', () => {
  it('never lets admin, API or preview be cached publicly', () => {
    for (const path of ['/admin', '/admin/collections/pages', '/api/users/me', '/preview']) {
      expect(privateCacheControl(path, 'GET')).toBe(PRIVATE_CACHE_CONTROL);
    }
  });

  it('leaves public pages and media to their own policy', () => {
    expect(privateCacheControl('/en/about', 'GET')).toBeNull();
    expect(privateCacheControl('/api/media/file/a.webp', 'GET')).toBeNull();
    expect(privateCacheControl('/api/media/file/a.webp', 'DELETE')).toBe(PRIVATE_CACHE_CONTROL);
  });
});

describe('securityHeaders', () => {
  it('adds HSTS only in production', () => {
    const keys = (prod: boolean) => securityHeaders(prod).map((h) => h.key);
    expect(keys(true)).toContain('Strict-Transport-Security');
    expect(keys(false)).not.toContain('Strict-Transport-Security');
    expect(keys(false)).toContain('Content-Security-Policy');
  });
});
