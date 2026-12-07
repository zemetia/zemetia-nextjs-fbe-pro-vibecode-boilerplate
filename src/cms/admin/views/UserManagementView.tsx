import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess, isPermissionSubset, normalizePermissionMatrix } from '@/lib/authz/resolve';
import type { PermissionMatrix } from '@/lib/authz/types';
import { userService } from '@/services/user.service';

import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import { UserManagementClient, type AssignableRoleOption } from './UserManagementClient';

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

  const [initialUsers, rolesRes] = await Promise.all([
    userService.list(actor, { page: 1, limit: 20 }, payload),
    payload.find({
      collection: 'roles',
      sort: 'id',
      limit: 100,
      depth: 0,
      overrideAccess: true,
    }),
  ]);

  const roleOptions: AssignableRoleOption[] = rolesRes.docs.map((r) => {
    const rawPerms =
      r.permissions && typeof r.permissions === 'object' && !Array.isArray(r.permissions)
        ? (r.permissions as PermissionMatrix)
        : {};
    const normalized = normalizePermissionMatrix(rawPerms);
    const assignable = Boolean(
      actor.role?.isSuperAdmin ||
        (!r.isSuperAdmin && isPermissionSubset(normalized, actor)),
    );
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      isSuperAdmin: Boolean(r.isSuperAdmin),
      assignable,
    };
  });

  return (
    <AdminPageTemplate viewProps={props}>
      <UserManagementClient
        actor={actor}
        initialData={initialUsers}
        roles={roleOptions}
      />
    </AdminPageTemplate>
  );
}
