import { NextResponse } from 'next/server';
import type * as PayloadModule from 'payload';
import type * as ReactModule from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { headersMock, redirectMock, getPayloadMock } = vi.hoisted(() => ({
  headersMock: vi.fn(async () => new Headers()),
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getPayloadMock: vi.fn(),
}));

vi.mock('../../payload.config', () => ({ default: {} }));
vi.mock('next/headers', () => ({ headers: headersMock }));
vi.mock('next/navigation', () => ({ redirect: redirectMock }));
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof ReactModule>('react');
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});
vi.mock('payload', async () => {
  const actual = await vi.importActual<typeof PayloadModule>('payload');
  return {
    ...actual,
    getPayload: getPayloadMock,
  };
});

import {
  assertGrantableRoleMutation,
  assertNotLastSuperAdmin,
  assertRecordAccess,
  ConflictError,
  ForbiddenError,
  guardLanding,
  guardPage,
  requireServiceAccess,
  UnauthorizedError,
  withApiAuthz,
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

function mockAuthSession(userDoc: Record<string, unknown> | null) {
  const findByID = vi.fn().mockResolvedValue(userDoc);
  getPayloadMock.mockResolvedValue({
    auth: vi.fn().mockResolvedValue({ user: userDoc ? { id: userDoc['id'] } : null }),
    findByID,
    find: vi.fn().mockResolvedValue({ docs: [{ id: 1 }] }),
    count: vi.fn().mockResolvedValue({ totalDocs: 0 }),
  });
}

describe('authz Layer 1/2/3 guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requireServiceAccess throws UnauthorizedError or ForbiddenError', () => {
    expect(() => requireServiceAccess(null, 'pages', 'view')).toThrow(UnauthorizedError);
    expect(() => requireServiceAccess(makeActor('viewer'), 'users', 'view')).toThrow(
      ForbiddenError,
    );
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

    expect(() => assertGrantableRoleMutation(superAdmin, { id: 1, isSuperAdmin: true })).toThrow(
      ForbiddenError,
    );

    expect(() =>
      assertGrantableRoleMutation(customRoleManager, { id: 50, isSuperAdmin: false }),
    ).toThrow(ForbiddenError);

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

    const validSubset = normalizePermissionMatrix({
      pages: { view: 'own', create: false, edit: 'own', delete: 'none' },
    });
    expect(() =>
      assertGrantableRoleMutation(customRoleManager, { id: 99, isSuperAdmin: false }, validSubset),
    ).not.toThrow();
  });

  it('withApiAuthz returns 401 when unauthenticated and 403 when suspended or forbidden', async () => {
    const handler = withApiAuthz('users', 'view', async ({ actor, scope }) =>
      NextResponse.json({ actorId: actor.id, scope }),
    );

    mockAuthSession(null);
    const unauthRes = await handler(new Request('http://localhost/api/admin/users'), {});
    expect(unauthRes.status).toBe(401);

    const viewerTpl = getDefaultRoleTemplate('viewer');
    mockAuthSession({
      id: 3,
      email: 'viewer@example.com',
      name: 'Viewer',
      status: 'active',
      tokenVersion: 1,
      role: { id: 4, ...viewerTpl },
    });
    const forbiddenRes = await handler(new Request('http://localhost/api/admin/users'), {});
    expect(forbiddenRes.status).toBe(403);

    const adminTpl = getDefaultRoleTemplate('admin');
    mockAuthSession({
      id: 2,
      email: 'admin@example.com',
      name: 'Admin',
      status: 'suspended',
      tokenVersion: 1,
      role: { id: 2, ...adminTpl },
    });
    const suspendedRes = await handler(new Request('http://localhost/api/admin/users'), {});
    expect(suspendedRes.status).toBe(401);
  });

  it('withApiAuthz returns 200 with actor + scope and maps AuthzError responses', async () => {
    const editorTpl = getDefaultRoleTemplate('editor');
    mockAuthSession({
      id: 12,
      email: 'editor@example.com',
      name: 'Editor',
      status: 'active',
      tokenVersion: 1,
      role: { id: 3, ...editorTpl },
    });

    const okHandler = withApiAuthz('media', 'edit', async ({ actor, scope }) =>
      NextResponse.json({ actorId: actor.id, scope }),
    );
    const okRes = await okHandler(new Request('http://localhost/api/admin/media'), {});
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ actorId: 12, scope: 'own' });

    const errHandler = withApiAuthz('media', 'edit', async () => {
      throw new ConflictError('Cannot modify');
    });
    const errRes = await errHandler(new Request('http://localhost/api/admin/media'), {});
    expect(errRes.status).toBe(409);
  });

  it('guardPage and guardLanding redirect appropriately and allow permitted actors', async () => {
    mockAuthSession(null);
    await expect(guardPage('users', 'view', 'id')).rejects.toThrow('NEXT_REDIRECT:/admin/login');

    const editorTpl = getDefaultRoleTemplate('editor');
    mockAuthSession({
      id: 7,
      email: 'editor@example.com',
      name: 'Editor',
      status: 'active',
      tokenVersion: 1,
      role: { id: 3, ...editorTpl },
    });
    await expect(guardPage('users', 'view', 'id')).rejects.toThrow('NEXT_REDIRECT:/id/forbidden');
    const allowedActor = await guardPage('pages', 'view', 'en');
    expect(allowedActor.id).toBe(7);

    // Role without dashboard:view redirects via guardLanding to pages
    mockAuthSession({
      id: 8,
      email: 'pagesonly@example.com',
      name: 'Pages Only',
      status: 'active',
      tokenVersion: 1,
      role: {
        id: 9,
        name: 'Pages Only',
        slug: 'pages-only',
        isSystem: false,
        isSuperAdmin: false,
        permissions: normalizePermissionMatrix({
          pages: { view: 'all', create: false, edit: 'none', delete: 'none' },
        }),
      },
    });
    await expect(guardLanding('en')).rejects.toThrow('NEXT_REDIRECT:/admin/collections/pages');
  });

  it('assertNotLastSuperAdmin throws ConflictError when no other active super-admin exists', async () => {
    const fakePayload = {
      find: vi.fn().mockResolvedValue({ docs: [{ id: 1 }] }),
      count: vi
        .fn()
        .mockResolvedValueOnce({ totalDocs: 0 })
        .mockResolvedValueOnce({ totalDocs: 1 }),
    } as unknown as Parameters<typeof assertNotLastSuperAdmin>[0];

    await expect(assertNotLastSuperAdmin(fakePayload, 1)).rejects.toThrow(ConflictError);
    await expect(assertNotLastSuperAdmin(fakePayload, 1)).resolves.toBeUndefined();
  });
});
