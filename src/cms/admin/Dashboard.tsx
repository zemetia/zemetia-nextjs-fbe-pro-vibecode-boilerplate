import { Link } from '@payloadcms/ui';
import type { Payload, TypedUser, Where } from 'payload';

import { resolveActorByUserId } from '@/lib/authz/actor';
import { getAuthzCaller } from '@/lib/authz/guards';
import { canAccess, scopeWhere } from '@/lib/authz/resolve';

import { SeedButton } from './SeedButton';

type Props = { payload: Payload; user?: TypedUser | null };

type Recent = {
  id: string | number;
  title: string;
  href: string;
  kind: string;
  status?: string | null;
  updatedAt: string;
};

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

  const [published, drafts, media, usersCount, rolesCount, home, recentPages] = await Promise.all([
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
    canViewUsers ? payload.count({ collection: 'users' }) : Promise.resolve({ totalDocs: 0 }),
    canViewRoles ? payload.count({ collection: 'roles' }) : Promise.resolve({ totalDocs: 0 }),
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
          limit: 5,
          depth: 0,
          draft: true,
          select: { title: true, updatedAt: true, _status: true },
        })
      : Promise.resolve({ docs: [] }),
  ]);

  const homeId = home.docs[0]?.id;
  const recent: Recent[] = recentPages.docs.map((d) => ({
    id: d.id,
    title: d.title,
    href: `/admin/collections/pages/${d.id}`,
    kind: 'Page',
    status: d._status,
    updatedAt: d.updatedAt,
  }));

  const stats = [
    ...(canViewPages
      ? [
          {
            label: 'Published pages',
            value: published.totalDocs,
            href: '/admin/collections/pages?where[_status][equals]=published',
          },
          {
            label: 'Drafts in progress',
            value: drafts.totalDocs,
            href: '/admin/collections/pages?where[_status][equals]=draft',
            tone: drafts.totalDocs > 0 ? ('warn' as const) : undefined,
          },
        ]
      : []),
    ...(canViewMedia
      ? [{ label: 'Media files', value: media.totalDocs, href: '/admin/collections/media' }]
      : []),
    ...(canViewUsers
      ? [{ label: 'Users', value: usersCount.totalDocs, href: '/admin/user-management' }]
      : []),
    ...(canViewRoles
      ? [{ label: 'Roles', value: rolesCount.totalDocs, href: '/admin/rbac' }]
      : []),
  ];

  const actions = [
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
  const roleLabel = actor?.role?.name;

  return (
    <section className="za-dash">
      <header className="za-dash__hero">
        <div>
          <p className="za-dash__eyebrow">
            Content &amp; Access Studio{roleLabel ? ` · ${roleLabel}` : ''}
          </p>
          <h1 className="za-dash__title">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}.
          </h1>
          <p className="za-dash__lead">
            Build pages from reusable blocks, manage media in R2, and govern role-based access.
          </p>
        </div>
        <a className="za-dash__site" href="/" target="_blank" rel="noopener noreferrer">
          Open website ↗
        </a>
      </header>

      {canCreatePages && published.totalDocs + drafts.totalDocs === 0 && <SeedButton />}

      {stats.length > 0 && (
        <div className="za-dash__stats">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="za-stat" data-tone={s.tone}>
              <span className="za-stat__value">{s.value}</span>
              <span className="za-stat__label">{s.label}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="za-dash__grid">
        <div className="za-panel">
          <h2 className="za-panel__title">Quick actions</h2>
          {actions.length === 0 ? (
            <p className="za-empty">No quick actions available for your current role.</p>
          ) : (
            <div className="za-actions">
              {actions.map((a) => (
                <Link key={a.label} href={a.href} className="za-action">
                  <span className="za-action__label">{a.label}</span>
                  <span className="za-action__hint">{a.hint}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {canViewPages && (
          <div className="za-panel">
            <h2 className="za-panel__title">Recently edited</h2>
            {recent.length === 0 ? (
              <p className="za-empty">Nothing yet — start with the homepage.</p>
            ) : (
              <ul className="za-recent">
                {recent.map((r) => (
                  <li key={`${r.kind}-${r.id}`}>
                    <Link href={r.href} className="za-recent__row">
                      <span className="za-recent__title">{r.title}</span>
                      <span className="za-recent__meta">
                        <span className="za-pill" data-status={r.status ?? 'published'}>
                          {r.status === 'draft' ? 'Draft' : 'Live'}
                        </span>
                        {r.kind} · {timeAgo(r.updatedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
