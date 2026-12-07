import { DefaultTemplate } from '@payloadcms/next/templates';
import { Link } from '@payloadcms/ui';
import type { AdminViewServerProps } from 'payload';
import type { ReactNode } from 'react';

export function AdminPageTemplate({
  viewProps,
  children,
}: {
  viewProps: AdminViewServerProps;
  children: ReactNode;
}) {
  const { initPageResult, params, searchParams } = viewProps;
  return (
    <DefaultTemplate
      i18n={initPageResult.req.i18n}
      locale={initPageResult.locale}
      params={params}
      payload={initPageResult.req.payload}
      permissions={initPageResult.permissions}
      req={initPageResult.req}
      searchParams={searchParams}
      user={initPageResult.req.user ?? undefined}
      visibleEntities={initPageResult.visibleEntities}
    >
      {children}
    </DefaultTemplate>
  );
}

export function AdminAccessDenied({
  resourceLabel,
  backHref = '/admin',
}: {
  resourceLabel: string;
  backHref?: string;
}) {
  return (
    <section className="za-view">
      <div className="za-denied">
        <p className="za-dash__eyebrow">Access Restricted</p>
        <h1 className="za-denied__title">You cannot view {resourceLabel}</h1>
        <p className="za-denied__lead">
          Your current role does not include permission for this section. Ask a Super Admin to
          update your role policy if you need access.
        </p>
        <Link href={backHref} className="za-dash__site" prefetch={false}>
          Back to studio
        </Link>
      </div>
    </section>
  );
}

export function AdminViewHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="za-view__header">
      <div>
        <p className="za-dash__eyebrow">{eyebrow}</p>
        <h1 className="za-view__title">{title}</h1>
        <p className="za-view__lead">{description}</p>
      </div>
      {actions && <div className="za-view__actions">{actions}</div>}
    </header>
  );
}
