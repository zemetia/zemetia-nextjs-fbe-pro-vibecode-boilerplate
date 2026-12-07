'use client';

import { useRef, useState } from 'react';

import type { AuditLogListVO } from '@/types/value-objects';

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

export function AuditLogsClient({ initialData }: { initialData: AuditLogListVO }) {
  const [data, setData] = useState<AuditLogListVO>(initialData);
  const [page, setPage] = useState(1);
  const [targetType, setTargetType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = async (
    nextPage = page,
    nextTarget = targetType,
    nextAction = actionFilter.trim(),
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(nextPage), limit: '25' });
      if (nextTarget) qs.set('targetType', nextTarget);
      if (nextAction) qs.set('action', nextAction);
      const res = await fetch(`/api/admin/audit-logs?${qs.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const next = (await res.json()) as AuditLogListVO;
        setData(next);
        setPage(next.page);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleActionChange = (value: string) => {
    setActionFilter(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void load(1, targetType, value.trim());
    }, 220);
  };

  return (
    <section className="za-view">
      <header className="za-view__header">
        <div>
          <p className="za-dash__eyebrow">Access Control</p>
          <h1 className="za-view__title">Audit Logs</h1>
          <p className="za-view__lead">
            Append-only security trail for user lifecycle, role matrix updates, and CMS mutations.
          </p>
        </div>
      </header>

      <div className="za-panel">
        <div className="za-toolbar">
          <input
            type="search"
            className="za-input za-toolbar__search"
            placeholder="Filter by action (e.g. role.permissions_update, user.role_change)..."
            value={actionFilter}
            onChange={(e) => handleActionChange(e.target.value)}
          />
          <select
            aria-label="Filter by target type"
            className="za-select"
            value={targetType}
            onChange={(e) => {
              const nextTarget = e.target.value;
              setTargetType(nextTarget);
              void load(1, nextTarget, actionFilter.trim());
            }}
          >
            <option value="">All targets</option>
            <option value="user">Users</option>
            <option value="role">Roles</option>
            <option value="cms">CMS</option>
          </select>
        </div>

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
                    <td className="za-muted">{formatTimestamp(log.createdAt)}</td>
                    <td>{log.actorEmail}</td>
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

        <div className="za-pagination">
          <span className="za-muted">
            {data.totalDocs} event(s) · Page {data.page} of {Math.max(1, data.totalPages)}
          </span>
          <div className="za-row-actions">
            <button
              type="button"
              className="za-btn za-btn--ghost"
              disabled={!data.hasPrevPage || loading}
              onClick={() => void load(Math.max(1, page - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="za-btn za-btn--ghost"
              disabled={!data.hasNextPage || loading}
              onClick={() => void load(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
