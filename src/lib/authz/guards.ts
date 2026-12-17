import config from '../../payload.config';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { getPayload, type Payload, type PayloadRequest } from 'payload';
import { cache } from 'react';
import type { z } from 'zod';

import { actorFromSessionUser, resolveActorByUserId } from './actor';
import { hasOtherActiveSuperAdmin } from './invariants';
import { canAccess, getLandingPath, isPermissionSubset, resolvePermission } from './resolve';
import type { AuthzAction, AuthzActor, AuthzRole, PermissionMatrix, ScopeMode } from './types';

export class AuthzError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class UnauthorizedError extends AuthzError {
  constructor(message = 'Authentication required') {
    super(401, message);
  }
}

export class ForbiddenError extends AuthzError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, message);
  }
}

export class NotFoundError extends AuthzError {
  constructor(message = 'Resource not found') {
    super(404, message);
  }
}

export class ConflictError extends AuthzError {
  constructor(message = 'Conflict') {
    super(409, message);
  }
}

export class ValidationError extends AuthzError {
  constructor(message = 'Invalid input') {
    super(400, message);
  }
}

/**
 * Per-request cached caller resolution (React `cache` — never cross-request).
 * Reads the live user + populated role from D1 once per request, so role/status updates apply immediately.
 */
export const getAuthzCaller = cache(async (): Promise<AuthzActor | null> => {
  const hdrs = await headers();
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: hdrs });
  if (!user) return null;
  // `payload.auth` already loaded the user with its role populated (auth depth 1): reuse it.
  return actorFromSessionUser(user) ?? resolveActorByUserId(payload, user.id);
});

// ─── Layer 1: Page Guards ──────────────────────────────────────────────────────

export async function guardPage(
  resource: string,
  action: AuthzAction = 'view',
  locale = 'en',
): Promise<AuthzActor> {
  const actor = await getAuthzCaller();
  if (!actor) {
    redirect('/admin/login');
  }
  if (!canAccess(actor, resource, action)) {
    redirect(`/${locale}/forbidden`);
  }
  return actor;
}

export async function guardLanding(locale = 'en'): Promise<AuthzActor> {
  const actor = await getAuthzCaller();
  if (!actor) {
    redirect('/admin/login');
  }
  if (!canAccess(actor, 'dashboard', 'view')) {
    const landing = getLandingPath(actor);
    const target = landing === '/admin/forbidden' ? `/${locale}/forbidden` : landing;
    redirect(target as Parameters<typeof redirect>[0]);
  }
  return actor;
}

export async function currentUserCan(
  resource: string,
  action: AuthzAction = 'view',
): Promise<boolean> {
  const actor = await getAuthzCaller();
  return canAccess(actor, resource, action);
}

// ─── Layer 2: API Guards ───────────────────────────────────────────────────────

export interface ApiAuthzContext {
  actor: AuthzActor;
  scope: Exclude<ScopeMode, 'none'>;
  payload: Payload;
}

export type AuthorizeApiResult =
  ({ ok: true } & ApiAuthzContext) | { ok: false; response: NextResponse };

export async function authorizeApi(
  resource: string,
  action: AuthzAction,
): Promise<AuthorizeApiResult> {
  const [actor, payload] = await Promise.all([getAuthzCaller(), getPayload({ config })]);
  if (!actor) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const scope = resolvePermission(actor, resource, action);
  if (scope === 'none') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }

  return { ok: true, actor, scope, payload };
}

export function parsePositiveId(raw: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ValidationError('Invalid numeric ID');
  }
  return num;
}

export async function parseJsonBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError('Invalid JSON payload');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Validation failed';
    throw new ValidationError(firstIssue);
  }
  return parsed.data;
}

export function withApiAuthz<TContext = unknown>(
  resource: string,
  action: AuthzAction,
  handler: (
    ctx: ApiAuthzContext & { request: Request },
    routeContext: TContext,
  ) => Promise<Response> | Response,
) {
  return async (request: Request, routeContext: TContext): Promise<Response> => {
    const auth = await authorizeApi(resource, action);
    if (!auth.ok) return auth.response;

    try {
      return await handler(
        { actor: auth.actor, scope: auth.scope, payload: auth.payload, request },
        routeContext,
      );
    } catch (error) {
      if (error instanceof AuthzError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
  };
}

// ─── Layer 3: Service Guards & Anti-Escalation Invariants ──────────────────────

export function requireServiceAccess(
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
): Exclude<ScopeMode, 'none'> {
  if (!actor || actor.status !== 'active') {
    throw new UnauthorizedError();
  }
  const scope = resolvePermission(actor, resource, action);
  if (scope === 'none') {
    throw new ForbiddenError(`Missing permission for ${resource}:${action}`);
  }
  return scope;
}

export function assertRecordAccess(
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
  ownerId: number | { id?: number } | null | undefined,
): void {
  const scope = requireServiceAccess(actor, resource, action);
  if (scope === 'all') return;

  const resolvedOwnerId = typeof ownerId === 'object' && ownerId !== null ? ownerId.id : ownerId;
  if (typeof resolvedOwnerId !== 'number' || resolvedOwnerId !== actor?.id) {
    throw new ForbiddenError('Record is outside your ownership scope');
  }
}

export function assertGrantableRoleMutation(
  actor: AuthzActor | null | undefined,
  targetRole: Pick<AuthzRole, 'id' | 'isSuperAdmin'>,
  nextPermissions?: PermissionMatrix,
): void {
  if (!actor || actor.status !== 'active') {
    throw new UnauthorizedError();
  }
  if (targetRole.isSuperAdmin) {
    throw new ForbiddenError('Super Admin role permissions are locked');
  }
  if (!actor.role?.isSuperAdmin && actor.role?.id === targetRole.id) {
    throw new ForbiddenError('You cannot modify your own role');
  }
  if (nextPermissions && !actor.role?.isSuperAdmin && !isPermissionSubset(nextPermissions, actor)) {
    throw new ForbiddenError('Cannot grant permissions beyond your own role');
  }
}

export async function assertNotLastSuperAdmin(
  payload: Payload,
  targetUserId: number,
  req?: PayloadRequest,
): Promise<void> {
  const hasOther = await hasOtherActiveSuperAdmin(payload, targetUserId, req);
  if (!hasOther) {
    throw new ConflictError('Cannot deactivate, demote, or delete the last active Super Admin');
  }
}
