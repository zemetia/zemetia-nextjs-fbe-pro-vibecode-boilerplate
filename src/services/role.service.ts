import config from '@payload-config';
import { getPayload, type Payload, type Where } from 'payload';

import {
  assertGrantableRoleMutation,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  requireServiceAccess,
  ValidationError,
} from '@/lib/authz/guards';
import { getDefaultRoleTemplate } from '@/lib/authz/resources';
import { isPermissionSubset, normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { AuthzActor, PermissionMatrix } from '@/lib/authz/types';
import type { CreateRoleInput, ListRolesQuery, UpdateRoleInput } from '@/lib/validations';
import type { Role } from '@/payload-types';
import type { RoleListVO, RoleVO } from '@/types/value-objects';

import { auditService } from './audit.service';

function toRoleVO(doc: Role, userCount = 0): RoleVO {
  const rawPerms =
    doc.permissions && typeof doc.permissions === 'object' && !Array.isArray(doc.permissions)
      ? (doc.permissions as PermissionMatrix)
      : {};
  return {
    id: doc.id,
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? '',
    isSystem: Boolean(doc.isSystem),
    isSuperAdmin: Boolean(doc.isSuperAdmin),
    hasDefaultTemplate: Boolean(getDefaultRoleTemplate(doc.slug)),
    permissions: normalizePermissionMatrix(rawPerms),
    userCount,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const roleService = {
  async list(
    actor: AuthzActor,
    query: Partial<ListRolesQuery> = {},
    payloadClient?: Payload,
  ): Promise<RoleListVO> {
    requireServiceAccess(actor, 'roles', 'view');
    const payload = payloadClient ?? (await getPayload({ config }));

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const where: Where | undefined = query.search
      ? {
          or: [
            { name: { contains: query.search } },
            { slug: { contains: query.search } },
            { description: { contains: query.search } },
          ],
        }
      : undefined;

    const [rolesRes, usersRes] = await Promise.all([
      payload.find({
        collection: 'roles',
        page,
        limit,
        sort: 'id',
        depth: 0,
        overrideAccess: true,
        ...(where ? { where } : {}),
      }),
      payload.find({
        collection: 'users',
        select: { role: true },
        limit: 1000,
        depth: 0,
        overrideAccess: true,
      }),
    ]);

    const counts = new Map<number, number>();
    for (const u of usersRes.docs) {
      const roleId = typeof u.role === 'number' ? u.role : u.role?.id;
      if (typeof roleId === 'number') {
        counts.set(roleId, (counts.get(roleId) ?? 0) + 1);
      }
    }

    return {
      items: rolesRes.docs.map((doc) => toRoleVO(doc, counts.get(doc.id) ?? 0)),
      totalDocs: rolesRes.totalDocs,
      page: rolesRes.page ?? page,
      limit: rolesRes.limit,
      totalPages: rolesRes.totalPages,
      hasNextPage: rolesRes.hasNextPage,
      hasPrevPage: rolesRes.hasPrevPage,
    };
  },

  async getById(actor: AuthzActor, id: number, payloadClient?: Payload): Promise<RoleVO> {
    requireServiceAccess(actor, 'roles', 'view');
    const payload = payloadClient ?? (await getPayload({ config }));
    const doc = await payload
      .findByID({ collection: 'roles', id, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!doc) throw new NotFoundError('Role not found');

    const { totalDocs } = await payload.count({
      collection: 'users',
      where: { role: { equals: id } },
      overrideAccess: true,
    });
    return toRoleVO(doc, totalDocs);
  },

  async create(
    actor: AuthzActor,
    input: CreateRoleInput,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<RoleVO> {
    requireServiceAccess(actor, 'roles', 'create');
    const payload = payloadClient ?? (await getPayload({ config }));
    const permissions = normalizePermissionMatrix(input.permissions ?? {});

    if (!actor.role?.isSuperAdmin && !isPermissionSubset(permissions, actor)) {
      throw new ForbiddenError('Cannot grant permissions beyond your own role');
    }

    const slug =
      input.slug ||
      input.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    if (!slug) throw new ValidationError('Valid role name or slug is required');

    const existing = await payload.count({
      collection: 'roles',
      where: { slug: { equals: slug } },
      overrideAccess: true,
    });
    if (existing.totalDocs > 0) {
      throw new ConflictError(`Role slug "${slug}" already exists`);
    }

    const created = await payload.create({
      collection: 'roles',
      overrideAccess: true,
      data: {
        name: input.name,
        slug,
        ...(input.description !== undefined ? { description: input.description } : {}),
        isSystem: false,
        isSuperAdmin: false,
        permissions,
      },
    });

    await auditService.record(
      {
        actor,
        action: 'role.create',
        targetType: 'role',
        targetId: created.id,
        summary: `Created role "${created.name}" (${created.slug})`,
        metadata: { slug: created.slug },
        ip: meta.ip ?? null,
      },
      payload,
    );

    return toRoleVO(created, 0);
  },

  async updatePermissions(
    actor: AuthzActor,
    id: number,
    input: UpdateRoleInput,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<RoleVO> {
    requireServiceAccess(actor, 'roles', 'edit');
    const payload = payloadClient ?? (await getPayload({ config }));

    const target = await payload
      .findByID({ collection: 'roles', id, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!target) throw new NotFoundError('Role not found');

    const nextPermissions = normalizePermissionMatrix(input.permissions);
    assertGrantableRoleMutation(
      actor,
      { id: target.id, isSuperAdmin: Boolean(target.isSuperAdmin) },
      nextPermissions,
    );

    const updated = await payload.update({
      collection: 'roles',
      id,
      overrideAccess: true,
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        permissions: nextPermissions,
      },
    });

    await auditService.record(
      {
        actor,
        action: 'role.permissions_update',
        targetType: 'role',
        targetId: updated.id,
        summary: `Updated permissions for role "${updated.name}"`,
        metadata: { slug: updated.slug },
        ip: meta.ip ?? null,
      },
      payload,
    );

    const { totalDocs } = await payload.count({
      collection: 'users',
      where: { role: { equals: id } },
      overrideAccess: true,
    });
    return toRoleVO(updated, totalDocs);
  },

  async resetDefault(
    actor: AuthzActor,
    id: number,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<RoleVO> {
    requireServiceAccess(actor, 'roles', 'edit');
    const payload = payloadClient ?? (await getPayload({ config }));

    const target = await payload
      .findByID({ collection: 'roles', id, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!target) throw new NotFoundError('Role not found');

    const template = getDefaultRoleTemplate(target.slug);
    if (!template) {
      throw new ValidationError('Only built-in system roles can be reset to default');
    }

    assertGrantableRoleMutation(
      actor,
      { id: target.id, isSuperAdmin: Boolean(target.isSuperAdmin) },
      template.permissions,
    );

    const updated = await payload.update({
      collection: 'roles',
      id,
      overrideAccess: true,
      data: { permissions: template.permissions },
    });

    await auditService.record(
      {
        actor,
        action: 'role.reset_default',
        targetType: 'role',
        targetId: updated.id,
        summary: `Reset permissions for "${updated.name}" to default template`,
        metadata: { slug: updated.slug },
        ip: meta.ip ?? null,
      },
      payload,
    );

    const { totalDocs } = await payload.count({
      collection: 'users',
      where: { role: { equals: id } },
      overrideAccess: true,
    });
    return toRoleVO(updated, totalDocs);
  },

  async delete(
    actor: AuthzActor,
    id: number,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<void> {
    requireServiceAccess(actor, 'roles', 'delete');
    const payload = payloadClient ?? (await getPayload({ config }));

    const target = await payload
      .findByID({ collection: 'roles', id, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!target) throw new NotFoundError('Role not found');

    if (target.isSystem || target.isSuperAdmin) {
      throw new ForbiddenError('System and Super Admin roles cannot be deleted');
    }

    const { totalDocs } = await payload.count({
      collection: 'users',
      where: { role: { equals: id } },
      overrideAccess: true,
    });
    if (totalDocs > 0) {
      throw new ConflictError('Reassign users before deleting this role');
    }

    await payload.delete({ collection: 'roles', id, overrideAccess: true });

    await auditService.record(
      {
        actor,
        action: 'role.delete',
        targetType: 'role',
        targetId: id,
        summary: `Deleted role "${target.name}" (${target.slug})`,
        metadata: { slug: target.slug },
        ip: meta.ip ?? null,
      },
      payload,
    );
  },
};
