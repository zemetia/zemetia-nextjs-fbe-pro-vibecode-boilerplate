# Zemetia Next.js + Payload CMS (Cloudflare Edition)

> Ship production-grade Next.js 16 + Payload CMS 3 applications on Cloudflare Workers (D1, R2, vinext) with strict TypeScript and a 3-layer Advance RBAC Engine.

## Stack

| Layer         | Technology                    | Version |
| ------------- | ----------------------------- | ------- |
| Framework     | Next.js App Router            | 16      |
| Edge Runtime  | vinext + Cloudflare Workers   | 1.x     |
| CMS & Auth    | Payload CMS 3                 | 3.x     |
| Database      | Cloudflare D1 (SQLite)        | —       |
| Media Storage | Cloudflare R2                 | —       |
| Language      | TypeScript strict             | 6       |
| Styling       | Tailwind CSS v4 + OKLCH Admin | v4      |
| i18n          | next-intl                     | v4      |
| Server state  | TanStack Query                | v5      |
| Global state  | Zustand                       | v5      |
| Validation    | Zod                           | v4      |
| Testing       | Vitest + RTL                  | v5      |
| Linting       | ESLint flat config            | v9      |
| Formatting    | Prettier + Tailwind plugin    | v3      |

## What's Included

- **Payload CMS 3 on Cloudflare Workers**:
  - `cloudflare.config.ts` (`cf/config`) + `vite.config.ts` (`vinext`, `stubNativeSharp()`, `responseStoreAdapter()`, `imagesOptimizer()`).
  - `@payloadcms/db-d1-sqlite` with Miniflare D1/R2 local persistence (`.cloudflare/state/v3`) and committed SQLite migrations in `src/migrations/`.
  - `@payloadcms/storage-r2` with focal-point/crop support and WebP variants served via `/api/media/file/...`.
  - Generalized OKLCH Warm Sand + Deep Cobalt Admin Studio theme (`src/app/(payload)/custom.css` & `src/cms/admin/*`).
- **Generic CMS Core**:
  - Collections: `Pages` (blocks, drafts/autosave, live preview, SEO tab, `createdBy`), `Media` (folders, R2, focal point), `Users`, `Roles`, `AuditLogs`.
  - Globals: `SiteSettings`, `Header`, `Footer`.
  - Generic reusable blocks: `Hero`, `Content`, `MediaContent`, `CallToAction`, `Faq`, `Gallery`, `Testimonials`.
  - Strict DTO-to-VO CMS service (`src/services/cms.service.ts`), `/preview` & `/preview/exit` draft routes, and `POST /api/seed` + `npm run seed:direct`.
- **3-Layer Advance RBAC Engine**:
  - Edge-safe resource registry & pure permission resolver (`src/lib/authz/resources.ts`, `resolve.ts`).
  - Dynamic `Roles` with per-resource `{ view, create, edit, delete }` scopes (`none | own | all`), user lifecycle status (`active | invited | suspended`), `tokenVersion` tracking, and append-only `AuditLogs`.
  - Layer 1 Page & Payload guards (`guardPage`, `guardLanding`, `payloadAccess`, `payloadAdminHidden`), Layer 2 API guards (`withApiAuthz`), Layer 3 Service guards (`requireServiceAccess`, `assertRecordAccess`, `assertGrantableRoleMutation`, `assertNotLastSuperAdmin`).
  - Admin Studio UI views: User Management (`/admin/user-management`), Role & RBAC Matrix (`/admin/rbac` + `Roles` field), and Audit Logs (`/admin/audit-logs`).
- **Request, i18n, SEO & Quality**:
  - `src/middleware.ts` + `src/proxy/*` (tiered rate limiting, security headers, `next-intl` `localePrefix: 'always'`).
  - `buildMetadata()`, `<StructuredData>`, dynamic `sitemap.xml`, `robots.txt`, and `/llms.txt`.

---

## Getting Started

### Prerequisites

- Node.js `>=26.14.0` (Node 26 required for `cf/config` / `vinext-cloudflare deploy`)
- npm 10+

### Install & Environment

```bash
git clone <repository-url>
cd template-nextjs
npm install
cp .env.example .env.local
```

Minimum `.env.local`:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=MyApp
PAYLOAD_SECRET=replace-with-32-plus-char-secret
SEED_SECRET=replace-with-32-plus-char-secret
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=change-me-strong-password
```

### Commands

```bash
# Payload & Codegen
npx payload generate:types
npx payload generate:importmap
PAYLOAD_MIGRATING=true npx payload migrate:create <name>
npm run seed:direct

# Quality
npm run lint          # ESLint (--max-warnings 0)
npm run type-check    # TypeScript — no emit
npm run format:check  # Prettier
npm run test:run      # Vitest + RTL

# Cloudflare Build & Deploy (Node 26+)
npm run build:vinext  # vite build
npm run deploy        # vinext-cloudflare deploy
```

Built by [Zemetia](https://zemetia.id) · MIT
