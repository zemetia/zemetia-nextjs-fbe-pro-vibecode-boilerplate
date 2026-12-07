import config from '@payload-config';
import { getPayload, type Payload, type Where } from 'payload';

import {
  assertNotLastSuperAdmin,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  requireServiceAccess,
} from '@/lib/authz/guards';
import { isPermissionSubset, normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { AuthzActor, PermissionMatrix, UserStatus } from '@/lib/authz/types';
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from '@/lib/validations';
import type { Role, User } from '@/payload-types';
import type { UserListVO, UserVO } from '@/types/value-objects';

import { auditService } from './audit.service';

const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Active',
  invited: 'Invited',
  suspended: 'Suspended',
};

function getInitials(name: string, email: string): string {
  const source = name.trim() || email;
  return source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function resolveRoleRef(role: User['role']): {
  id: number | null;
  name: string;
  slug: string;
  isSuperAdmin: boolean;
  permissions: PermissionMatrix;
} {
  if (role && typeof role === 'object') {
    const r = role as Role;
    const rawPerms =
      r.permissions && typeof r.permissions === 'object' && !Array.isArray(r.permissions)
        ? (r.permissions as PermissionMatrix)
        : {};
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      isSuperAdmin: Boolean(r.isSuperAdmin),
      permissions: normalizePermissionMatrix(rawPerms),
    };
  }
  return {
    id: typeof role === 'number' ? role : null,
    name: 'Unassigned',
    slug: 'unassigned',
    isSuperAdmin: false,
    permissions: normalizePermissionMatrix({}),
  };
}

