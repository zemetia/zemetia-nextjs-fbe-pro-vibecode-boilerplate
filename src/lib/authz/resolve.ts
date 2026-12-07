import { getResource, LANDING_ORDER, RESOURCES, ROUTE_RESOURCES } from './resources';
import type {
  AuthzAction,
  AuthzActor,
  PermissionMatrix,
  ResourceDef,
  ResourcePermissionCell,
  ScopeMode,
} from './types';

export const EMPTY_CELL: ResourcePermissionCell = {
  view: 'none',
  create: false,
  edit: 'none',
  delete: 'none',
};

export function fullCellForResource(def?: ResourceDef): ResourcePermissionCell {
  if (def?.readOnly) {
    return { view: 'all', create: false, edit: 'none', delete: 'none' };
  }
  return { view: 'all', create: true, edit: 'all', delete: 'all' };
}

const SCOPE_RANK: Record<ScopeMode, number> = {
  none: 0,
  own: 1,
  all: 2,
};

function sanitizeScope(scope: unknown, supportsOwnScope: boolean): ScopeMode {
  if (scope === 'all') return 'all';
  if (scope === 'own') return supportsOwnScope ? 'own' : 'all';
  return 'none';
}

/**
 * Enforces structural invariants on a single permission cell:
 * - Read-only resources cannot have `create`, `edit`, or `delete`
 * - Resources with `supportsOwnScope: false` map `'own'` to `'all'`
 * - Revoking `view` (`'none'`) automatically revokes `create`, `edit`, and `delete`
 * - Locked resources (`profile`) retain at least `'own'` view/edit access
 */
export function normalizeMatrixCell(
  raw: Partial<ResourcePermissionCell> | null | undefined,
  def?: ResourceDef,
): ResourcePermissionCell {
  const supportsOwn = def?.supportsOwnScope ?? false;
  const readOnly = def?.readOnly ?? false;
  const locked = def?.locked ?? false;

  let view = sanitizeScope(raw?.view, supportsOwn);
  let create = readOnly ? false : Boolean(raw?.create);
  let edit = readOnly ? ('none' as ScopeMode) : sanitizeScope(raw?.edit, supportsOwn);
  let del = readOnly ? ('none' as ScopeMode) : sanitizeScope(raw?.delete, supportsOwn);

  if (locked) {
    if (view === 'none') view = 'own';
    if (edit === 'none') edit = 'own';
    create = false;
    del = 'none';
  }

  if (view === 'none') {
    create = false;
    edit = 'none';
    del = 'none';
  }

  return { view, create, edit, delete: del };
}

/**
 * Applies a UI cell patch while enforcing interactive view <-> write coupling:
 * - Setting `view` to `'none'` clears `create`, `edit`, `delete`
 * - Enabling `create`, `edit`, or `delete` upgrades `view` from `'none'` to `'own'` or `'all'`
 */
export function applyCellTransition(
  prev: ResourcePermissionCell,
  patch: Partial<ResourcePermissionCell>,
  def?: ResourceDef,
): ResourcePermissionCell {
  const next: ResourcePermissionCell = {
    view: patch.view ?? prev.view,
    create: patch.create ?? prev.create,
    edit: patch.edit ?? prev.edit,
    delete: patch.delete ?? prev.delete,
  };

  if (patch.view === 'none') {
    return normalizeMatrixCell({ view: 'none', create: false, edit: 'none', delete: 'none' }, def);
  }

  const writeRequested =
    (patch.create === true && next.view === 'none') ||
    (patch.edit !== undefined && patch.edit !== 'none' && next.view === 'none') ||
    (patch.delete !== undefined && patch.delete !== 'none' && next.view === 'none');

  if (writeRequested) {
    const wantsAll =
      !def?.supportsOwnScope ||
      patch.create === true ||
      patch.edit === 'all' ||
      patch.delete === 'all';
    next.view = wantsAll ? 'all' : 'own';
  }

  return normalizeMatrixCell(next, def);
}

/** Normalizes an arbitrary JSON matrix against the canonical `RESOURCES` registry. */
export function normalizePermissionMatrix(
  raw: Record<string, Partial<ResourcePermissionCell> | undefined> | null | undefined,
): PermissionMatrix {
  const normalized: PermissionMatrix = {};
  for (const def of RESOURCES) {
    normalized[def.key] = normalizeMatrixCell(raw?.[def.key], def);
  }
  return normalized;
}

