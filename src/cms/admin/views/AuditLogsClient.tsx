'use client';

import { Search } from 'lucide-react';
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

const TARGET_TABS = [
  { value: '', label: 'All Events' },
  { value: 'user', label: 'Users' },
  { value: 'role', label: 'Roles' },
  { value: 'cms', label: 'CMS' },
] as const;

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

  const totalPages = Math.max(1, data.totalPages);
  const maxPageWindow = Math.min(5, totalPages);
  const windowStart = Math.max(
    1,
    Math.min(data.page - Math.floor(maxPageWindow / 2), totalPages - maxPageWindow + 1),
  );
  const pageNumbers = Array.from({ length: maxPageWindow }, (_, idx) => windowStart + idx);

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
                  void load(1, t.value, actionFilter.trim());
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
                    <td className="za-muted">{formatTimestamp(log.createdAt)}</td>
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

        <div className="za-pagination">
          <span className="za-muted">
            {data.totalDocs} event{data.totalDocs === 1 ? '' : 's'} · Page {data.page} of{' '}
            {totalPages}
          </span>
          <div className="za-page-nums">
            <button
              type="button"
              className="za-page-btn"
              disabled={!data.hasPrevPage || loading}
              onClick={() => void load(Math.max(1, page - 1))}
            >
              Previous
            </button>
            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                className={`za-page-btn ${data.page === num ? 'is-active' : ''}`}
                disabled={loading}
                onClick={() => void load(num)}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className="za-page-btn"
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
