import { describe, expect, it, vi } from 'vitest';

import { etagMatches, MEDIA_CACHE_CONTROL, serveR2Object, type CacheLike } from './r2-edge-cache';

const stream = (text: string) => new Response(text).body as ReadableStream;
const object = (text = 'img') => ({
  body: stream(text),
  httpEtag: '"abc"',
  size: text.length,
  httpMetadata: { contentType: 'image/webp' },
});
const memoryCache = (): CacheLike & { store: Map<string, Response> } => {
  const store = new Map<string, Response>();
  return {
    store,
    match: async (req) => store.get(req.url)?.clone(),
    put: async (req, res) => {
      store.set(req.url, res);
    },
  };
};
const req = (init?: RequestInit) => new Request('https://x.test/api/media/file/a.webp?1', init);

describe('serveR2Object', () => {
  it('reads R2 once, then serves hits from cache without touching R2', async () => {
    const get = vi.fn(async () => object());
    const cache = memoryCache();
    const pending: Promise<unknown>[] = [];
    const args = {
      bucket: { get },
      key: 'a.webp',
      cache,
      waitUntil: (p: Promise<unknown>) => void pending.push(p),
    };

    const miss = await serveR2Object({ request: req(), ...args });
    expect(miss?.headers.get('X-Cache')).toBe('MISS');
    expect(miss?.headers.get('Cache-Control')).toBe(MEDIA_CACHE_CONTROL);
    expect(miss?.headers.get('ETag')).toBe('"abc"');
    expect(await miss?.text()).toBe('img');
    await Promise.all(pending);

    const hit = await serveR2Object({ request: req(), ...args });
    expect(hit?.headers.get('X-Cache')).toBe('HIT');
    expect(await hit?.text()).toBe('img');
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('answers If-None-Match with 304 on both paths', async () => {
    const cache = memoryCache();
    const pending: Promise<unknown>[] = [];
    const bucket = { get: vi.fn(async () => object()) };
    const args = {
      bucket,
      key: 'a.webp',
      cache,
      waitUntil: (p: Promise<unknown>) => void pending.push(p),
    };
    const conditional = () => req({ headers: { 'If-None-Match': '"abc"' } });

    expect((await serveR2Object({ request: conditional(), ...args }))?.status).toBe(304);
    await serveR2Object({ request: req(), ...args });
    await Promise.all(pending);
    expect((await serveR2Object({ request: conditional(), ...args }))?.status).toBe(304);
  });

  it('returns null for missing objects so the caller can fall back', async () => {
    const bucket = { get: async () => null };
    expect(await serveR2Object({ request: req(), bucket, key: 'nope' })).toBeNull();
    expect(await serveR2Object({ request: req(), bucket: undefined, key: 'a' })).toBeNull();
  });
});

describe('etagMatches', () => {
  it('handles weak validators, lists and wildcard', () => {
    expect(etagMatches('W/"abc"', '"abc"')).toBe(true);
    expect(etagMatches('"x", "abc"', '"abc"')).toBe(true);
    expect(etagMatches('*', '"abc"')).toBe(true);
    expect(etagMatches('"x"', '"abc"')).toBe(false);
    expect(etagMatches(null, '"abc"')).toBe(false);
  });
});
