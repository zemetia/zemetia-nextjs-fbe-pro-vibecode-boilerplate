# Blueprint Index

Cross-linked reference for AI agents. Every path is a backlink. Read this file first; navigate to specific docs via the table below.

---

## Document Map

| File                                                 | Coverage                                                          | Use When                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| [STRUCTURE.md](./STRUCTURE.md)                       | Every file/folder, env vars, barrel exports                       | Finding where something lives                             |
| [ARCHITECTURE.md](./ARCHITECTURE.md)                 | Request lifecycle, provider tree, proxy, RBAC, integration wiring | Debugging system-level issues, adding integrations        |
| [ARCHITECTURE/06-rbac.md](./ARCHITECTURE/06-rbac.md) | 3-Layer RBAC Engine (Page, API, Service), Roles, AuditLogs        | Adding resources, routes, APIs, or RBAC guards            |
| [COMPONENTS.md](./COMPONENTS.md)                     | CVA pattern, four-file rule, shadcn, Storybook, tests             | Building or modifying UI                                  |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)               | `@theme {}` tokens, oklch palette, typography, radius             | Applying styles, adding tokens                            |
| [BEST_PRACTICE.md](./BEST_PRACTICE.md)               | TypeScript constraints, ESLint rules, naming, anti-patterns       | All code changes                                          |
| [I18N.md](./I18N.md)                                 | next-intl routing, translations, navigation, static gen           | Any page or text work                                     |
| [SERVICES.md](./SERVICES.md)                         | ApiClient, interceptors, domain services, Zod schemas             | API calls, validation, error handling                     |
| [STATE.md](./STATE.md)                               | Zustand stores, cookie persistence, storage decision tree         | Global state, persistence                                 |
| [SEO_GEO_LLM.md](./SEO_GEO_LLM.md)                   | SEO metadata, GEO structured data, sitemap, robots, LLMs.txt      | Any public page — read before writing metadata or content |
| [DATABASE.md](./DATABASE.md)                         | Payload CMS 3, D1 SQLite, R2 storage, vinext, migrations, seed    | Any collection, global, auth, migration, or storage work  |
| [KNOWLEDGE.md](./KNOWLEDGE.md)                       | Rules for THIS.md + LEARN.md — the learning system                | Before every task; after every correction or new insight  |

---

## Stack Reference

| Package                     | Version       | Config / Entry                                                                              |
| --------------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| next                        | 16.5.0        | [next.config.ts](../../next.config.ts)                                                      |
| react                       | 19.3.1        | Server Components default                                                                   |
| payload                     | 3.94.2        | [src/payload.config.ts](../../src/payload.config.ts)                                        |
| @payloadcms/db-d1-sqlite    | 3.94.2        | D1 SQLite + Miniflare fallback ([src/migrations/](../../src/migrations/))                   |
| @payloadcms/storage-r2      | 3.94.2        | R2 bucket media storage (`alwaysInsertFields: true`)                                        |
| vinext / @vinext/cloudflare | 1.4.7 / 1.5.0 | [vite.config.ts](../../vite.config.ts) & [cloudflare.config.ts](../../cloudflare.config.ts) |
| typescript                  | 6.0.3         | [tsconfig.json](../../tsconfig.json)                                                        |
| tailwindcss                 | v4            | [src/app/globals.css](../../src/app/globals.css) `@theme {}`                                |
| next-intl                   | 4.16.3        | [src/i18n/routing.ts](../../src/i18n/routing.ts) (`localePrefix: 'always'`)                 |
| zustand                     | 5.1.0         | [src/stores/](../../src/stores/)                                                            |
| sonner                      | 2.0.8         | [src/components/ui/Sonner/](../../src/components/ui/Sonner/)                                |
| zod                         | 4.6.7         | [src/lib/validations/](../../src/lib/validations/)                                          |
| @sentry/nextjs              | 11.23.0       | [sentry.client.config.ts](../../sentry.client.config.ts)                                    |
| posthog-js                  | 1.457.11      | [src/providers/PostHogProvider.tsx](../../src/providers/PostHogProvider.tsx)                |
| lucide-react                | 1.88.0        | paired with shadcn                                                                          |
| storybook                   | 11.0.2        | [.storybook/](../../.storybook/)                                                            |
| vitest                      | 5.1.2         | [vitest.config.ts](../../vitest.config.ts)                                                  |
| eslint                      | 9.39.5        | [eslint.config.mjs](../../eslint.config.mjs)                                                |

---

## Canonical Import Paths

