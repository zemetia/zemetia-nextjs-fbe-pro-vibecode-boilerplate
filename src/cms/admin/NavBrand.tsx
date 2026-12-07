import { Link } from '@payloadcms/ui';

import { Wordmark } from './Brand';

/** Sidebar header — studio wordmark, doubling as the dashboard link. */
export function NavBrand() {
  return (
    <Link
      className="za-nav-brand"
      href="/admin"
      prefetch={false}
      aria-label="Admin Studio — dashboard"
    >
      <Wordmark className="za-nav-brand__mark" />
      <span className="za-nav-brand__sub">Content &amp; Access Studio</span>
    </Link>
  );
}
