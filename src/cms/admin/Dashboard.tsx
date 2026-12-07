import { Link } from '@payloadcms/ui';
import type { CollectionSlug, Payload, TypedUser } from 'payload';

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
  const hasRolesCollection = 'roles' in payload.collections;

  const [published, drafts, media, users, rolesCount, home, recentPages] = await Promise.all([
    payload.count({ collection: 'pages', where: { _status: { equals: 'published' } } }),
    payload.count({ collection: 'pages', where: { _status: { equals: 'draft' } } }),
    payload.count({ collection: 'media' }),
    payload.count({ collection: 'users' }),
    hasRolesCollection
      ? payload.count({ collection: 'roles' as CollectionSlug })
      : Promise.resolve({ totalDocs: 2 }),
    payload.find({
      collection: 'pages',
      where: { slug: { equals: 'home' } },
      limit: 1,
      depth: 0,
      draft: true,
    }),
    payload.find({
      collection: 'pages',
      sort: '-updatedAt',
      limit: 5,
      depth: 0,
      draft: true,
      select: { title: true, updatedAt: true, _status: true },
    }),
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
    {
      label: 'Published pages',
      value: published.totalDocs,
      href: '/admin/collections/pages?where[_status][equals]=published',
    },
    {
      label: 'Drafts in progress',
      value: drafts.totalDocs,
      href: '/admin/collections/pages?where[_status][equals]=draft',
      tone: drafts.totalDocs > 0 ? 'warn' : undefined,
    },
    { label: 'Media files', value: media.totalDocs, href: '/admin/collections/media' },
    { label: 'Users', value: users.totalDocs, href: '/admin/collections/users' },
    {
      label: 'Roles',
      value: rolesCount.totalDocs,
      href: hasRolesCollection ? '/admin/collections/roles' : '/admin/collections/users',
    },
  ];

  const actions = [
    {
      label: homeId ? 'Edit homepage' : 'Create homepage',
      hint: 'Live preview',
      href: homeId ? `/admin/collections/pages/${homeId}` : '/admin/collections/pages/create',
    },
    { label: 'New page', hint: 'Build from blocks', href: '/admin/collections/pages/create' },
    { label: 'Upload media', hint: 'Media library', href: '/admin/collections/media/create' },
    { label: 'Site settings', hint: 'Brand & contact', href: '/admin/globals/site-settings' },
    { label: 'Navigation', hint: 'Header & footer', href: '/admin/globals/header' },
    { label: 'Team & access', hint: 'Manage users', href: '/admin/collections/users' },
  ];

  const firstName =
    user && 'name' in user && typeof user.name === 'string' ? user.name.split(' ')[0] : undefined;

  return (
    <section className="za-dash">
      <header className="za-dash__hero">
        <div>
          <p className="za-dash__eyebrow">Content &amp; Access Studio</p>
          <h1 className="za-dash__title">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}.
          </h1>
          <p className="za-dash__lead">
            Build pages from reusable blocks, manage media in R2, and publish when you are ready.
          </p>
        </div>
        <a className="za-dash__site" href="/" target="_blank" rel="noopener noreferrer">
          Open website ↗
        </a>
      </header>

      {published.totalDocs + drafts.totalDocs === 0 && <SeedButton />}

      <div className="za-dash__stats">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="za-stat" data-tone={s.tone}>
            <span className="za-stat__value">{s.value}</span>
            <span className="za-stat__label">{s.label}</span>
          </Link>
        ))}
      </div>

      <div className="za-dash__grid">
        <div className="za-panel">
          <h2 className="za-panel__title">Quick actions</h2>
          <div className="za-actions">
            {actions.map((a) => (
              <Link key={a.label} href={a.href} className="za-action">
                <span className="za-action__label">{a.label}</span>
                <span className="za-action__hint">{a.hint}</span>
              </Link>
            ))}
          </div>
        </div>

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
      </div>
    </section>
  );
}
