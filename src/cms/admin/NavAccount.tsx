'use client';

import { useAuth, useConfig } from '@payloadcms/ui';
import { LogOut } from 'lucide-react';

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

/** Bottom sidebar profile card matching the ArchaDev user card + compact logout action. */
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
      <a
        className="za-account__logout"
        href={`${admin}${logout}`}
        title="Log out"
        aria-label="Log out"
      >
        <LogOut strokeWidth={1.75} aria-hidden="true" />
      </a>
    </div>
  );
}
