import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';

import { CmsPage, cmsMetadata } from '@/components/cms/CmsPage';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { routing, type Locale } from '@/i18n/routing';
import { cmsService } from '@/services/cms.service';

type Props = {
  params: Promise<{ locale: string; slug: string[] }>;
};

const resolveLocale = (value: string): Locale =>
  routing.locales.includes(value as Locale) ? (value as Locale) : routing.defaultLocale;

// ISR: vinext's response store keeps the rendered HTML for 60s (see docs/blueprint/EDGE_PERFORMANCE.md).
export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  return cmsMetadata(slug.join('/'), resolveLocale(locale));
}

export default async function CatchAllCmsPage({ params }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = resolveLocale(rawLocale);
  setRequestLocale(locale);
  const [navigation, settings] = await Promise.all([
    cmsService.getNavigation(locale).catch(() => null),
    cmsService.getSiteSettings(locale).catch(() => null),
  ]);

  return (
    <>
      <Header navigation={navigation?.header} settings={settings} />
      <CmsPage slug={slug.join('/')} locale={locale} />
      <Footer navigation={navigation?.footer} settings={settings} />
    </>
  );
}
