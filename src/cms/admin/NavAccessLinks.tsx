'use client';

import { Link, NavGroup, useAuth } from '@payloadcms/ui';
import { usePathname } from 'next/navigation';

import { actorFromSessionUser } from '@/lib/authz/actor';
import { canAccess } from '@/lib/authz/resolve';

type NavItem = {
  id: string;
  label: string;
  href: string;
  resource: string;
};

const ACCESS_ITEMS: readonly NavItem[] = [
  {
    id: 'nav-user-management',
    label: 'User Management',
    href: '/admin/user-management',
    resource: 'users',
  },
  {
    id: 'nav-access-management',
    label: 'Role & RBAC Matrix',
    href: '/admin/rbac',
    resource: 'roles',
  },
  {
    id: 'nav-audit-logs',
    label: 'Audit Logs',
    href: '/admin/audit-logs',
    resource: 'audit-logs',
  },
];

export function NavAccessLinks() {
  const { user } = useAuth();
  const pathname = usePathname();
  const actor = actorFromSessionUser(user);

  const visible = ACCESS_ITEMS.filter((item) => canAccess(actor, item.resource, 'view'));
  if (visible.length === 0) return null;

  return (
    <NavGroup label="Access Control">
      {visible.map((item) => {
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.id} id={item.id} href={item.href} className="nav__link" prefetch={false}>
            {isActive && <div className="nav__link-indicator" />}
            <span className="nav__link-label">{item.label}</span>
          </Link>
        );
      })}
    </NavGroup>
  );
}
