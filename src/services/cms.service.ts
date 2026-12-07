import config from '@payload-config';
import { draftMode } from 'next/headers';
import { getPayload } from 'payload';
import { cache } from 'react';

import type { Locale } from '@/i18n/routing';
import type { NavigationVO, PageVO, SiteSettingsVO } from '@/types/value-objects';

import { toImage, toLink, toLinks, toNavItems, toPageVO } from './cms.mappers';

/**
 * Server-only CMS service — reads Payload through the Local API (no HTTP hop).
 * Draft content is returned only while Next.js draft mode is on (set by /preview).
 * Never re-export this module from a client-imported barrel (`@/services`).
 */

const client = () => getPayload({ config });

const isDraft = async () => (await draftMode()).isEnabled;

const getPage = cache(async (slug: string, locale: Locale = 'en'): Promise<PageVO | null> => {
  const draft = await isDraft();
  const payload = await client();
  const { docs } = await payload.find({
    collection: 'pages',
    where: { slug: { equals: slug } },
    locale,
    draft,
    overrideAccess: draft,
    depth: 2,
    limit: 1,
    pagination: false,
  });
  return docs[0] ? toPageVO(docs[0]) : null;
});

const getPageSlugs = async (): Promise<{ slug: string; updatedAt: string }[]> => {
  const payload = await client();
  const { docs } = await payload.find({
    collection: 'pages',
    where: { _status: { equals: 'published' } },
    select: { slug: true, updatedAt: true },
    depth: 0,
    limit: 500,
    pagination: false,
  });
  return docs.flatMap((d) => (d.slug ? [{ slug: d.slug, updatedAt: d.updatedAt }] : []));
};

const getSiteSettings = cache(async (locale: Locale = 'en'): Promise<SiteSettingsVO> => {
  const payload = await client();
  const s = await payload.findGlobal({ slug: 'site-settings', locale, depth: 1 });
  return {
    siteName: s.siteName || 'MyApp',
    tagline: s.tagline ?? null,
    logo: toImage(s.logo),
    defaultOgImage: toImage(s.defaultOgImage, 'og'),
    contactEmail: s.contactEmail ?? null,
    phone: s.phone ?? null,
    address: s.address ?? null,
    mapUrl: s.mapUrl ?? null,
    socialLinks: (s.socialLinks ?? []).map(({ platform, url }) => ({ platform, url })),
    announcement:
      s.announcementEnabled && s.announcement
        ? { text: s.announcement, link: toLink(s.announcementLink) }
        : null,
  };
});

const getNavigation = cache(async (locale: Locale = 'en'): Promise<NavigationVO> => {
  const payload = await client();
  const [header, footer] = await Promise.all([
    payload.findGlobal({ slug: 'header', locale, depth: 1 }),
    payload.findGlobal({ slug: 'footer', locale, depth: 1 }),
  ]);

  return {
    header: {
      items: toNavItems(header.navItems),
      cta: toLink(header.cta),
    },
    footer: {
      blurb: footer.blurb ?? null,
      columns: (footer.columns ?? []).map((col) => ({
        heading: col.heading,
        links: toLinks(col.links),
      })),
      copyright: footer.copyright ?? null,
      showSocials: Boolean(footer.showSocials),
    },
  };
});

export const cmsService = {
  isDraft,
  getPage,
  getPageSlugs,
  getSiteSettings,
  getNavigation,
};
