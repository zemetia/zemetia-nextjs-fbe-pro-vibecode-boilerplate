import type { AdminViewServerProps } from 'payload';

import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess } from '@/lib/authz/resolve';
import { auditService } from '@/services/audit.service';

import { parseListPaginationParams } from '../pagination';
import { AdminAccessDenied, AdminPageTemplate } from './AdminShellGuard';
import { AuditLogsClient } from './AuditLogsClient';

const DEFAULT_AUDIT_LIMIT = 25;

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

  const { page, limit } = parseListPaginationParams(props.searchParams, DEFAULT_AUDIT_LIMIT);
  const firstPageLogs = await auditService.list(actor, { page, limit }, payload);
  const initialLogs =
    firstPageLogs.items.length === 0 &&
    firstPageLogs.totalPages > 0 &&
    page > firstPageLogs.totalPages
      ? await auditService.list(actor, { page: firstPageLogs.totalPages, limit }, payload)
      : firstPageLogs;

  return (
    <AdminPageTemplate viewProps={props}>
      <AuditLogsClient initialData={initialLogs} />
    </AdminPageTemplate>
  );
}
