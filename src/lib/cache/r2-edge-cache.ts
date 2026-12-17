/**
 * Serves an R2 object through the Workers Cache API (`caches.default`).
 *
 * Hit path: one cache lookup, no R2 read, no Payload boot, no D1 query.
 * Miss path: one R2 read; the response is stored for the next request.
 * Both paths answer conditional requests (`If-None-Match`) with 304.
 *
 * Payload appends `?<updatedAt>` to media URLs, so a replaced file gets a new cache key and the
 * year-long `immutable` lifetime is safe.
 */

export const MEDIA_CACHE_CONTROL = 'public, max-age=31536000, immutable';

export interface R2ObjectLike {
  body: ReadableStream;
  httpEtag: string;
  size: number;
  httpMetadata?: { contentType?: string | undefined } | undefined;
  writeHttpMetadata?: (headers: Headers) => void;
}

export interface R2BucketLike {
  get: (key: string) => Promise<R2ObjectLike | null>;
}

export interface CacheLike {
  match: (request: Request) => Promise<Response | undefined>;
  put: (request: Request, response: Response) => Promise<void>;
}

export interface ServeR2Options {
  request: Request;
  bucket: R2BucketLike | undefined;
  key: string;
  cache?: CacheLike | undefined;
  waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
}

const notModified = (etag: string, headers: Headers) => {
  const out = new Headers();
  out.set('ETag', etag);
  out.set('Cache-Control', MEDIA_CACHE_CONTROL);
  const vary = headers.get('Vary');
  if (vary) out.set('Vary', vary);
  return new Response(null, { status: 304, headers: out });
};

/** True when `If-None-Match` lists the given (strong or weak) ETag, or `*`. */
export function etagMatches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const strip = (v: string) => v.trim().replace(/^W\//, '');
  const wanted = strip(etag);
  return ifNoneMatch.split(',').some((candidate) => {
    const value = strip(candidate);
    return value === '*' || value === wanted;
  });
}

/** Returns the response, or `null` when the object does not exist in the bucket. */
export async function serveR2Object({
  request,
  bucket,
  key,
  cache,
  waitUntil,
}: ServeR2Options): Promise<Response | null> {
  const head = request.method === 'HEAD';
  const ifNoneMatch = request.headers.get('If-None-Match');
  // The cache key is the bare GET URL: ignore request headers (cookies, conditionals, Range).
  const cacheKey = new Request(request.url, { method: 'GET' });

  const hit = await cache?.match(cacheKey);
  if (hit) {
    const etag = hit.headers.get('ETag');
    if (etag && etagMatches(ifNoneMatch, etag)) return notModified(etag, hit.headers);
    const out = new Response(head ? null : hit.body, hit);
    out.headers.set('X-Cache', 'HIT');
    return out;
  }

  if (!bucket) return null;
  const object = await bucket.get(key);
  if (!object) return null;

  const headers = new Headers();
  object.writeHttpMetadata?.(headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', object.httpMetadata?.contentType ?? 'application/octet-stream');
  }
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', MEDIA_CACHE_CONTROL);
  headers.set('Content-Length', String(object.size));
  headers.set('X-Content-Type-Options', 'nosniff');
  // Uploaded SVG/HTML must never execute as a document on our origin.
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");

  if (etagMatches(ifNoneMatch, object.httpEtag)) {
    void object.body.cancel?.();
    return notModified(object.httpEtag, headers);
  }

  if (!cache || head) {
    return withCacheStatus(
      new Response(head ? null : object.body, { status: 200, headers }),
      'MISS',
    );
  }

  // Tee so the client and the cache each get the body without buffering it twice.
  const [forClient, forCache] = object.body.tee();
  const putting = cache
    .put(cacheKey, new Response(forCache, { status: 200, headers }))
    .catch(() => undefined);
  waitUntil?.(putting);
  return withCacheStatus(new Response(forClient, { status: 200, headers }), 'MISS');
}

function withCacheStatus(response: Response, status: 'HIT' | 'MISS') {
  response.headers.set('X-Cache', status);
  return response;
}