function toUserVO(doc: User): UserVO {
  const role = resolveRoleRef(doc.role);
  const status: UserStatus = doc.status ?? 'active';
  return {
    id: doc.id,
    name: doc.name,
    email: doc.email,
    initials: getInitials(doc.name, doc.email),
    status,
    statusLabel: STATUS_LABELS[status],
    roleId: role.id,
    roleName: role.name,
    roleSlug: role.slug,
    isSuperAdmin: role.isSuperAdmin,
    tokenVersion: doc.tokenVersion,
    lastLoginAt: doc.lastLoginAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function assertRoleAssignableByActor(actor: AuthzActor, targetRole: Role): void {
  if (actor.role?.isSuperAdmin) return;
  if (targetRole.isSuperAdmin) {
    throw new ForbiddenError('Only a Super Admin can assign the Super Admin role');
  }
  const rawPerms =
    targetRole.permissions &&
    typeof targetRole.permissions === 'object' &&
    !Array.isArray(targetRole.permissions)
      ? (targetRole.permissions as PermissionMatrix)
      : {};
  if (!isPermissionSubset(normalizePermissionMatrix(rawPerms), actor)) {
    throw new ForbiddenError('Cannot assign a role with permissions exceeding your own');
  }
}

export const userService = {
  async list(
    actor: AuthzActor,
    query: Partial<ListUsersQuery> = {},
    payloadClient?: Payload,
  ): Promise<UserListVO> {
    requireServiceAccess(actor, 'users', 'view');
    const payload = payloadClient ?? (await getPayload({ config }));

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const clauses: Where[] = [];

    if (query.roleId) clauses.push({ role: { equals: query.roleId } });
    if (query.status) clauses.push({ status: { equals: query.status } });
    if (query.search) {
      clauses.push({
        or: [{ name: { contains: query.search } }, { email: { contains: query.search } }],
      });
    }

    const res = await payload.find({
      collection: 'users',
      page,
      limit,
      sort: '-createdAt',
      depth: 1,
      overrideAccess: true,
      ...(clauses.length > 0 ? { where: { and: clauses } } : {}),
    });

    return {
      items: res.docs.map(toUserVO),
      totalDocs: res.totalDocs,
      page: res.page ?? page,
      limit: res.limit,
      totalPages: res.totalPages,
      hasNextPage: res.hasNextPage,
      hasPrevPage: res.hasPrevPage,
    };
  },

  async create(
    actor: AuthzActor,
    input: CreateUserInput,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<UserVO> {
    requireServiceAccess(actor, 'users', 'create');
    const payload = payloadClient ?? (await getPayload({ config }));

    const roleDoc = await payload
      .findByID({ collection: 'roles', id: input.roleId, depth: 0, overrideAccess: true })
      .catch(() => null);
    if (!roleDoc) throw new NotFoundError('Role not found');

    assertRoleAssignableByActor(actor, roleDoc);

    const existing = await payload.count({
      collection: 'users',
      where: { email: { equals: input.email } },
      overrideAccess: true,
    });
    if (existing.totalDocs > 0) {
      throw new ConflictError('A user with this email already exists');
    }

    const created = await payload.create({
      collection: 'users',
      depth: 1,
      overrideAccess: true,
      data: {
        name: input.name,
        email: input.email,
        password: input.password,
        role: roleDoc.id,
        status: input.status,
        tokenVersion: 1,
      },
    });

    await auditService.record(
      {
        actor,
        action: 'user.create',
        targetType: 'user',
        targetId: created.id,
        summary: `Created user ${created.email} with role "${roleDoc.name}"`,
        metadata: { email: created.email, roleId: roleDoc.id, status: input.status },
        ip: meta.ip ?? null,
      },
      payload,
    );

    return toUserVO(created);
  },

  async update(
    actor: AuthzActor,
    id: number,
    input: UpdateUserInput,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<UserVO> {
    requireServiceAccess(actor, 'users', 'edit');
    const payload = payloadClient ?? (await getPayload({ config }));

    const target = await payload
      .findByID({ collection: 'users', id, depth: 1, overrideAccess: true })
      .catch(() => null);
    if (!target) throw new NotFoundError('User not found');

    const currentRole = resolveRoleRef(target.role);

    if (currentRole.isSuperAdmin && !actor.role?.isSuperAdmin) {
      throw new ForbiddenError('Only a Super Admin can modify a Super Admin user');
    }

    const isSelf = actor.id === id;
    const roleChanging = input.roleId !== undefined && input.roleId !== currentRole.id;
    const statusChanging = input.status !== undefined && input.status !== target.status;

    if (isSelf && roleChanging) {
      throw new ForbiddenError('You cannot change your own role');
    }
    if (isSelf && input.status && input.status !== 'active') {
      throw new ForbiddenError('You cannot deactivate or suspend your own account');
    }

    let nextRole: Role | null = null;
    if (input.roleId !== undefined) {
      nextRole = await payload
        .findByID({ collection: 'roles', id: input.roleId, depth: 0, overrideAccess: true })
        .catch(() => null);
      if (!nextRole) throw new NotFoundError('Role not found');
      assertRoleAssignableByActor(actor, nextRole);
    }

    if (currentRole.isSuperAdmin && target.status === 'active') {
      const losingSuperAdmin =
        (nextRole !== null && !nextRole.isSuperAdmin) ||
        (input.status !== undefined && input.status !== 'active');
      if (losingSuperAdmin) {
        await assertNotLastSuperAdmin(payload, id);
      }
    }

    if (input.email && input.email !== target.email) {
      const dup = await payload.count({
        collection: 'users',
        where: { and: [{ email: { equals: input.email } }, { id: { not_equals: id } }] },
        overrideAccess: true,
      });
      if (dup.totalDocs > 0) {
        throw new ConflictError('A user with this email already exists');
      }
    }

    const updated = await payload.update({
      collection: 'users',
      id,
      depth: 1,
      overrideAccess: true,
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.password !== undefined ? { password: input.password } : {}),
        ...(input.roleId !== undefined ? { role: input.roleId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    if (roleChanging && nextRole) {
      await auditService.record(
        {
          actor,
          action: 'user.role_change',
          targetType: 'user',
          targetId: id,
          summary: `Changed role for ${updated.email} from "${currentRole.name}" to "${nextRole.name}"`,
          metadata: { fromRoleId: currentRole.id, toRoleId: nextRole.id },
          ip: meta.ip ?? null,
        },
        payload,
      );
    }

    if (statusChanging && input.status) {
      await auditService.record(
        {
          actor,
          action: 'user.status_change',
          targetType: 'user',
          targetId: id,
          summary: `Changed status for ${updated.email} from "${target.status}" to "${input.status}"`,
          metadata: { fromStatus: target.status, toStatus: input.status },
          ip: meta.ip ?? null,
        },
        payload,
      );
    }

    if (!roleChanging && !statusChanging) {
      await auditService.record(
        {
          actor,
          action: 'user.update',
          targetType: 'user',
          targetId: id,
          summary: `Updated user ${updated.email}`,
          ip: meta.ip ?? null,
        },
        payload,
      );
    }

    return toUserVO(updated);
  },

  async updateRole(
    actor: AuthzActor,
    id: number,
    roleId: number,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<UserVO> {
    return this.update(actor, id, { roleId }, meta, payloadClient);
  },

  async updateStatus(
    actor: AuthzActor,
    id: number,
    status: UserStatus,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<UserVO> {
    return this.update(actor, id, { status }, meta, payloadClient);
  },

  async delete(
    actor: AuthzActor,
    id: number,
    meta: { ip?: string | null } = {},
    payloadClient?: Payload,
  ): Promise<void> {
    requireServiceAccess(actor, 'users', 'delete');
    if (actor.id === id) {
      throw new ForbiddenError('You cannot delete your own account');
    }

    const payload = payloadClient ?? (await getPayload({ config }));
    const target = await payload
      .findByID({ collection: 'users', id, depth: 1, overrideAccess: true })
      .catch(() => null);
    if (!target) throw new NotFoundError('User not found');

    const currentRole = resolveRoleRef(target.role);
    if (currentRole.isSuperAdmin && !actor.role?.isSuperAdmin) {
      throw new ForbiddenError('Only a Super Admin can delete a Super Admin user');
    }
    if (currentRole.isSuperAdmin && target.status === 'active') {
      await assertNotLastSuperAdmin(payload, id);
    }

    await payload.delete({ collection: 'users', id, overrideAccess: true });

    await auditService.record(
      {
        actor,
        action: 'user.delete',
        targetType: 'user',
        targetId: id,
        summary: `Deleted user ${target.email}`,
        metadata: { email: target.email, roleSlug: currentRole.slug },
        ip: meta.ip ?? null,
      },
      payload,
    );
  },
};
