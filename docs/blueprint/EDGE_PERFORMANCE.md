# Edge Performance, Turnstile & Caching

Worker limit: 128 MB RAM per isolate (Error 1102 when exceeded). Everything here keeps the isolate small and the request path short.

## 1. Bundle / RAM optimizations (`vite.config.ts`, `payload.config.ts`)

| Item                                                         | Effect                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `stubNextOg`                                                 | drops `@vercel/og` + resvg/yoga/harfbuzz WASM (~1.7 MiB raw) from the Worker   |
| `stubUndici`                                                 | Payload `safeFetch` uses native `fetch` instead of bundled `undici`            |
| `pruneDateFnsLocales`                                        | keeps only `en-US` + `id` of `date-fns/locale/*` (edit `kept` for new locales) |
| `stubPostHogServer`                                          | `posthog-js` never enters the rsc/ssr bundles                                  |
| `admin.meta.defaultOGImageType: 'off'`                       | no dynamic OG image route for admin pages                                      |
| `PostHogProvider` dynamic `import('posthog-js')`             | client-only, loaded after hydration                                            |
| `/api/graphql` → 404 stub                                    | `graphql` + schema builder not loaded; remove the stub if you need GraphQL     |
| `src/lib/db/pending-migrations.ts`                           | one `SELECT` per cold start instead of Payload's full `prodMigrations` pass    |
| `actorFromSessionUser` reuse (`authz/actor.ts`, `guards.ts`) | no second `users` + `roles` read per request / per access check                |
| Dashboard queries in 3 waves                                 | no 9-way parallel D1 burst                                                     |

`PAYLOAD_BOOT_MIGRATIONS`: `auto` (default) runs migrations at boot only when `payload_migrations` lacks one; `off` never runs them at boot (apply them in your deploy pipeline); `always` is Payload's stock behaviour.

Measure with `npx vite build` then sum `.cloudflare/output/v1/workers/default/bundle` (raw + gzip), or `cf deploy --prebuilt --dry-run`.

## 2. Cloudflare Turnstile (admin login)

Env: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public) + `TURNSTILE_SECRET_KEY` (secret).

- Both set → enforced. Either missing → verification is skipped with a one-time `console.warn` (never locks the admin out; also the local-dev default).
- The widget (`src/cms/admin/TurnstileWidget.tsx`, shown via `beforeLogin`) loads `challenges.cloudflare.com/turnstile/v0/api.js` only on the login screen and sends the token as the `x-turnstile-token` header on `POST /api/users/login`.
- `Users.hooks.beforeOperation` (`src/lib/turnstile/hook.ts`) verifies the token with `siteverify` **before** Payload looks up the user or checks the password. Missing/invalid → `403`; Cloudflare unreachable → `403` (fail closed). Local API calls (seeding, scripts) are exempt.
- The site key is read at request time on the server, so it can be changed without a rebuild.

Create the widget (Dashboard → Turnstile → Add widget): name, hostnames = production domain + `localhost`, mode **Managed**. Copy the site key into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Worker var in `cloudflare.config.ts`/dashboard) and store the secret with `npx cf secret put TURNSTILE_SECRET_KEY`. For local testing use Cloudflare's dummy keys (see `.env.example`).

## 3. Caching

| Layer                            | Mechanism                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/_next/static/*` (hashed)       | Served by the assets binding (`runWorkerFirst` excludes it, so no Worker run). vinext emits `_headers` → `public, max-age=31536000, immutable`.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `/api/media/file/:filename` (R2) | `src/app/(payload)/api/media/file/[filename]/route.ts` + `src/lib/cache/r2-edge-cache.ts`: `caches.default` lookup → on miss one R2 read, stored for next time. `ETag` + `If-None-Match` → `304`. `public, max-age=31536000, immutable` (Payload adds `?updatedAt` to bust). Falls back to Payload's handler for keys it can't resolve (e.g. prefixed). `X-Cache: HIT/MISS` shows the path.                                                                                                                                                      |
| Responsive images / avif / webp  | `next/image` → vinext `/_next/image` → Cloudflare Images binding (`IMAGES`), formats from `next.config.ts` `images.formats`.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Public locale pages              | `src/config/cache-policy.ts`: the middleware gives anonymous GET/HEAD `/:locale/*` responses `public, max-age=0, s-maxage=60, stale-while-revalidate=300` (redirects and anyone with a `payload-token` cookie excluded; `next.config.ts` `headers()` declares the same rule). Note: vinext also sends `cloudflare-cdn-cache-control: no-store`, so Cloudflare's own edge does not store the HTML; the header drives browsers/downstream caches, and a zone Cache Rule or vinext's `workersCacheCdnAdapter` is needed for true edge HTML caching. |
| `/admin`, `/api`, `/preview`     | Middleware forces `Cache-Control: private, no-store` (media files excepted).                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Security headers                 | `src/proxy/security-headers.ts`: nosniff, frame, referrer, permissions, COOP, script-neutral CSP (`frame-ancestors/base-uri/form-action/object-src`), HSTS in production.                                                                                                                                                                                                                                                                                                                                                                        |

Purge: media is content-addressed by URL (`?updatedAt`), so no purge is needed. For pages, wait out `s-maxage` (≤ 60 s + 5 min stale) or purge the zone in Cloudflare.
