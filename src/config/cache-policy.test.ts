import { describe, expect, it } from 'vitest';

import {
  cacheHeaderRules,
  privateCacheControl,
  publicPageCacheControl,
  PRIVATE_CACHE_CONTROL,
} from './cache-policy';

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

describe('cacheHeaderRules', () => {
  it('shares only anonymous locale pages', () => {
    const [anon, authed] = cacheHeaderRules(['en', 'id']);
    expect(anon?.source).toBe('/:locale(en|id)/:path*');
    expect(anon?.missing).toEqual([{ type: 'cookie', key: 'payload-token' }]);
    expect(anon?.headers[0]?.value).toMatch(/s-maxage=60.*stale-while-revalidate/);
    expect(authed?.has).toEqual([{ type: 'cookie', key: 'payload-token' }]);
    expect(authed?.headers[0]?.value).toBe(PRIVATE_CACHE_CONTROL);
  });
});

describe('publicPageCacheControl', () => {
  const locales = ['en', 'id'];
  it('caches anonymous locale pages only', () => {
    expect(publicPageCacheControl('/en/about', 'GET', false, locales)).toMatch(/s-maxage=60/);
    expect(publicPageCacheControl('/en/about', 'GET', true, locales)).toBeNull();
    expect(publicPageCacheControl('/en/about', 'POST', false, locales)).toBeNull();
    expect(publicPageCacheControl('/', 'GET', false, locales)).toBeNull();
    expect(publicPageCacheControl('/en', 'GET', false, locales)).toBeNull();
    expect(publicPageCacheControl('/admin/x', 'GET', false, locales)).toBeNull();
  });
});