/**
 * Resolves the effective scope for `(actor, resource, action)`.
 * Fail-safe: returns `'none'` when unauthenticated, inactive, missing role, or unknown resource.
 */
export function resolvePermission(
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
): ScopeMode {
  if (!actor || actor.status !== 'active' || !actor.role) return 'none';

  const def = getResource(resource);
  if (!def) return 'none';

  if (actor.role.isSuperAdmin) {
    return def.readOnly && action !== 'view' ? 'none' : 'all';
  }

  const rawCell = actor.role.permissions[resource];
  const cell = normalizeMatrixCell(rawCell, def);

  if (action === 'create') {
    return cell.create ? 'all' : 'none';
  }
  return cell[action];
}

export const getScope = (
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
): ScopeMode => resolvePermission(actor, resource, action);

export const canAccess = (
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
): boolean => resolvePermission(actor, resource, action) !== 'none';

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split('?')[0]?.split('#')[0] ?? '/';
  const withoutLocale = withoutQuery.replace(/^\/(?:en|id)(?=\/|$)/, '') || '/';
  return withoutLocale.length > 1 ? withoutLocale.replace(/\/+$/, '') : withoutLocale;
}

export function matchRouteResource(pathname: string): string | null {
  const normalized = normalizePathname(pathname);
  for (const entry of ROUTE_RESOURCES) {
    if (normalized === entry.prefix || normalized.startsWith(`${entry.prefix}/`)) {
      return entry.resource;
    }
  }
  return null;
}

export function canAccessPath(actor: AuthzActor | null | undefined, pathname: string): boolean {
  if (!actor || actor.status !== 'active' || !actor.role) return false;
  const resource = matchRouteResource(pathname);
  if (!resource) return false;
  return canAccess(actor, resource, 'view');
}

export function getLandingPath(actor: AuthzActor | null | undefined): string {
  if (!actor || actor.status !== 'active' || !actor.role) return '/admin/login';
  for (const candidate of LANDING_ORDER) {
    if (canAccess(actor, candidate.resource, 'view')) {
      return candidate.path;
    }
  }
  return '/admin/forbidden';
}

export type PayloadScopeWhere = boolean | Record<string, { equals: number }>;

/** Converts an RBAC decision into a Payload `Access` / `Where` filter. */
export function scopeWhere(
  actor: AuthzActor | null | undefined,
  resource: string,
  action: AuthzAction,
  ownerField = 'createdBy',
): PayloadScopeWhere {
  const scope = resolvePermission(actor, resource, action);
  if (scope === 'none' || !actor) return false;
  if (scope === 'all') return true;
  return { [ownerField]: { equals: actor.id } };
}

/** Returns true if every permission in `candidate` is within `actor`'s own effective permissions. */
export function isPermissionSubset(
  candidate: PermissionMatrix,
  actor: AuthzActor | null | undefined,
): boolean {
  if (!actor || actor.status !== 'active' || !actor.role) return false;
  if (actor.role.isSuperAdmin) return true;

  for (const def of RESOURCES) {
    const targetCell = normalizeMatrixCell(candidate[def.key], def);
    if (SCOPE_RANK[targetCell.view] > SCOPE_RANK[resolvePermission(actor, def.key, 'view')]) {
      return false;
    }
    if (targetCell.create && !canAccess(actor, def.key, 'create')) {
      return false;
    }
    if (SCOPE_RANK[targetCell.edit] > SCOPE_RANK[resolvePermission(actor, def.key, 'edit')]) {
      return false;
    }
    if (SCOPE_RANK[targetCell.delete] > SCOPE_RANK[resolvePermission(actor, def.key, 'delete')]) {
      return false;
    }
  }
  return true;
}

export function summarizeAccessibleResources(
  actor: AuthzActor | null | undefined,
): PermissionMatrix {
  const summary: PermissionMatrix = {};
  for (const def of RESOURCES) {
    summary[def.key] = {
      view: resolvePermission(actor, def.key, 'view'),
      create: canAccess(actor, def.key, 'create'),
      edit: resolvePermission(actor, def.key, 'edit'),
      delete: resolvePermission(actor, def.key, 'delete'),
    };
  }
  return summary;
}
