import type { Metadata } from 'next';

import { buttonVariants } from '@/components/ui/Button';
import { Typography } from '@/components/ui/Typography';
import { getAuthzCaller } from '@/lib/authz/guards';
import { getLandingPath } from '@/lib/authz/resolve';
import { cn } from '@/lib/cn';

export const metadata: Metadata = {
  title: 'Access Denied',
  robots: { index: false },
};

export default async function ForbiddenPage() {
  const actor = await getAuthzCaller().catch(() => null);
  const fallbackHref = actor ? getLandingPath(actor) : '/';

  return (
    <main className="container-page flex min-h-[70vh] flex-col items-center justify-center py-24 text-center">
      <p className="text-primary mb-3 text-xs font-semibold tracking-[0.2em] uppercase">403</p>
      <Typography variant="h1" className="mb-4">
        Access Denied
      </Typography>
      <Typography variant="lead" className="text-foreground-muted mb-8 max-w-md">
        Your role does not grant permission to view this area. Contact an administrator if you need
        access.
      </Typography>
      <a href={fallbackHref} className={cn(buttonVariants({ size: 'lg' }), 'rounded-full')}>
        Return to safe page
      </a>
    </main>
  );
}