```ts
// Utilities
import { cn } from '@/lib/cn';
import { formatDate, truncate, assertNever } from '@/lib/utils';
import { captureError, captureMessage } from '@/lib/sentry';
import { getCookie, setCookie } from '@/lib/cookies';

// RBAC — edge & client safe (no payload/node imports)
import { RESOURCES, canAccess, resolvePermission, scopeWhere } from '@/lib/authz';

// RBAC — server guards (RSC & API route handlers only)
import { getAuthzCaller, guardPage, guardLanding, withApiAuthz } from '@/lib/authz/guards';

// Validation (Zod v4)
import { emailSchema, passwordSchema, createUserSchema, updateRoleSchema } from '@/lib/validations';

// State
import { useAppStore, createCookieStorage } from '@/stores';

// Hooks
import { useToast, useBreakpoint, useIsMobile, useLocalStorage, toast } from '@/hooks';

// Services (client-safe barrel)
import { apiClient, ApiError, healthService } from '@/services';

// Server-only services (never re-export from @/services)
import { cmsService } from '@/services/cms.service';
import { userService } from '@/services/user.service';
import { roleService } from '@/services/role.service';
import { auditService } from '@/services/audit.service';

// Types — DTOs (service layer only) + VOs (services + pages)
import type { UserDTO, RoleDTO, AuditLogDTO } from '@/types/dtos';
import type { PageVO, SiteSettingsVO, UserVO, RoleVO, AuditLogVO } from '@/types/value-objects';

// i18n — NEVER import from 'next/navigation' in public routes
import { Link, useRouter, usePathname, redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

// UI Components
import { Button, Input, Badge, Card, Typography, Toaster } from '@/components/ui';
import { Header, Footer, PageWrapper } from '@/components/layout';
import { LanguageSwitcher, StructuredData } from '@/components/shared';
```

---

## Hard Constraints

| #   | Rule                                                                                   | Violation                                                            |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1   | `'use client'` only when hook/event/browser-API required                               | Unnecessary client bundle                                            |
| 2   | Public navigation ONLY via `@/i18n/navigation` (`localePrefix: 'always'`)              | `next/navigation` breaks locale context                              |
| 3   | `npm run lint` must exit 0 (zero warnings)                                             | ESLint `--max-warnings 0`                                            |
| 4   | No `setState` inside `useEffect`                                                       | Use `useSyncExternalStore` or event callbacks                        |
| 5   | Public UI colors via design tokens only (`custom.css` handles `(payload)` OKLCH theme) | No raw hex/oklch/Tailwind color utilities in public components       |
| 6   | `import type` for type-only imports                                                    | `@typescript-eslint/consistent-type-imports`                         |
| 7   | `array[n]` returns `T \| undefined`                                                    | `noUncheckedIndexedAccess` — guard with `?.`                         |
| 8   | One `<Toaster />` mount only                                                           | [src/app/[locale]/layout.tsx](../../src/app/%5Blocale%5D/layout.tsx) |
| 9   | `displayName` on every component                                                       | Required for Sentry + DevTools                                       |
| 10  | Sentry/PostHog are no-ops without env vars                                             | Safe to omit in dev                                                  |
| 11  | Use `src/middleware.ts` (`export function middleware`) — NEVER root `proxy.ts`         | Confirmed Next.js 16 Windows/Cloudflare bugs                         |
| 12  | Proxy logic lives in `src/proxy/` — compose in `src/middleware.ts`                     | Keep middleware bundle edge-safe (no `payload` import)               |
| 13  | Cloudflare PBKDF2 limit: `auth.passwordHashIterations: 100000` in `payload.config.ts`  | Worker throws on 600k default                                        |
| 14  | `CmsImage` uses `unoptimized` + `relativeMedia()`                                      | `vinext` `/_next/image` rejects `/api/media/file/...` dynamic routes |
| 15  | Enforce all 3 RBAC layers (`guardPage`/`payloadAccess`, `withApiAuthz`, service guard) | Never rely solely on UI hiding or middleware                         |
| 16  | Regenerate `payload generate:types` & `importMap.js` after schema/admin edits          | Stale `importMap.js` or `payload-types.ts` breaks admin runtime      |

---

## File Creation Checklists

### New UI Component

- [ ] `src/components/ui/ComponentName/ComponentName.tsx` — impl + `displayName`
- [ ] `src/components/ui/ComponentName/ComponentName.stories.tsx` — `satisfies Meta<typeof C>`
- [ ] `src/components/ui/ComponentName/ComponentName.test.tsx` — RTL behavior tests
- [ ] `src/components/ui/ComponentName/index.ts` — barrel only
- [ ] Export from [src/components/ui/index.ts](../../src/components/ui/index.ts)

### New Domain Service

- [ ] `src/types/dtos/<domain>.dto.ts` — raw API shape
- [ ] `src/types/value-objects/<domain>.vo.ts` — client-ready shape
- [ ] Add both to their respective barrel `index.ts`
- [ ] `src/services/<domain>.service.ts` — plain object; enforce `requireServiceAccess`, transform DTO → VO
- [ ] Keep server-only Payload services out of `src/services/index.ts`
- [ ] See [ARCHITECTURE/05-dto-vo.md](./ARCHITECTURE/05-dto-vo.md)

### New RBAC-Protected Resource

- [ ] Register resource in [src/lib/authz/resources.ts](../../src/lib/authz/resources.ts) (`RESOURCES`, `DEFAULT_ROLE_TEMPLATES`, `LANDING_ORDER`)
- [ ] Gate Payload collection/global with `payloadAccess` & `payloadAdminHidden`
- [ ] Gate API routes with `withApiAuthz(resource, action, handler)`
- [ ] Gate service methods with `requireServiceAccess` / `assertRecordAccess`
- [ ] Gate RSC pages with `guardPage(resource, action, locale)`
