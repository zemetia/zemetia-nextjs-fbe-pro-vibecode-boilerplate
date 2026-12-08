'use client';

import { Link, NavGroup, useAuth } from '@payloadcms/ui';
import { FileText, ShieldCheck, Users } from 'lucide-react';
import { usePathname } from 'next/navigation';
import type { ComponentType } from 'react';

import { actorFromSessionUser } from '@/lib/authz/actor';
import { canAccess } from '@/lib/authz/resolve';

type NavItem = {
  id: string;
  label: string;
  href: string;
  resource: string;
  Icon: ComponentType<{ strokeWidth?: number; 'aria-hidden'?: boolean }>;
};

const ACCESS_ITEMS: readonly NavItem[] = [
  {
    id: 'nav-user-management',
    label: 'Users',
    href: '/admin/user-management',
    resource: 'users',
    Icon: Users,
  },
  {
    id: 'nav-access-management',
    label: 'Roles & RBAC',
    href: '/admin/rbac',
    resource: 'roles',
    Icon: ShieldCheck,
  },
  {
    id: 'nav-audit-logs',
    label: 'Audit Logs',
    href: '/admin/audit-logs',
    resource: 'audit-logs',
    Icon: FileText,
  },
];

export function NavAccessLinks() {
  const { user } = useAuth();
  const pathname = usePathname();
  const actor = actorFromSessionUser(user);

  const visible = ACCESS_ITEMS.filter((item) => canAccess(actor, item.resource, 'view'));
  if (visible.length === 0) return null;

  return (
    <NavGroup label="Access & System">
      {visible.map(({ id, label, href, Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={id}
            id={id}
            href={href}
            className={`nav__link za-nav-custom ${isActive ? 'is-active' : ''}`}
            prefetch={false}
          >
            {isActive && <div className="nav__link-indicator" />}
            <Icon strokeWidth={1.75} aria-hidden />
            <span className="nav__link-label">{label}</span>
          </Link>
        );
      })}
    </NavGroup>
  );
}
