import config from '@payload-config';
import { REST_GET } from '@payloadcms/next/routes';

import { serveR2Object, type CacheLike, type R2BucketLike } from '@/lib/cache/r2-edge-cache';

// Public media bytes. Read access on the `media` collection is `anyone`, so serving straight from
// R2 is equivalent to Payload's own file route, minus booting Payload and a D1 round-trip.
// Anything this fast path can't answer (prefixed keys, Node dev without bindings) falls through
// to Payload's stock handler.
type Ctx = { params: Promise<{ filename: string }> };

const payloadGet = REST_GET(config);

async function runtime(): Promise<{
  bucket?: R2BucketLike;
  cache?: CacheLike;
  waitUntil?: (p: Promise<unknown>) => void;
}> {
  try {
    const cf = (await import('cloudflare:workers')) as unknown as {
      env?: { R2?: R2BucketLike };
      waitUntil?: (p: Promise<unknown>) => void;
    };
    const caches = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
    return {
      ...(cf.env?.R2 ? { bucket: cf.env.R2 } : {}),
      ...(caches?.default ? { cache: caches.default } : {}),
      ...(cf.waitUntil ? { waitUntil: cf.waitUntil } : {}),
    };
  } catch {
    return {};
  }
}

async function handle(request: Request, ctx: Ctx) {
  const { filename } = await ctx.params;
  const key = decodeURIComponent(filename);
  if (!key.includes('/') && !key.includes('..')) {
    const { bucket, cache, waitUntil } = await runtime();
    const response = await serveR2Object({ request, bucket, key, cache, waitUntil });
    if (response) return response;
  }
  return payloadGet(request, { params: Promise.resolve({ slug: ['media', 'file', filename] }) });
}

export const GET = handle;
export const HEAD = handle;
