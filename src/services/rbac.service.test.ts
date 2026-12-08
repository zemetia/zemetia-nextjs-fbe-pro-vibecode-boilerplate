import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@payload-config', () => ({ default: {} }));
vi.mock('next/headers', () => ({ headers: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

import { ConflictError, ForbiddenError } from '@/lib/authz/guards';
import { getDefaultRoleTemplate } from '@/lib/authz/resources';
import { normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { AuthzActor } from '@/lib/authz/types';

import { roleService } from './role.service';
import { userService } from './user.service';

function makeActor(slug: string, id = 1): AuthzActor {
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

describe('RBAC domain services (Layer 3 + AuditLogs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('userService prevents self-role change, self-suspend, and self-delete', async () => {
    const admin = makeActor('admin', 20);
    const adminTpl = getDefaultRoleTemplate('admin');
    const mockPayload = {
      findByID: vi.fn().mockResolvedValue({
        id: 20,
        name: 'Admin',
        email: 'admin@example.com',
        status: 'active',
        tokenVersion: 1,
        role: { id: 2, ...adminTpl },
      }),
    } as unknown as Parameters<typeof userService.update>[4];

    await expect(userService.updateRole(admin, 20, 3, {}, mockPayload)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(userService.updateStatus(admin, 20, 'suspended', {}, mockPayload)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(userService.delete(admin, 20, {}, mockPayload)).rejects.toThrow(ForbiddenError);
  });

  it('userService blocks non-super-admin from assigning or modifying super-admin', async () => {
    const admin = makeActor('admin', 20);
    const superTpl = getDefaultRoleTemplate('super-admin');
    const editorTpl = getDefaultRoleTemplate('editor');

    const mockPayload = {
      findByID: vi.fn().mockImplementation(async ({ collection, id }) => {
        if (collection === 'users') {
          return {
            id,
            name: 'Target',
            email: 'target@example.com',
            status: 'active',
            tokenVersion: 1,
            role: id === 1 ? { id: 1, ...superTpl } : { id: 3, ...editorTpl },
          };
        }
        return id === 1 ? { id: 1, ...superTpl } : { id: 3, ...editorTpl };
      }),
    } as unknown as Parameters<typeof userService.update>[4];

    await expect(userService.updateRole(admin, 99, 1, {}, mockPayload)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(userService.updateStatus(admin, 1, 'suspended', {}, mockPayload)).rejects.toThrow(
      ForbiddenError,
    );
    await expect(userService.delete(admin, 1, {}, mockPayload)).rejects.toThrow(ForbiddenError);
  });

  it('userService prevents deleting the last active super-admin', async () => {
    const superAdmin = makeActor('super-admin', 1);
    const superTpl = getDefaultRoleTemplate('super-admin');

    const mockPayload = {
      findByID: vi.fn().mockResolvedValue({
        id: 2,
        name: 'Other Super',
        email: 'other@example.com',
        status: 'active',
        tokenVersion: 1,
        role: { id: 1, ...superTpl },
      }),
      find: vi.fn().mockResolvedValue({ docs: [{ id: 1 }] }),
      count: vi.fn().mockResolvedValue({ totalDocs: 0 }),
    } as unknown as Parameters<typeof userService.delete>[3];

    await expect(userService.delete(superAdmin, 2, {}, mockPayload)).rejects.toThrow(ConflictError);
  });

  it('roleService enforces anti-escalation and records audit logs on permission update', async () => {
    const superAdmin = makeActor('super-admin', 1);
    const editorTpl = getDefaultRoleTemplate('editor');
    const createMock = vi.fn().mockResolvedValue({ id: 100 });
    const updateMock = vi.fn().mockResolvedValue({
      id: 3,
      name: 'Editor',
      slug: 'editor',
      description: 'Updated',
      isSystem: true,
      isSuperAdmin: false,
      permissions: editorTpl?.permissions ?? {},
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const mockPayload = {
      findByID: vi.fn().mockResolvedValue({
        id: 3,
        name: 'Editor',
        slug: 'editor',
        isSystem: true,
        isSuperAdmin: false,
        permissions: editorTpl?.permissions ?? {},
      }),
      update: updateMock,
      count: vi.fn().mockResolvedValue({ totalDocs: 2 }),
      create: createMock,
    } as unknown as Parameters<typeof roleService.updatePermissions>[4];

    const updated = await roleService.updatePermissions(
      superAdmin,
      3,
      {
        description: 'Updated',
        permissions: normalizePermissionMatrix({
          pages: { view: 'all', create: true, edit: 'all', delete: 'own' },
        }),
      },
      { ip: '127.0.0.1' },
      mockPayload,
    );

    expect(updated.userCount).toBe(2);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'audit-logs',
        data: expect.objectContaining({
          action: 'role.permissions_update',
          targetType: 'role',
          targetId: '3',
        }),
      }),
    );
  });

  it('roleService.list supports pagination and search query parameters', async () => {
    const superAdmin = makeActor('super-admin', 1);
    const findMock = vi.fn().mockImplementation(async ({ collection }) => {
      if (collection === 'roles') {
        return {
          docs: [
            {
              id: 3,
              name: 'Editor',
              slug: 'editor',
              description: 'Edits pages',
              isSystem: true,
              isSuperAdmin: false,
              permissions: {},
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
            },
          ],
          totalDocs: 5,
          page: 2,
          limit: 2,
          totalPages: 3,
          hasNextPage: true,
          hasPrevPage: true,
        };
      }
      return { docs: [{ role: 3 }, { role: 3 }] };
    });

    const mockPayload = { find: findMock } as unknown as Parameters<typeof roleService.list>[2];
    const result = await roleService.list(
      superAdmin,
      { page: 2, limit: 2, search: 'edit' },
      mockPayload,
    );

    expect(findMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'roles',
        page: 2,
        limit: 2,
        where: expect.objectContaining({ or: expect.any(Array) }),
      }),
    );
    expect(result).toMatchObject({
      totalDocs: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
    expect(result.items[0]?.userCount).toBe(2);
  });
});
