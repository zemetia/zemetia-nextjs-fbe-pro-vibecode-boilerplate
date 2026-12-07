import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess } from '@/lib/authz/resolve';
import { auditService } from '@/services/audit.service';

import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import { AuditLogsClient } from './AuditLogsClient';

export async function AuditLogsView(props: AdminViewServerProps) {
  const actor = await getAuthzCaller();
  const payload = props.initPageResult.req.payload;

  if (!actor || !canAccess(actor, 'audit-logs', 'view')) {
    return (
      <AdminPageTemplate viewProps={props}>
        <AdminAccessDenied resourceLabel="Audit Logs" />
      </AdminPageTemplate>
    );
  }

  const initialLogs = await auditService.list(actor, { page: 1, limit: 25 }, payload);

  return (
    <AdminPageTemplate viewProps={props}>
      <AuditLogsClient initialData={initialLogs} />
    </AdminPageTemplate>
  );
}
