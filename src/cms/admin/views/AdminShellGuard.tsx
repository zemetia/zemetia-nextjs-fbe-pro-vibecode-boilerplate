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
  const { initPageResult, params, searchParams, viewActions } = viewProps;
  const resolvedActions =
    viewActions ?? initPageResult.req.payload.config.admin.components?.actions;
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
      {...(resolvedActions ? { viewActions: resolvedActions } : {})}
      visibleEntities={{
        collections: initPageResult.visibleEntities?.collections,
        globals: initPageResult.visibleEntities?.globals,
      }}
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
        <span className="za-badge-pill za-badge-pill--warn">Access Restricted</span>
        <h1 className="za-denied__title">You cannot view {resourceLabel}</h1>
        <p className="za-denied__lead">
          Your current role does not include permission for this section. Ask a Super Admin to
          update your role policy if you need access.
        </p>
        <Link href={backHref} className="za-btn za-btn--primary" prefetch={false}>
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
    <div className="za-page-head">
      <div>
        <span className="za-badge-pill" style={{ marginBottom: '6px' }}>
          {eyebrow}
        </span>
        <h1 className="za-page-head__title">{title}</h1>
        <p className="za-panel__subtitle">{description}</p>
      </div>
      {actions && <div className="za-page-head__actions">{actions}</div>}
    </div>
  );
}
