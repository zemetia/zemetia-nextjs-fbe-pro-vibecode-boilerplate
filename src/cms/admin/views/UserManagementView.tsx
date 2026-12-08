import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess, isPermissionSubset, normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { PermissionMatrix } from '@/lib/authz/types';
import { userService } from '@/services/user.service';

import { parseListPaginationParams } from '../pagination';
import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import {
  UserManagementClient,
  type AssignableRoleOption,
  type UserSummaryStats,
} from './UserManagementClient';

const DEFAULT_USERS_LIMIT = 20;

export async function UserManagementView(props: AdminViewServerProps) {
  const actor = await getAuthzCaller();
  const payload = props.initPageResult.req.payload;

  if (!actor || !canAccess(actor, 'users', 'view')) {
    return (
      <AdminPageTemplate viewProps={props}>
        <AdminAccessDenied resourceLabel="User Management" />
      </AdminPageTemplate>
    );
  }

  const resolvedSearchParams = props.searchParams;
  const { page, limit } = parseListPaginationParams(resolvedSearchParams, DEFAULT_USERS_LIMIT);

  const [firstPageUsers, rolesRes, allUsersRes] = await Promise.all([
    userService.list(actor, { page, limit }, payload),
    payload.find({
      collection: 'roles',
      sort: 'id',
      limit: 100,
      depth: 0,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'users',
      select: { role: true, status: true },
      limit: 1000,
      depth: 0,
      overrideAccess: true,
    }),
  ]);

  const initialUsers =
    firstPageUsers.items.length === 0 &&
    firstPageUsers.totalPages > 0 &&
    page > firstPageUsers.totalPages
      ? await userService.list(actor, { page: firstPageUsers.totalPages, limit }, payload)
      : firstPageUsers;

  const roleCounts = new Map<number, number>();
  let activeCount = 0;
  let invitedCount = 0;
  let suspendedCount = 0;

  for (const u of allUsersRes.docs) {
    const status = u.status ?? 'active';
    if (status === 'active') activeCount += 1;
    else if (status === 'invited') invitedCount += 1;
    else if (status === 'suspended') suspendedCount += 1;

    const rId = typeof u.role === 'number' ? u.role : u.role?.id;
    if (typeof rId === 'number') {
      roleCounts.set(rId, (roleCounts.get(rId) ?? 0) + 1);
    }
  }

  const roleOptions: AssignableRoleOption[] = rolesRes.docs.map((r) => {
    const rawPerms =
      r.permissions && typeof r.permissions === 'object' && !Array.isArray(r.permissions)
        ? (r.permissions as PermissionMatrix)
        : {};
    const normalized = normalizePermissionMatrix(rawPerms);
    const assignable = Boolean(
      actor.role?.isSuperAdmin || (!r.isSuperAdmin && isPermissionSubset(normalized, actor)),
    );
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description ?? '',
      isSuperAdmin: Boolean(r.isSuperAdmin),
      assignable,
      userCount: roleCounts.get(r.id) ?? 0,
      permissions: normalized,
    };
  });

  const stats: UserSummaryStats = {
    total: allUsersRes.totalDocs,
    active: activeCount,
    invited: invitedCount,
    suspended: suspendedCount,
  };

  return (
    <AdminPageTemplate viewProps={props}>
      <UserManagementClient
        actor={actor}
        initialData={initialUsers}
        roles={roleOptions}
        stats={stats}
      />
    </AdminPageTemplate>
  );
}
