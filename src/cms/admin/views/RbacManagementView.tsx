import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess } from '@/lib/authz/resolve';
import { roleService } from '@/services/role.service';

import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import { RbacManagementClient } from './RbacManagementClient';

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

  const initialRoles = await roleService.list(actor, payload);

  return (
    <AdminPageTemplate viewProps={props}>
      <RbacManagementClient actor={actor} initialRoles={initialRoles.items} />
    </AdminPageTemplate>
  );
}
