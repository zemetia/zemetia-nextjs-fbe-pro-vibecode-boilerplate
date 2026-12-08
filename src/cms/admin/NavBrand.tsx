'use client';

import { Link } from '@payloadcms/ui';
import { BarChart3, Layers } from 'lucide-react';
import { usePathname } from 'next/navigation';

/** Sidebar header + Workspace Dashboard quick link matching the ArchaDev navigation rail. */
export function NavBrand() {
  const pathname = usePathname();
  const isDashboard = pathname === '/admin' || pathname === '/admin/';

  return (
    <div className="za-nav-brand-wrap">
      <Link
        className="za-nav-brand"
        href="/admin"
        prefetch={false}
        aria-label="Payload CMS — dashboard"
      >
        <span className="za-nav-brand__mark" aria-hidden="true">
          <Layers strokeWidth={1.75} />
        </span>
        <span className="za-nav-brand__text">
          <span className="za-nav-brand__title">Payload CMS</span>
          <span className="za-nav-brand__env">Cloudflare Workers</span>
        </span>
      </Link>

      <div className="za-nav-quick">
        <span className="za-nav-quick__label">Workspace</span>
        <Link
          href="/admin"
          prefetch={false}
          className={`nav__link za-nav-custom ${isDashboard ? 'is-active' : ''}`}
        >
          <BarChart3 strokeWidth={1.75} aria-hidden="true" />
          <span className="nav__link-label">Analytics</span>
        </Link>
      </div>
    </div>
  );
}
