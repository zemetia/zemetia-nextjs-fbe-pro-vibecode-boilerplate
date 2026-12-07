import { describe, expect, it, vi } from 'vitest';

vi.mock('../../payload.config', () => ({ default: {} }));
vi.mock('next/headers', () => ({ headers: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import {
  assertGrantableRoleMutation,
  assertRecordAccess,
  ForbiddenError,
  requireServiceAccess,
  UnauthorizedError,
} from './guards';
import { getDefaultRoleTemplate } from './resources';
import { normalizePermissionMatrix } from './resolve';
import type { AuthzActor } from './types';

function makeActor(slug: string, id = 10): AuthzActor {
  const tpl = getDefaultRoleTemplate(slug);
  if (!tpl) throw new Error(`Missing template ${slug}`);
  return {
    id,
    email: `${slug}@example.com`,
    name: slug,
    status: 'active',
    tokenVersion: 1,
    role: {
      id: slug === 'super-admin' ? 1 : slug === 'admin' ? 2 : 3,
      name: tpl.name,
      slug: tpl.slug,
      isSystem: tpl.isSystem,
      isSuperAdmin: tpl.isSuperAdmin,
      permissions: tpl.permissions,
    },
  };
}

describe('authz Layer 3 service guards', () => {
  it('requireServiceAccess throws UnauthorizedError or ForbiddenError', () => {
    expect(() => requireServiceAccess(null, 'pages', 'view')).toThrow(UnauthorizedError);
    expect(() => requireServiceAccess(makeActor('viewer'), 'users', 'view')).toThrow(ForbiddenError);
    expect(requireServiceAccess(makeActor('editor'), 'media', 'edit')).toBe('own');
  });

  it('assertRecordAccess enforces own vs all scope', () => {
    const editor = makeActor('editor', 10);
    const admin = makeActor('admin', 20);

    expect(() => assertRecordAccess(editor, 'media', 'edit', 10)).not.toThrow();
    expect(() => assertRecordAccess(editor, 'media', 'edit', { id: 10 })).not.toThrow();
    expect(() => assertRecordAccess(editor, 'media', 'edit', 99)).toThrow(ForbiddenError);
    expect(() => assertRecordAccess(admin, 'media', 'edit', 99)).not.toThrow();
  });

  it('assertGrantableRoleMutation prevents super-admin edits, self-role edits, and escalation', () => {
    const superAdmin = makeActor('super-admin', 1);
    const customRoleManager: AuthzActor = {
      id: 5,
      email: 'mgr@example.com',
      name: 'Manager',
      status: 'active',
      tokenVersion: 1,
      role: {
        id: 50,
        name: 'Role Manager',
        slug: 'role-manager',
        isSystem: false,
        isSuperAdmin: false,
        permissions: normalizePermissionMatrix({
          roles: { view: 'all', create: true, edit: 'all', delete: 'none' },
          pages: { view: 'all', create: true, edit: 'own', delete: 'none' },
        }),
      },
    };

    // Locked Super Admin role cannot be mutated even by super-admin
    expect(() =>
      assertGrantableRoleMutation(superAdmin, { id: 1, isSuperAdmin: true }),
    ).toThrow(ForbiddenError);

    // Non-super-admin cannot edit their own role
    expect(() =>
      assertGrantableRoleMutation(customRoleManager, { id: 50, isSuperAdmin: false }),
    ).toThrow(ForbiddenError);

    // Non-super-admin cannot grant permissions they do not hold (`users:create`)
    const escalatedMatrix = normalizePermissionMatrix({
      users: { view: 'all', create: true, edit: 'all', delete: 'all' },
    });
    expect(() =>
      assertGrantableRoleMutation(
        customRoleManager,
        { id: 99, isSuperAdmin: false },
        escalatedMatrix,
      ),
    ).toThrow(ForbiddenError);

    // Non-super-admin CAN grant a strict subset of permissions they hold
    const validSubset = normalizePermissionMatrix({
      pages: { view: 'own', create: false, edit: 'own', delete: 'none' },
    });
    expect(() =>
      assertGrantableRoleMutation(
        customRoleManager,
        { id: 99, isSuperAdmin: false },
        validSubset,
      ),
    ).not.toThrow();
  });
});
