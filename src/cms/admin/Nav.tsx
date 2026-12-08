import { DefaultNavClient, NavHamburger, NavWrapper } from '@payloadcms/next/client';
import { Logout } from '@payloadcms/ui';
import { RenderServerComponent } from '@payloadcms/ui/elements/RenderServerComponent';
import { EntityType, groupNavItems } from '@payloadcms/ui/shared';
import type {
  DocumentSubViewTypes,
  NavPreferences,
  PayloadRequest,
  ServerProps,
  ViewTypes,
  VisibleEntities,
} from 'payload';
import { PREFERENCE_KEYS } from 'payload/shared';
import { cache } from 'react';

import { NavBrand, NavWorkspaceLink } from './NavBrand';

type CustomNavProps = ServerProps & {
  documentSubViewType?: DocumentSubViewTypes;
  req?: PayloadRequest;
  viewType?: ViewTypes;
  visibleEntities?: VisibleEntities;
};

const getNavPrefs = cache(async (req?: PayloadRequest): Promise<NavPreferences | null> => {
  if (!req?.user?.collection) return null;
  const res = await req.payload.find({
    collection: 'payload-preferences',
    depth: 0,
    limit: 1,
    pagination: false,
    req,
    where: {
      and: [
        { key: { equals: PREFERENCE_KEYS.NAV } },
        { 'user.relationTo': { equals: req.user.collection } },
        { 'user.value': { equals: req.user.id } },
      ],
    },
  });
  return (res?.docs?.[0]?.value as NavPreferences | undefined) ?? null;
});

/**
 * Custom Payload admin sidebar with a true flex-column layout:
 * - Fixed header (brand + mobile close / desktop collapse slot)
 * - Independently scrollable middle navigation list
 * - Fixed footer (user card + logout) without relying on `position: sticky`
 */
export async function Nav(props: CustomNavProps) {
  const {
    documentSubViewType,
    i18n,
    locale,
    params,
    payload,
    permissions,
    req,
    searchParams,
    user,
    viewType,
    visibleEntities,
  } = props;

  if (!payload?.config || !permissions) return null;

  const {
    admin: {
      components: { afterNavLinks, logout },
    },
    collections,
    globals,
  } = payload.config;

  const visibleCollections = visibleEntities?.collections ?? [];
  const visibleGlobals = visibleEntities?.globals ?? [];

  const groups = groupNavItems(
    [
      ...collections
        .filter(({ slug }) => visibleCollections.includes(slug))
        .map((entity) => ({ type: EntityType.collection as const, entity })),
      ...globals
        .filter(({ slug }) => visibleGlobals.includes(slug))
        .map((entity) => ({ type: EntityType.global as const, entity })),
    ],
    permissions,
    i18n,
  );

  const navPreferences = await getNavPrefs(req);

  const serverProps = {
    i18n,
    locale,
    params,
    payload,
    permissions,
    searchParams,
    user,
  };
  const clientProps = {
    documentSubViewType,
    viewType,
  };

  const RenderedAfterNavLinks = afterNavLinks
    ? RenderServerComponent({
        clientProps,
        Component: afterNavLinks,
        importMap: payload.importMap,
        serverProps,
      })
    : null;

  const LogoutComponent = RenderServerComponent({
    clientProps,
    Component: logout?.Button,
    Fallback: Logout,
    importMap: payload.importMap,
    serverProps,
  });

  return (
    <NavWrapper baseClass="nav">
      <div className="za-nav-header">
        <NavBrand />
        <NavHamburger baseClass="nav" />
      </div>

      <nav className="nav__wrap za-nav-body" aria-label="Workspace navigation">
        <NavWorkspaceLink />
        <DefaultNavClient groups={groups} navPreferences={navPreferences as NavPreferences} />
        {RenderedAfterNavLinks}
      </nav>

      <div className="nav__controls za-nav-footer">{LogoutComponent}</div>
    </NavWrapper>
  );
}
