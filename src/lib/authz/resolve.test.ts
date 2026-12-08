import { describe, expect, it } from 'vitest';

import {
  applyCellTransition,
  canAccess,
  canAccessPath,
  DEFAULT_ROLE_TEMPLATES,
  EMPTY_CELL,
  getDefaultRoleTemplate,
  getLandingPath,
  getResource,
  isPermissionSubset,
  matchRouteResource,
  normalizeMatrixCell,
  normalizePermissionMatrix,
  resolvePermission,
  scopeWhere,
} from './index';
import type { AuthzActor } from './types';

function makeActor(slug: string, overrides: Partial<AuthzActor> = {}): AuthzActor {
  const tpl = getDefaultRoleTemplate(slug);
  return {
    id: 7,
    email: `${slug}@example.com`,
    name: slug,
    status: 'active',
    tokenVersion: 1,
    role: tpl
      ? {
          id: 1,
          name: tpl.name,
          slug: tpl.slug,
          isSystem: tpl.isSystem,
          isSuperAdmin: tpl.isSuperAdmin,
          permissions: tpl.permissions,
        }
      : null,
    ...overrides,
  };
}

describe('authz resolver & registry', () => {
  it('defines all 4 built-in role templates', () => {
    expect(DEFAULT_ROLE_TEMPLATES.map((t) => t.slug)).toEqual([
      'super-admin',
      'admin',
      'editor',
      'viewer',
    ]);
  });

  it('fails closed when actor is null, inactive, or missing role', () => {
    expect(resolvePermission(null, 'pages', 'view')).toBe('none');
    expect(
      resolvePermission(makeActor('super-admin', { status: 'suspended' }), 'pages', 'view'),
    ).toBe('none');
    expect(
      resolvePermission(makeActor('super-admin', { status: 'invited' }), 'pages', 'view'),
    ).toBe('none');
    expect(resolvePermission(makeActor('editor', { role: null }), 'pages', 'view')).toBe('none');
    expect(resolvePermission(makeActor('super-admin'), 'unknown-resource', 'view')).toBe('none');
  });

  it('grants full bypass to super-admin while respecting readOnly actions', () => {
    const superAdmin = makeActor('super-admin');
    expect(resolvePermission(superAdmin, 'roles', 'delete')).toBe('all');
    expect(resolvePermission(superAdmin, 'pages', 'edit')).toBe('all');
    expect(resolvePermission(superAdmin, 'audit-logs', 'view')).toBe('all');
    expect(resolvePermission(superAdmin, 'audit-logs', 'delete')).toBe('none');
  });

  it('enforces own vs all scope and converts to Payload scopeWhere', () => {
    const editor = makeActor('editor', { id: 42 });
    expect(resolvePermission(editor, 'pages', 'edit')).toBe('all');
    expect(resolvePermission(editor, 'pages', 'delete')).toBe('own');
    expect(resolvePermission(editor, 'media', 'edit')).toBe('own');
    expect(resolvePermission(editor, 'users', 'view')).toBe('none');

    expect(scopeWhere(editor, 'pages', 'edit')).toBe(true);
    expect(scopeWhere(editor, 'pages', 'delete')).toEqual({ createdBy: { equals: 42 } });
    expect(scopeWhere(editor, 'users', 'view')).toBe(false);
  });

  it('matches routes longest-prefix-first and computes smart landing paths', () => {
    expect(matchRouteResource('/en/admin/user-management')).toBe('users');
    expect(matchRouteResource('/admin/rbac')).toBe('roles');
    expect(matchRouteResource('/admin/collections/pages/12')).toBe('pages');
    expect(matchRouteResource('/admin')).toBe('dashboard');

    const editor = makeActor('editor');
    expect(canAccessPath(editor, '/en/admin/collections/pages')).toBe(true);
    expect(canAccessPath(editor, '/en/admin/user-management')).toBe(false);

    const noDashActor = makeActor('viewer', {
      role: {
        id: 9,
        name: 'Custom',
        slug: 'custom',
        isSystem: false,
        isSuperAdmin: false,
        permissions: normalizePermissionMatrix({
          pages: { view: 'all', create: false, edit: 'none', delete: 'none' },
        }),
      },
    });
    expect(getLandingPath(noDashActor)).toBe('/admin/collections/pages');
  });

  it('enforces matrix cell invariants and locked profile access', () => {
    const pagesDef = getResource('pages');
    const auditDef = getResource('audit-logs');
    const usersDef = getResource('users');

    expect(
      normalizeMatrixCell({ view: 'none', create: true, edit: 'all', delete: 'own' }, pagesDef),
    ).toEqual(EMPTY_CELL);
    expect(
      normalizeMatrixCell({ view: 'all', create: true, edit: 'all', delete: 'all' }, auditDef),
    ).toEqual({
      view: 'all',
      create: false,
      edit: 'none',
      delete: 'none',
    });
    expect(
      normalizeMatrixCell({ view: 'own', create: true, edit: 'own', delete: 'none' }, usersDef),
    ).toEqual({
      view: 'all',
      create: true,
      edit: 'all',
      delete: 'none',
    });

    const upgraded = applyCellTransition(EMPTY_CELL, { edit: 'own' }, pagesDef);
    expect(upgraded).toEqual({ view: 'own', create: false, edit: 'own', delete: 'none' });

    const stripped = applyCellTransition(upgraded, { view: 'none' }, pagesDef);
    expect(stripped).toEqual(EMPTY_CELL);

    const viewer = makeActor('viewer');
    expect(canAccess(viewer, 'profile', 'view')).toBe(true);
    expect(canAccess(viewer, 'profile', 'edit')).toBe(true);
  });

  it('checks permission subset for privilege escalation prevention', () => {
    const editor = makeActor('editor');
    const viewerTpl = getDefaultRoleTemplate('viewer');
    const adminTpl = getDefaultRoleTemplate('admin');

    expect(viewerTpl).toBeDefined();
    expect(adminTpl).toBeDefined();
    if (viewerTpl && adminTpl) {
      expect(isPermissionSubset(viewerTpl.permissions, editor)).toBe(true);
      expect(isPermissionSubset(adminTpl.permissions, editor)).toBe(false);
    }
  });
});
