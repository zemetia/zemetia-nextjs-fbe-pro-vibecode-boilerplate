import type { Payload, TypedUser, Where } from 'payload';

import { resolveActorByUserId } from '@/lib/authz/actor';
import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess, scopeWhere } from '@/lib/authz/resolve';

import {
  DashboardClient,
  type DashboardAction,
  type DashboardActivityPoint,
  type DashboardBreakdownItem,
  type DashboardRecentAudit,
  type DashboardRecentPage,
} from './DashboardClient';
import { SeedButton } from './SeedButton';

type Props = { payload: Payload; user?: TypedUser | null };

const timeAgo = (iso: string): string => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

const greeting = (): string => {
  const h = new Date().getHours();
  if (h < 11) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const buildDayBuckets = (pageDates: string[], auditDates: string[]): DashboardActivityPoint[] => {
  const days: { key: string; label: string; contentCount: number; auditCount: number }[] = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    days.push({ key, label, contentCount: 0, auditCount: 0 });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const iso of pageDates) {
    const bucket = byKey.get(iso.slice(0, 10));
    if (bucket) bucket.contentCount += 1;
  }
  for (const iso of auditDates) {
    const bucket = byKey.get(iso.slice(0, 10));
    if (bucket) bucket.auditCount += 1;
  }
  return days.map(({ label, contentCount, auditCount }) => ({ label, contentCount, auditCount }));
};

