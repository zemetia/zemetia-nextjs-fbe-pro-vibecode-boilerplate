'use client';

import { Search } from 'lucide-react';
import { useRef, useState } from 'react';

import type { AuditLogListVO } from '@/types/value-objects';

import { PaginationBar } from '../components/PaginationBar';
import { syncUrlPagination } from '../pagination';

const DEFAULT_AUDIT_LIMIT = 25;
const AUDIT_PAGE_SIZES = [5, 10, 25, 50] as const;

const formatTimestamp = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const TARGET_TABS = [
  { value: '', label: 'All Events' },
  { value: 'user', label: 'Users' },
  { value: 'role', label: 'Roles' },
  { value: 'cms', label: 'CMS' },
] as const;

export function AuditLogsClient({ initialData }: { initialData: AuditLogListVO }) {
  const [data, setData] = useState<AuditLogListVO>(initialData);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit || DEFAULT_AUDIT_LIMIT);
  const [targetType, setTargetType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = async (
    nextPage = page,
    nextTarget = targetType,
    nextAction = actionFilter.trim(),
    nextLimit = limit,
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (nextTarget) qs.set('targetType', nextTarget);
      if (nextAction) qs.set('action', nextAction);
      const res = await fetch(`/api/admin/audit-logs?${qs.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const next = (await res.json()) as AuditLogListVO;
      if (next.items.length === 0 && next.totalPages > 0 && next.page > next.totalPages) {
        await load(next.totalPages, nextTarget, nextAction, nextLimit);
        return;
      }
      setData(next);
      setPage(next.page);
      setLimit(next.limit);
      syncUrlPagination(next.page, next.limit, DEFAULT_AUDIT_LIMIT);
    } finally {
      setLoading(false);
    }
  };

  const handleActionChange = (value: string) => {
    setActionFilter(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void load(1, targetType, value.trim(), limit);
    }, 220);
  };

  return (
    <section className="za-view">
      <div className="za-page-head">
        <div>
          <h1 className="za-page-head__title">Audit Logs</h1>
          <p className="za-panel__subtitle">
            Append-only security trail for user lifecycle, role matrix updates, and CMS mutations.
          </p>
        </div>

        <div className="za-page-head__actions">
          <div className="za-search-box" style={{ width: 'min(320px, 100%)' }}>
            <Search aria-hidden="true" />
            <input
              type="search"
              className="za-input"
              placeholder="Filter by action (e.g. user.role_change)..."
              aria-label="Filter by action"
              value={actionFilter}
              onChange={(e) => handleActionChange(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="za-toolbar-row">
        <div className="za-tabs" role="tablist" aria-label="Filter audit logs by target">
          {TARGET_TABS.map((t) => {
            const active = targetType === t.value;
            return (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={active}
                className={`za-tab ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setTargetType(t.value);
                  void load(1, t.value, actionFilter.trim(), limit);
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="za-card">
        <div className="za-table-wrap">
          <table className="za-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="za-table__empty">
                    {loading ? 'Loading audit logs…' : 'No audit events recorded yet.'}
                  </td>
                </tr>
              ) : (
                data.items.map((log) => (
                  <tr key={log.id}>
                    <td className="za-muted za-nowrap">{formatTimestamp(log.createdAt)}</td>
                    <td style={{ fontWeight: 500 }}>{log.actorEmail}</td>
                    <td>
                      <code className="za-code">{log.action}</code>
                    </td>
                    <td>
                      <span className="za-badge-pill za-badge-pill--muted">
                        {log.targetType}#{log.targetId}
                      </span>
                    </td>
                    <td>{log.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={data.page}
          limit={limit}
          totalDocs={data.totalDocs}
          totalPages={data.totalPages}
          hasPrevPage={data.hasPrevPage}
          hasNextPage={data.hasNextPage}
          itemCount={data.items.length}
          itemLabel="events"
          loading={loading}
          pageSizeOptions={AUDIT_PAGE_SIZES}
          onPageChange={(nextPage) => void load(nextPage, targetType, actionFilter.trim(), limit)}
          onLimitChange={(nextLimit) => void load(1, targetType, actionFilter.trim(), nextLimit)}
        />
      </div>
    </section>
  );
}
