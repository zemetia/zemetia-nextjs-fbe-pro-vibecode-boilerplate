# Edge Performance, Turnstile & Caching

Worker limit: 128 MB RAM per isolate (Error 1102 when exceeded). Everything here keeps the isolate small and the request path short.

## 1. Bundle / RAM optimizations (`vite.config.ts`, `payload.config.ts`)

| Item                                                         | Effect                                                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `stubNextOg`                                                 | drops `@vercel/og` + resvg/yoga/harfbuzz WASM (~1.7 MiB raw) from the Worker       |
| `stubUndici`                                                 | Payload `safeFetch` uses native `fetch` instead of bundled `undici`                |
| `pruneDateFnsLocales`                                        | keeps only `en-US` + `id` of `date-fns/locale/*` (edit `kept` for new locales)     |
| `stubPostHogServer`                                          | `posthog-js` never enters the rsc/ssr bundles                                      |
| `admin.meta.defaultOGImageType: 'off'`                       | no dynamic OG image route for admin pages                                          |
| `PostHogProvider` dynamic `import('posthog-js')`             | client-only, loaded after hydration                                                |
| `/api/graphql` → 404 stub                                    | `graphql` + schema builder not loaded; remove the stub if you need GraphQL         |
| `stubWorkerMigrations` + `prodMigrations` off in Workers     | no `sqlite_master` checks per cold start, migration DDL out of the bundle (see 1a) |
| `actorFromSessionUser` reuse (`authz/actor.ts`, `guards.ts`) | no second `users` + `roles` read per request / per access check                    |
| Dashboard queries in 3 waves                                 | no 9-way parallel D1 burst                                                         |

### 1a. D1 migrations run at deploy, never in the Worker

`npm run deploy` = `npm run db:migrate:remote` then `vinext-cloudflare deploy`. `scripts/migrate-remote.ts` sets `PAYLOAD_REMOTE_D1=true` and boots Payload with `src/cms/remote-d1.ts`, a tiny D1 binding over Cloudflare's `/d1/database/{id}/raw` REST API, so Payload applies pending migrations to the production D1 before the new code goes live.

- Auth: `CLOUDFLARE_API_TOKEN` (D1 edit) or an active `wrangler login` session; optional `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID` / `CLOUDFLARE_D1_DATABASE_NAME` (default `app-db`, looked up by name). Values may live in a git-ignored `.env.prod`.
- First deploy of a new project: the D1 database does not exist yet, so the script fails with "not found". Create it once (`cf deploy` / dashboard), then run `npm run deploy`.
- New migration: `PAYLOAD_MIGRATING=true npx payload migrate:create <name>`; `npx payload migrate` applies it locally.

Measure with `npx vite build` then sum `.cloudflare/output/v1/workers/default/bundle` (raw + gzip), or `cf deploy --prebuilt --dry-run`.

## 2. Cloudflare Turnstile (admin login)

Env: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public) + `TURNSTILE_SECRET_KEY` (secret).

- Both set → enforced. Either missing → verification is skipped with a one-time `console.warn` (never locks the admin out; also the local-dev default).
- The widget (`src/cms/admin/TurnstileWidget.tsx`, shown via `beforeLogin`) loads `challenges.cloudflare.com/turnstile/v0/api.js` only on the login screen and sends the token as the `x-turnstile-token` header on `POST /api/users/login`.
- `Users.hooks.beforeOperation` (`src/lib/turnstile/hook.ts`) verifies the token with `siteverify` **before** Payload looks up the user or checks the password. Missing/invalid → `403`; Cloudflare unreachable → `403` (fail closed). Local API calls (seeding, scripts) are exempt.
- **Exemption:** `POST /api/users/first-register` (creates the first admin, then logs in internally) is exempt. Payload's create-first-user view has no login slots, so no widget can render there, and the route only works while zero users exist. Without the exemption the internal login is rejected with `403` and the first admin can never be created.
- **Token gate:** tokens are single use and the widget is reset after every login attempt, so the fetch wrapper never reads a plain variable. It awaits `createTokenGate().take(15_000)` (`src/lib/turnstile/token-gate.ts`, client-safe, unit-tested) for the next fresh token. Without it a Login click before the first token arrived, or a retry 1-2 s after a failed attempt while the reset widget was re-issuing one, went out with no `x-turnstile-token` and got `403 Please complete the security check`. Expired/errored tokens are dropped via `gate.clear()`; after 15 s with no token the request is sent without the header (server returns 403) rather than hanging. Debug tip: with fake credentials, `401` = challenge passed, `403` = challenge failed.
- The site key is read at request time on the server, so it can be changed without a rebuild.

Create the widget (Dashboard → Turnstile → Add widget): name, hostnames = production domain + `localhost`, mode **Managed**. Copy the site key into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Worker var in `cloudflare.config.ts`/dashboard) and store the secret with `npx cf secret put TURNSTILE_SECRET_KEY`. For local testing use Cloudflare's dummy keys (see `.env.example`).

## 3. Caching

| Layer                            | Mechanism                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/_next/static/*` (hashed)       | Served by the assets binding (`runWorkerFirst` excludes it, so no Worker run). vinext emits `_headers` → `public, max-age=31536000, immutable`.                                                                                                                                                                                                                                                      |
| `/api/media/file/:filename` (R2) | `src/app/(payload)/api/media/file/[filename]/route.ts` + `src/lib/cache/r2-edge-cache.ts`: `caches.default` lookup → on miss one R2 read, stored for next time. `ETag` + `If-None-Match` → `304`. `public, max-age=31536000, immutable` (Payload adds `?updatedAt` to bust). Falls back to Payload's handler for keys it can't resolve (e.g. prefixed). `X-Cache: HIT/MISS` shows the path.          |
| Responsive images / avif / webp  | `next/image` → vinext `/_next/image` → Cloudflare Images binding (`IMAGES`), formats from `next.config.ts` `images.formats`.                                                                                                                                                                                                                                                                         |
| Public locale pages              | Cached by vinext's response store: `export const revalidate = 60` on `[locale]` pages + `setRequestLocale` in layout/pages. First hit `X-Vinext-Cache: MISS`, then `HIT`. **They must not match the middleware**: vinext marks every middleware-matched route dynamic (`BYPASS`), and a hand-set public `Cache-Control` also makes the response non-cacheable. So `src/middleware.ts` excludes `/(en | id)/*`(except`forbidden`) in its `matcher`(keep the locale list in sync with`i18n/routing`) and their security headers come from `next.config.ts` `headers()`. |
| `/admin`, `/api`, `/preview`     | Middleware forces `Cache-Control: private, no-store` (media files excepted).                                                                                                                                                                                                                                                                                                                         |
| Security headers                 | `src/config/security-headers.ts` is the single list, applied by the middleware (admin/API/preview/`/`) and by `next.config.ts` `headers()` (locale pages): nosniff, frame, referrer, permissions, COOP, script-neutral CSP, HSTS in production.                                                                                                                                                      |

Purge: media is content-addressed by URL (`?updatedAt`), so no purge is needed. Pages refresh within `revalidate` (60 s); `revalidatePath`/`revalidateTag` purge on demand.