export async function Dashboard({ payload, user }: Props) {
  const actor =
    (await getAuthzCaller().catch(() => null)) ??
    (user ? await resolveActorByUserId(payload, user.id).catch(() => null) : null);

  const canViewPages = canAccess(actor, 'pages', 'view');
  const canCreatePages = canAccess(actor, 'pages', 'create');
  const canViewMedia = canAccess(actor, 'media', 'view');
  const canCreateMedia = canAccess(actor, 'media', 'create');
  const canViewUsers = canAccess(actor, 'users', 'view');
  const canViewRoles = canAccess(actor, 'roles', 'view');
  const canViewAuditLogs = canAccess(actor, 'audit-logs', 'view');
  const canEditSiteSettings = canAccess(actor, 'site-settings', 'edit');
  const canEditHeader = canAccess(actor, 'header', 'edit');

  const pageScope = scopeWhere(actor, 'pages', 'view', 'createdBy');
  const mediaScope = scopeWhere(actor, 'media', 'view', 'createdBy');

  const pageWhere = (status: 'published' | 'draft'): Where => {
    const statusFilter: Where = { _status: { equals: status } };
    return typeof pageScope === 'object' ? { and: [statusFilter, pageScope] } : statusFilter;
  };

  // D1 is a single SQLite writer behind a Worker with 128 MB: run the queries in small waves
  // instead of one 9-way burst so the dashboard never spikes memory or connection load.
  const [published, drafts, media] = await Promise.all([
    canViewPages
      ? payload.count({ collection: 'pages', where: pageWhere('published') })
      : Promise.resolve({ totalDocs: 0 }),
    canViewPages
      ? payload.count({ collection: 'pages', where: pageWhere('draft') })
      : Promise.resolve({ totalDocs: 0 }),
    canViewMedia
      ? payload.count({
          collection: 'media',
          ...(typeof mediaScope === 'object' ? { where: mediaScope as Where } : {}),
        })
      : Promise.resolve({ totalDocs: 0 }),
  ]);

  const [usersCount, rolesCount, auditCount] = await Promise.all([
    canViewUsers ? payload.count({ collection: 'users' }) : Promise.resolve({ totalDocs: 0 }),
    canViewRoles ? payload.count({ collection: 'roles' }) : Promise.resolve({ totalDocs: 0 }),
    canViewAuditLogs
      ? payload.count({ collection: 'audit-logs' })
      : Promise.resolve({ totalDocs: 0 }),
  ]);

  const [home, recentPages, recentAudits] = await Promise.all([
    canViewPages
      ? payload.find({
          collection: 'pages',
          where:
            typeof pageScope === 'object'
              ? { and: [{ slug: { equals: 'home' } }, pageScope] }
              : { slug: { equals: 'home' } },
          limit: 1,
          depth: 0,
          draft: true,
        })
      : Promise.resolve({ docs: [] }),
    canViewPages
      ? payload.find({
          collection: 'pages',
          ...(typeof pageScope === 'object' ? { where: pageScope as Where } : {}),
          sort: '-updatedAt',
          limit: 20,
          depth: 0,
          draft: true,
          select: { title: true, updatedAt: true, _status: true },
        })
      : Promise.resolve({ docs: [] }),
    canViewAuditLogs
      ? payload.find({
          collection: 'audit-logs',
          sort: '-createdAt',
          limit: 20,
          depth: 0,
        })
      : Promise.resolve({ docs: [] }),
  ]);

  const homeId = home.docs[0]?.id;
  const recentPageRows: DashboardRecentPage[] = recentPages.docs.slice(0, 6).map((d) => ({
    id: d.id,
    title: d.title,
    href: `/admin/collections/pages/${d.id}`,
    collectionLabel: 'Pages',
    status: d._status === 'draft' ? 'draft' : 'published',
    updatedLabel: timeAgo(d.updatedAt),
  }));

  const recentAuditRows: DashboardRecentAudit[] = recentAudits.docs.slice(0, 6).map((a) => ({
    id: a.id,
    action: a.action,
    actorEmail: a.actorEmail,
    summary: a.summary,
    targetLabel: `${a.targetType}#${a.targetId}`,
    timeLabel: timeAgo(a.createdAt),
  }));

  const rawBreakdown: Omit<DashboardBreakdownItem, 'pct'>[] = [
    ...(canViewPages
      ? [
          {
            label: 'Pages',
            count: published.totalDocs + drafts.totalDocs,
            href: '/admin/collections/pages',
          },
        ]
      : []),
    ...(canViewMedia
      ? [{ label: 'Media R2', count: media.totalDocs, href: '/admin/collections/media' }]
      : []),
    ...(canViewUsers
      ? [{ label: 'Users', count: usersCount.totalDocs, href: '/admin/user-management' }]
      : []),
    ...(canViewRoles ? [{ label: 'Roles', count: rolesCount.totalDocs, href: '/admin/rbac' }] : []),
    ...(canViewAuditLogs
      ? [{ label: 'Audit Logs', count: auditCount.totalDocs, href: '/admin/audit-logs' }]
      : []),
  ];
  const totalRecords = rawBreakdown.reduce((sum, item) => sum + item.count, 0);
  const breakdown: DashboardBreakdownItem[] = rawBreakdown.map((item) => ({
    ...item,
    pct: totalRecords > 0 ? Math.round((item.count / totalRecords) * 100) : 0,
  }));

  const actions: DashboardAction[] = [
    ...(canViewPages && (homeId || canCreatePages)
      ? [
          {
            label: homeId ? 'Edit homepage' : 'Create homepage',
            hint: 'Live preview',
            href: homeId ? `/admin/collections/pages/${homeId}` : '/admin/collections/pages/create',
          },
        ]
      : []),
    ...(canCreatePages
      ? [{ label: 'New page', hint: 'Build from blocks', href: '/admin/collections/pages/create' }]
      : []),
    ...(canCreateMedia
      ? [{ label: 'Upload media', hint: 'Media library', href: '/admin/collections/media/create' }]
      : []),
    ...(canViewUsers
      ? [{ label: 'User management', hint: 'Accounts & status', href: '/admin/user-management' }]
      : []),
    ...(canViewRoles
      ? [{ label: 'Role & RBAC matrix', hint: 'Permissions policy', href: '/admin/rbac' }]
      : []),
    ...(canViewAuditLogs
      ? [{ label: 'Audit logs', hint: 'Security trail', href: '/admin/audit-logs' }]
      : []),
    ...(canEditSiteSettings
      ? [{ label: 'Site settings', hint: 'Brand & contact', href: '/admin/globals/site-settings' }]
      : []),
    ...(canEditHeader
      ? [{ label: 'Navigation', hint: 'Header & footer', href: '/admin/globals/header' }]
      : []),
  ];

  const firstName =
    actor?.name?.trim().split(' ')[0] ??
    (user && 'name' in user && typeof user.name === 'string' ? user.name.split(' ')[0] : undefined);

  const activity = buildDayBuckets(
    recentPages.docs.map((d) => d.updatedAt),
    recentAudits.docs.map((a) => a.createdAt),
  );

  return (
    <section>
      {canCreatePages && published.totalDocs + drafts.totalDocs === 0 && (
        <div style={{ marginBottom: '20px' }}>
          <SeedButton />
        </div>
      )}
      <DashboardClient
        data={{
          greetingText: greeting(),
          ...(firstName ? { firstName } : {}),
          ...(actor?.role?.name ? { roleLabel: actor.role.name } : {}),
          canViewPages,
          canCreatePages,
          canViewMedia,
          canViewUsers,
          canViewRoles,
          canViewAuditLogs,
          publishedCount: published.totalDocs,
          draftsCount: drafts.totalDocs,
          mediaCount: media.totalDocs,
          usersCount: usersCount.totalDocs,
          rolesCount: rolesCount.totalDocs,
          auditCount: auditCount.totalDocs,
          actions,
          recentPages: recentPageRows,
          recentAudits: recentAuditRows,
          breakdown,
          activity,
        }}
      />
    </section>
  );
}
