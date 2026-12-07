# Architecture — 06: 3-Layer Advance RBAC Engine

← [05 — DTO → Service → VO](./05-dto-vo.md) | [ARCHITECTURE.md](../ARCHITECTURE.md) | [Blueprint INDEX](../INDEX.md)

---

## Overview

Authorization is governed by a dynamic, resource-scoped RBAC model stored in D1 (`Roles` + `Users` + `AuditLogs`) and resolved through a single edge-safe registry.

```
Request
  │
  ├── Layer 1: Page & Admin Shell Guards
  │     • Next.js RSC: guardPage(resource, action, locale) / guardLanding(locale)
  │     • Payload Collections & Globals: payloadAccess(resource, action, ownerField) + payloadAdminHidden(resource)
  │     • Admin Sidebar: NavAccessLinks filters by canAccess(actor, resource, 'view')
  │
  ├── Layer 2: API Route Guards
  │     • withApiAuthz(resource, action, handler) / authorizeApi(resource, action)
  │     • Returns 401 (unauthenticated / inactive), 403 (forbidden), or passes { actor, scope, payload }
  │
  └── Layer 3: Domain Service Guards & Anti-Escalation
        • requireServiceAccess(actor, resource, action)
        • assertRecordAccess(actor, resource, action, ownerId)
        • assertGrantableRoleMutation(actor, targetRole, nextPermissions)
        • assertNotLastSuperAdmin(payload, targetUserId)
```

---

## Core Modules (`src/lib/authz/`)

| File                                                  | Environment      | Responsibility                                                                                                                                |
| ----------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [types.ts](../../../src/lib/authz/types.ts)           | Edge / Client    | `ScopeMode`, `AuthzAction`, `PermissionMatrix`, `AuthzActor`                                                                                  |
| [resources.ts](../../../src/lib/authz/resources.ts)   | Edge / Client    | `RESOURCES`, `RESOURCE_GROUPS`, `DEFAULT_ROLE_TEMPLATES`, `ROUTE_RESOURCES`, `LANDING_ORDER`                                                  |
| [resolve.ts](../../../src/lib/authz/resolve.ts)       | Edge / Client    | Pure resolver: `resolvePermission`, `canAccess`, `canAccessPath`, `getLandingPath`, `scopeWhere`, `normalizeMatrixCell`, `isPermissionSubset` |
| [actor.ts](../../../src/lib/authz/actor.ts)           | Server / Client  | Maps session/DB user+role into `AuthzActor` (`resolveActorFromRequest`, `actorFromSessionUser`)                                               |
| [invariants.ts](../../../src/lib/authz/invariants.ts) | Server (Payload) | `ensureDefaultRoles`, `hasOtherActiveSuperAdmin` (safe for `payload.config.ts`)                                                               |
| [guards.ts](../../../src/lib/authz/guards.ts)         | Server (RSC/API) | `getAuthzCaller` (`React.cache`), `guardPage`, `guardLanding`, `withApiAuthz`, Layer 3 assertions                                             |

**Strict boundary:** `resources.ts`, `resolve.ts`, and `types.ts` must never import `payload`, `next/headers`, or `node:*` modules.

---

## Permission Matrix & Invariants

Each resource row stores `{ view: 'none' | 'own' | 'all', create: boolean, edit: 'none' | 'own' | 'all', delete: 'none' | 'own' | 'all' }`:

1. **Fail-closed**: Missing actor, `status !== 'active'`, missing role, or missing matrix cell resolves to `'none'`.
2. **View-write coupling**: Revoking `view` (`'none'`) automatically clears `create`, `edit`, and `delete`. Enabling any write action upgrades `view` from `'none'`.
3. **Locked invariants**:
   - `super-admin` (`isSuperAdmin: true`) has unrestricted bypass (except `readOnly` resources) and cannot be edited or deleted.
   - `isSystem` roles cannot be deleted.
   - `profile` (`locked: true`) remains accessible (`own` view/edit) for every active user.
   - Non-super-admin users cannot edit their own role, change their own status/role, delete themselves, or grant permissions they do not hold (`isPermissionSubset`).
   - The last active `super-admin` user cannot be deactivated, demoted, or deleted.

---

## Audit Trail (`AuditLogs`)

All mutations in `userService` (`user.create`, `user.update`, `user.role_change`, `user.status_change`, `user.delete`) and `roleService` (`role.create`, `role.permissions_update`, `role.reset_default`, `role.delete`) write an immutable record via `auditService.record()`.
