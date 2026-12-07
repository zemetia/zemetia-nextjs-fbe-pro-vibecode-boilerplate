import type { Access, ClientUser, FieldAccess, PayloadRequest, Where } from 'payload';

import { actorFromSessionUser, resolveActorFromRequest } from '../../lib/authz/actor';
import { canAccess, scopeWhere } from '../../lib/authz/resolve';
import type { AuthzAction } from '../../lib/authz/types';

export const anyone: Access = () => true;

export const isAuthenticated: Access = ({ req }) => Boolean(req.user);

/** Public only sees published documents; authenticated CMS users follow `pages:view` RBAC scope. */
export const publishedOrPagesView: Access = async ({ req }) => {
  if (!req.user) return { _status: { equals: 'published' } };
  const actor = await resolveActorFromRequest(req);
  return scopeWhere(actor, 'pages', 'view', 'createdBy') as boolean | Where;
};

/**
 * Payload Collection/Global `Access` adapter backed by live D1 RBAC resolution.
 * Supports `all` -> `true`, `own` -> `{ [ownerField]: { equals: actor.id } }`, `none` -> `false`.
 */
export const payloadAccess =
  (resource: string, action: AuthzAction, ownerField = 'createdBy'): Access =>
  async ({ req }) => {
    const actor = await resolveActorFromRequest(req);
    return scopeWhere(actor, resource, action, ownerField) as boolean | Where;
  };

/** Field-level access backed by live D1 RBAC resolution. */
export const payloadFieldAccess =
  (resource: string, action: AuthzAction): FieldAccess =>
  async ({ req }) => {
    const actor = await resolveActorFromRequest(req);
    return canAccess(actor, resource, action);
  };

/**
 * Synchronous Payload `admin.hidden` adapter for Collections & Globals.
 * Uses the populated `user.role` from `Users.auth.depth = 1`; if unpopulated, falls back to
 * `false` so Payload's async `access.read` remains the authoritative visibility gate.
 */
export const payloadAdminHidden =
  (resource: string) =>
  ({ user }: { user: ClientUser | PayloadRequest['user'] | null | undefined }): boolean => {
    if (!user) return true;
    const actor = actorFromSessionUser(user);
    if (!actor) {
      // Inactive users are always hidden; unpopulated role defers to async `access.read`.
      const status = (user as { status?: string }).status;
      return Boolean(status && status !== 'active');
    }
    return !canAccess(actor, resource, 'view');
  };
