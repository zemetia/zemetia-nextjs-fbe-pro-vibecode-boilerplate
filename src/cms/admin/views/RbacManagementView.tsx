import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess } from '@/lib/authz/resolve';
import { roleService } from '@/services/role.service';

import { parseListPaginationParams } from '../pagination';
import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import { RbacManagementClient } from './RbacManagementClient';

const DEFAULT_ROLES_LIMIT = 10;

export async function RbacManagementView(props: AdminViewServerProps) {
  const actor = await getAuthzCaller();
  const payload = props.initPageResult.req.payload;

  if (!actor || !canAccess(actor, 'roles', 'view')) {
    return (
      <AdminPageTemplate viewProps={props}>
        <AdminAccessDenied resourceLabel="Role & RBAC Matrix" />
      </AdminPageTemplate>
    );
  }

  const { page, limit } = parseListPaginationParams(props.searchParams, DEFAULT_ROLES_LIMIT);
  const firstPageRoles = await roleService.list(actor, { page, limit }, payload);
  const initialData =
    firstPageRoles.items.length === 0 &&
    firstPageRoles.totalPages > 0 &&
    page > firstPageRoles.totalPages
      ? await roleService.list(actor, { page: firstPageRoles.totalPages, limit }, payload)
      : firstPageRoles;

  const allRolesRes =
    initialData.totalPages > 1
      ? await roleService.list(actor, { page: 1, limit: 100 }, payload)
      : initialData;

  return (
    <AdminPageTemplate viewProps={props}>
      <RbacManagementClient
        actor={actor}
        initialData={initialData}
        initialAllRoles={allRolesRes.items}
      />
    </AdminPageTemplate>
  );
}
