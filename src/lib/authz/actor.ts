import type { Payload, PayloadRequest } from 'payload';

import { normalizePermissionMatrix } from './resolve';
import type { AuthzActor, AuthzRole, ResourcePermissionCell, UserStatus } from './types';

type RawRoleLike = {
  id: number;
  name?: string | null;
  slug?: string | null;
  isSystem?: boolean | null;
  isSuperAdmin?: boolean | null;
  permissions?: unknown;
};

type RawUserLike = {
  id: number;
  email?: string | null;
  name?: string | null;
  status?: string | null;
  tokenVersion?: number | null;
  role?: number | RawRoleLike | null;
};

function parseStatus(value: unknown): UserStatus {
  if (value === 'invited' || value === 'suspended') return value;
  return 'active';
}

function toAuthzRole(raw: RawRoleLike | null | undefined): AuthzRole | null {
  if (!raw || typeof raw.id !== 'number') return null;
  const rawPerms =
    raw.permissions && typeof raw.permissions === 'object' && !Array.isArray(raw.permissions)
      ? (raw.permissions as Record<string, Partial<ResourcePermissionCell> | undefined>)
      : {};
  return {
    id: raw.id,
    name: raw.name?.trim() || raw.slug || 'Role',
    slug: raw.slug || `role-${raw.id}`,
    isSystem: Boolean(raw.isSystem),
    isSuperAdmin: Boolean(raw.isSuperAdmin),
    permissions: normalizePermissionMatrix(rawPerms),
  };
}

/** Synchronous conversion when `user.role` is already populated (e.g. `auth.depth = 1`). */
export function actorFromSessionUser(user: unknown): AuthzActor | null {
  if (!user || typeof user !== 'object') return null;
  const u = user as RawUserLike;
  if (typeof u.id !== 'number') return null;
  const status = parseStatus(u.status);
  if (status !== 'active') return null;
  if (!u.role || typeof u.role !== 'object') return null;

  return {
    id: u.id,
    email: u.email ?? '',
    name: u.name ?? '',
    status,
    tokenVersion: typeof u.tokenVersion === 'number' ? u.tokenVersion : 1,
    role: toAuthzRole(u.role),
  };
}

const REQ_ACTOR_KEY = '__authzActorPromise';

/**
 * Resolves a live `AuthzActor` from D1 for the given Payload `req.user`,
 * caching the lookup on `req.context` so repeated access checks in the same request
 * hit the database at most once.
 */
export async function resolveActorFromRequest(req: PayloadRequest): Promise<AuthzActor | null> {
  if (!req.user) return null;

  const ctx = req.context as Record<string, unknown> | undefined;
  const cached = ctx?.[REQ_ACTOR_KEY] as Promise<AuthzActor | null> | undefined;
  if (cached) return cached;

  // `req.user` was just loaded from D1 by Payload's auth (depth 1, role populated), so it is as
  // fresh as a second lookup would be. Only fall back to the DB when the role isn't populated.
  const fromSession = actorFromSessionUser(req.user);
  const promise = fromSession
    ? Promise.resolve(fromSession)
    : resolveActorByUserId(req.payload, req.user.id, req);
  if (ctx) ctx[REQ_ACTOR_KEY] = promise;
  return promise;
}

export async function resolveActorByUserId(
  payload: Payload,
  userId: number,
  req?: PayloadRequest,
): Promise<AuthzActor | null> {
  const user = (await payload
    .findByID({
      collection: 'users',
      id: userId,
      depth: 1,
      overrideAccess: true,
      ...(req ? { req } : {}),
    })
    .catch(() => null)) as RawUserLike | null;

  if (!user) return null;
  const status = parseStatus(user.status);
  if (status !== 'active') return null;

  let roleObj: RawRoleLike | null = null;
  if (user.role && typeof user.role === 'object') {
    roleObj = user.role;
  } else if (typeof user.role === 'number') {
    roleObj = (await payload
      .findByID({
        collection: 'roles',
        id: user.role,
        depth: 0,
        overrideAccess: true,
        ...(req ? { req } : {}),
      })
      .catch(() => null)) as RawRoleLike | null;
  }

  return {
    id: user.id,
    email: user.email ?? '',
    name: user.name ?? '',
    status,
    tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 1,
    role: toAuthzRole(roleObj),
  };
}
