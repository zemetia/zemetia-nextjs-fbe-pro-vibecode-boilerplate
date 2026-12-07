# Database, CMS & Auth (Payload CMS 3 + D1 + R2)

← [Blueprint INDEX](./INDEX.md)

---

## Stack

| Package                         | Role                                                                  |
| ------------------------------- | --------------------------------------------------------------------- |
| `payload`                       | Headless CMS, Local API, Auth, Admin Studio                           |
| `@payloadcms/db-d1-sqlite`      | Drizzle/SQLite adapter for Cloudflare D1 (Miniflare in local Node)    |
| `@payloadcms/storage-r2`        | Cloudflare R2 object storage for `media` (`alwaysInsertFields: true`) |
| `@payloadcms/richtext-lexical`  | Lexical rich-text editor                                              |
| `@payloadcms/plugin-seo`        | SEO tab & auto-generate helpers                                       |
| `vinext` + `@vinext/cloudflare` | Next.js App Router on Cloudflare Workers (`vite.config.ts`)           |
| `cf`                            | Worker bindings & deployment config (`cloudflare.config.ts`)          |

---

## Runtime Resolution (`src/payload.config.ts`)

`resolveCloudflareEnv()` resolves D1 & R2 bindings in three environments:

1. **Cloudflare Workers**: `await import('cloudflare:workers')` provides `env.D1`, `env.R2`, `env.NEXT_PUBLIC_APP_URL`, and `env.PAYLOAD_SECRET`.
2. **Migration Generation (`PAYLOAD_MIGRATING=true`)**: returns empty stubs so `npx payload migrate:create` builds SQLite DDL without spinning up Miniflare.
3. **Local Node CLI / Seed Scripts**: dynamically imports `miniflare` (`/* @vite-ignore */`) and persists SQLite D1 + R2 state under `.cloudflare/state/v3`.

### Critical Workers Constraints

- **PBKDF2 Iteration Limit**: Workers WebCrypto caps PBKDF2 at 100,000 iterations. `buildConfig()` MUST set `auth: { passwordHashIterations: 100000 }`.
- **Native `sharp` Stub**: `vite.config.ts` stubs `sharp` with `export default undefined` (`stubNativeSharp()`) for Worker bundles, while Node seed scripts still use real `sharp` to generate WebP variants.
- **R2 Media URLs**: Media files are served through `/api/media/file/...`. `cms.mappers.ts` (`relativeMedia()`) strips origin prefixes and `CmsImage.tsx` passes `unoptimized`.

---

## Collections & Globals

| Type       | Slug            | Config                                                                   | Purpose                                                                     |
| ---------- | --------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Collection | `pages`         | [src/collections/Pages.ts](../../src/collections/Pages.ts)               | Localized block page builder, drafts/autosave, `createdBy`                  |
| Collection | `media`         | [src/collections/Media.ts](../../src/collections/Media.ts)               | R2 uploads, folders, focal point/crop, WebP sizes, `createdBy`              |
| Collection | `users`         | [src/collections/Users.ts](../../src/collections/Users.ts)               | Auth (`depth: 1`), `role` relation, `status`, `tokenVersion`, `lastLoginAt` |
| Collection | `roles`         | [src/collections/Roles.ts](../../src/collections/Roles.ts)               | Dynamic RBAC roles, `isSystem`, `isSuperAdmin`, `permissions` JSON          |
| Collection | `audit-logs`    | [src/collections/AuditLogs.ts](../../src/collections/AuditLogs.ts)       | Immutable append-only audit trail                                           |
| Global     | `site-settings` | [src/cms/globals/SiteSettings.ts](../../src/cms/globals/SiteSettings.ts) | Brand identity, contact, socials, announcement                              |
| Global     | `header`        | [src/cms/globals/Header.ts](../../src/cms/globals/Header.ts)             | Primary navigation items, badges, CTA                                       |
| Global     | `footer`        | [src/cms/globals/Footer.ts](../../src/cms/globals/Footer.ts)             | Blurb, link columns, copyright, social toggle                               |

---

## Migrations & Codegen

Committed SQLite migrations live in [src/migrations/](../../src/migrations/) and run automatically in production Workers via `sqliteD1Adapter({ binding: cfEnv.d1, prodMigrations: migrations })`.

```bash
# 1. Regenerate TypeScript types after collection/global changes
npx payload generate:types

# 2. Regenerate importMap.js after admin component/field changes
npx payload generate:importmap

# 3. Create a D1 SQLite migration (set PAYLOAD_MIGRATING=true)
PAYLOAD_MIGRATING=true npx payload migrate:create <migration_name>

# 4. Seed starter pages, globals, and the 4 default RBAC roles
npm run seed:direct
```

**Config import rule:** Files imported by `payload.config.ts` (`src/collections/*`, `src/cms/access/*`, `src/cms/globals/*`, `src/cms/blocks/*`, `src/cms/fields/*`, `src/cms/seed/*`) must use relative imports (not `@/` aliases) so Payload CLI resolves them cleanly.

---

## Authentication & Sessions

- Payload Auth manages HTTP-only signed `payload-token` cookies (`HS256`, key derived from `sha256(PAYLOAD_SECRET).slice(0, 32)`).
- Middleware rate-limiting ([src/proxy/cms-session.ts](../../src/proxy/cms-session.ts)) verifies the cookie with WebCrypto without importing `payload`.
- Server-side authorization ([src/lib/authz/guards.ts](../../src/lib/authz/guards.ts)) reads the live `user` and `role` from D1 via `getAuthzCaller()` (wrapped in `React.cache`) so role changes and `suspended` status take effect immediately.
- `Users.hooks.beforeLogin` blocks non-`active` users (`invited` or `suspended`).
