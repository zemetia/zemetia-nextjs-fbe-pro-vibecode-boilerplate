'use client';

import { Link } from '@payloadcms/ui';
import {
  ArrowUpRight,
  Eye,
  FileText,
  Image as ImageIcon,
  Plus,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';

export interface DashboardAction {
  label: string;
  hint: string;
  href: string;
}

export interface DashboardRecentPage {
  id: string | number;
  title: string;
  href: string;
  collectionLabel: string;
  status: 'published' | 'draft';
  updatedLabel: string;
}

export interface DashboardRecentAudit {
  id: string | number;
  action: string;
  actorEmail: string;
  summary: string;
  targetLabel: string;
  timeLabel: string;
}

export interface DashboardBreakdownItem {
  label: string;
  count: number;
  pct: number;
  href: string;
}

export interface DashboardActivityPoint {
  label: string;
  contentCount: number;
  auditCount: number;
}

export interface DashboardPropsData {
  greetingText: string;
  firstName?: string;
  roleLabel?: string;
  canViewPages: boolean;
  canCreatePages: boolean;
  canViewMedia: boolean;
  canViewUsers: boolean;
  canViewRoles: boolean;
  canViewAuditLogs: boolean;
  publishedCount: number;
  draftsCount: number;
  mediaCount: number;
  usersCount: number;
  rolesCount: number;
  auditCount: number;
  actions: DashboardAction[];
  recentPages: DashboardRecentPage[];
  recentAudits: DashboardRecentAudit[];
  breakdown: DashboardBreakdownItem[];
  activity: DashboardActivityPoint[];
}

type DashboardTab = 'overview' | 'content' | 'audit';

const MINI_BAR_HEIGHTS = [8, 10, 7, 12, 11, 14, 13, 16, 15, 18] as const;

export function DashboardClient({ data }: { data: DashboardPropsData }) {
  const [tab, setTab] = useState<DashboardTab>('overview');

  const totalPages = data.publishedCount + data.draftsCount;
  const liveRatio = totalPages > 0 ? Math.round((data.publishedCount / totalPages) * 100) : 100;
  const maxActivity = Math.max(
    1,
    ...data.activity.flatMap((point) => [point.contentCount, point.auditCount]),
  );

  const visibleTabs: { id: DashboardTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    ...(data.canViewPages || data.canViewMedia
      ? [{ id: 'content' as const, label: 'Content' }]
      : []),
    ...(data.canViewAuditLogs ? [{ id: 'audit' as const, label: 'Audit' }] : []),
  ];

  return (
    <div className="za-dash">
      <div className="za-page-head">
        <div>
          <h1 className="za-page-head__title">Analytics Overview</h1>
          <p className="za-panel__subtitle">
            {data.greetingText}
            {data.firstName ? `, ${data.firstName}` : ''}
            {data.roleLabel ? ` · ${data.roleLabel}` : ''} — Cloudflare Workers &amp; D1 workspace
          </p>
        </div>

        <div className="za-page-head__actions">
          <a
            className="za-btn za-btn--secondary"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Website
            <ArrowUpRight aria-hidden="true" />
          </a>
          {data.canCreatePages && (
            <Link
              href="/admin/collections/pages/create"
              className="za-btn za-btn--primary"
              prefetch={false}
            >
              <Plus aria-hidden="true" />
              New Page
            </Link>
          )}
        </div>
      </div>

      <div className="za-dash__toolbar">
        <div className="za-tabs" role="tablist" aria-label="Dashboard sections">
          {visibleTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`za-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab !== 'audit' && (
        <div className="za-kpi-row">
          <Link
            href={data.canViewPages ? '/admin/collections/pages' : '/admin'}
            className="za-kpi-hero"
            prefetch={false}
          >
            <div className="za-kpi-hero__content">
              <span className="za-kpi-label">
                <Eye aria-hidden="true" />
                Published Pages
              </span>
              <div className="za-kpi-hero__value">{data.publishedCount.toLocaleString()}</div>
              <div className="za-kpi-delta">
                <TrendingUp size={14} style={{ color: 'var(--za-success)' }} aria-hidden="true" />
                <span className="za-kpi-delta__pct">{liveRatio}% live</span>
                <span>
                  {data.draftsCount} draft{data.draftsCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <svg className="za-kpi-hero__spark" viewBox="0 0 144 84" fill="none" aria-hidden="true">
              <defs>
                <linearGradient
                  id="zaDashSparkArea"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="84"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="var(--za-accent)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--za-accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M4 68 C 20 64, 28 54, 42 56 C 56 58, 64 40, 78 42 C 92 44, 102 26, 116 22 C 126 19, 134 14, 140 12 L 140 80 L 4 80 Z"
                fill="url(#zaDashSparkArea)"
              />
              <path
                d="M4 68 C 20 64, 28 54, 42 56 C 56 58, 64 40, 78 42 C 92 44, 102 26, 116 22 C 126 19, 134 14, 140 12"
                stroke="var(--za-accent)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="140"
                cy="12"
                r="3.5"
                fill="var(--za-accent)"
                stroke="var(--za-surface)"
                strokeWidth="1.5"
              />
            </svg>
          </Link>

          <div className="za-kpi-strip">
            <Link
              href={data.canViewMedia ? '/admin/collections/media' : '/admin'}
              className="za-kpi-cell"
              prefetch={false}
            >
              <span className="za-kpi-label za-kpi-label--muted">
                <ImageIcon aria-hidden="true" />
                R2 Media Assets
              </span>
              <div>
                <div className="za-kpi-cell__value">{data.mediaCount.toLocaleString()}</div>
                <div className="za-kpi-delta">
                  <span className="za-kpi-delta__pct">R2 Edge</span>
                  <span>WebP optimized</span>
                </div>
              </div>
              <div className="za-mini-bars" aria-hidden="true">
                {MINI_BAR_HEIGHTS.map((height, idx) => (
                  <span
                    key={idx}
                    className="za-mini-bar"
                    data-level={
                      idx < 3
                        ? '0'
                        : idx < 6
                          ? '1'
                          : idx === 6
                            ? '2'
                            : idx === 7
                              ? '3'
                              : idx === 8
                                ? '4'
                                : '5'
                    }
                    style={{ height: `${height}px` }}
                  />
                ))}
              </div>
            </Link>

            <Link
              href={data.canViewUsers ? '/admin/user-management' : '/admin'}
              className="za-kpi-cell"
              prefetch={false}
            >
              <span className="za-kpi-label za-kpi-label--muted">
                <Users aria-hidden="true" />
                Workspace Team
              </span>
              <div>
                <div className="za-kpi-cell__value">
                  {data.canViewUsers ? data.usersCount.toLocaleString() : '—'}
                </div>
                <div className="za-kpi-delta">
                  <span className="za-kpi-delta__pct">{data.rolesCount} roles</span>
                  <span>RBAC enforced</span>
                </div>
              </div>
              <div className="za-progress-row">
                <div className="za-progress-track">
                  <div className="za-progress-fill" style={{ width: '78%' }} />
                </div>
                <span className="za-progress-status">Optimal</span>
              </div>
            </Link>

            <Link
              href={data.canViewAuditLogs ? '/admin/audit-logs' : '/admin'}
              className="za-kpi-cell"
              prefetch={false}
            >
              <span className="za-kpi-label za-kpi-label--muted">
                <ShieldCheck aria-hidden="true" />
                Security Audit Events
              </span>
              <div>
                <div className="za-kpi-cell__value">
                  {data.canViewAuditLogs
                    ? data.auditCount.toLocaleString()
                    : totalPages.toLocaleString()}
                </div>
                <div className="za-kpi-delta">
                  <span className="za-kpi-delta__pct za-kpi-delta__pct--accent">
                    {data.canViewAuditLogs ? 'Append-only' : 'Total pages'}
                  </span>
                  <span>D1 backed</span>
                </div>
              </div>
              <div className="za-seg-bar" aria-hidden="true">
                {(data.breakdown.length > 0
                  ? data.breakdown.slice(0, 5)
                  : [{ pct: 40 }, { pct: 25 }, { pct: 20 }, { pct: 15 }]
                ).map((item, idx) => (
                  <span
                    key={idx}
                    className="za-seg-bar__item"
                    data-tone={String(idx)}
                    style={{ flexGrow: Math.max(12, item.pct) }}
                  />
                ))}
              </div>
            </Link>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="za-dash-middle">
          <div className="za-panel">
            <div className="za-chart-head">
              <div>
                <h2 className="za-panel__title">Workspace Activity &amp; Audit Trail</h2>
                <p className="za-panel__subtitle">
                  7-day content updates and security audit events across D1
                </p>
              </div>
              <div className="za-legend">
                <span className="za-legend__item">
                  <span className="za-legend__dot" />
                  Page Updates
                </span>
                <span className="za-legend__item">
                  <span className="za-legend__dot za-legend__dot--muted" />
                  Audit Events
                </span>
              </div>
            </div>

            <div className="za-bar-chart">
              <div className="za-bar-chart__yaxis" aria-hidden="true">
                <span>{maxActivity}</span>
                <span>{Math.ceil(maxActivity * 0.75)}</span>
                <span>{Math.ceil(maxActivity * 0.5)}</span>
                <span>{Math.ceil(maxActivity * 0.25)}</span>
                <span>0</span>
              </div>
              <div className="za-bar-chart__plot">
                <div className="za-bar-chart__bars">
                  {data.activity.map((point) => {
                    const contentH =
                      point.contentCount > 0
                        ? Math.max(6, Math.round((point.contentCount / maxActivity) * 168))
                        : 2;
                    const auditH =
                      point.auditCount > 0
                        ? Math.max(4, Math.round((point.auditCount / maxActivity) * 168))
                        : 2;
                    return (
                      <div
                        key={point.label}
                        className="za-bar-group"
                        title={`${point.label}: ${point.contentCount} page updates, ${point.auditCount} audit events`}
                      >
                        <div
                          className="za-bar-col"
                          data-empty={point.contentCount === 0 ? 'true' : undefined}
                          style={{ height: `${contentH}px` }}
                        />
                        <div
                          className="za-bar-col za-bar-col--muted"
                          data-empty={point.auditCount === 0 ? 'true' : undefined}
                          style={{ height: `${auditH}px` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="za-bar-chart__xaxis">
                  {data.activity.map((point) => (
                    <span key={point.label}>{point.label}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="za-panel">
            <h2 className="za-panel__title">Records by Collection</h2>
            <p className="za-panel__subtitle">Live D1 &amp; R2 resource distribution</p>

            <div className="za-breakdown-list">
              {data.breakdown.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="za-breakdown-item"
                  prefetch={false}
                >
                  <div className="za-breakdown-item__top">
                    <span className="za-breakdown-item__name">{item.label}</span>
                    <span className="za-breakdown-item__meta">
                      <span className="za-breakdown-item__count">{item.count}</span>
                      <span className="za-breakdown-item__pct">{item.pct}%</span>
                    </span>
                  </div>
                  <div className="za-progress-track">
                    <div
                      className="za-progress-fill za-progress-fill--accent"
                      style={{ width: `${Math.max(item.count > 0 ? 6 : 0, item.pct)}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {data.actions.length > 0 && tab !== 'audit' && (
        <div className="za-panel">
          <h2 className="za-panel__title">Quick Actions</h2>
          <p className="za-panel__subtitle" style={{ marginBottom: '14px' }}>
            Shortcuts filtered to your active RBAC permissions
          </p>
          <div className="za-actions">
            {data.actions.map((a) => (
              <Link key={a.label} href={a.href} className="za-action" prefetch={false}>
                <span className="za-action__label">{a.label}</span>
                <span className="za-action__hint">{a.hint}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.canViewPages && tab !== 'audit' && (
        <div className="za-card">
          <div className="za-card-head">
            <h2 className="za-panel__title">Recently Edited Content</h2>
            <Link href="/admin/collections/pages" className="za-link-btn" prefetch={false}>
              View all
            </Link>
          </div>
          <div className="za-table-wrap">
            <table className="za-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Collection</th>
                  <th className="is-right">Updated</th>
                  <th className="is-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recentPages.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="za-table__empty">
                      No pages yet — create your first page or load starter content above.
                    </td>
                  </tr>
                ) : (
                  data.recentPages.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link
                          href={row.href}
                          className="za-link-btn"
                          style={{ color: 'var(--za-text)', fontWeight: 600 }}
                          prefetch={false}
                        >
                          {row.title}
                        </Link>
                      </td>
                      <td>
                        <span className="za-badge-pill za-badge-pill--sub">
                          {row.collectionLabel}
                        </span>
                      </td>
                      <td className="is-right za-muted">{row.updatedLabel}</td>
                      <td className="is-right">
                        <span className="za-pill" data-status={row.status}>
                          {row.status === 'draft' ? 'Draft' : 'Published'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data.canViewAuditLogs && tab === 'audit' && (
        <div className="za-card">
          <div className="za-card-head">
            <h2 className="za-panel__title">Recent Security &amp; Audit Events</h2>
            <Link href="/admin/audit-logs" className="za-link-btn" prefetch={false}>
              Open full audit trail
            </Link>
          </div>
          <div className="za-table-wrap">
            <table className="za-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Summary</th>
                  <th className="is-right">Time</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAudits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="za-table__empty">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.recentAudits.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <code className="za-code">{log.action}</code>
                      </td>
                      <td>{log.actorEmail}</td>
                      <td>
                        <span className="za-badge-pill za-badge-pill--muted">
                          {log.targetLabel}
                        </span>
                      </td>
                      <td>{log.summary}</td>
                      <td className="is-right za-muted">{log.timeLabel}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!data.canViewPages && !data.canViewAuditLogs && (
        <div className="za-panel">
          <div className="za-alert za-alert--info">
            <div className="za-alert__body">
              <FileText className="za-alert__icon" aria-hidden="true" />
              <div>
                <p className="za-alert__title">Limited Dashboard Scope</p>
                <p className="za-alert__desc">
                  Use the sidebar navigation to open the collections and tools assigned to your
                  role.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
