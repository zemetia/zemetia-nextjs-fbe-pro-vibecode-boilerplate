'use client';

import { useAuth, useConfig } from '@payloadcms/ui';

type AdminUser = {
  name?: string | null;
  email?: string;
  role?: { name?: string | null; slug?: string | null } | number | null;
};

const initialsOf = (source: string) =>
  source
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

const formatRoleLabel = (role: AdminUser['role']): string => {
  if (!role || typeof role === 'number') return 'Member';
  if (role.name?.trim()) return role.name.trim();
  const slug = role.slug?.trim();
  if (!slug) return 'Member';
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}${part.slice(1)}`)
    .join(' ');
};

/**
 * Bottom of the sidebar — replaces Payload's bare logout icon (`admin.components.logout.Button`)
 * with an account row: initials, name + dynamic role, and a clear "Log out" button.
 */
export function NavAccount() {
  const { user } = useAuth<AdminUser>();
  const {
    config: {
      routes: { admin },
      admin: {
        routes: { logout },
      },
    },
  } = useConfig();

  const name = user?.name?.trim() || user?.email?.split('@')[0] || 'Account';
  const role = formatRoleLabel(user?.role);

  return (
    <div className="za-account">
      <span className="za-account__avatar" aria-hidden="true">
        {initialsOf(user?.name?.trim() || user?.email || '?')}
      </span>
      <span className="za-account__text">
        <span className="za-account__name" title={user?.email}>
          {name}
        </span>
        <span className="za-account__role">{role}</span>
      </span>
      <a className="za-account__logout" href={`${admin}${logout}`} title="Log out">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
        </svg>
        <span className="za-account__logout-label">Log out</span>
      </a>
    </div>
  );
}
