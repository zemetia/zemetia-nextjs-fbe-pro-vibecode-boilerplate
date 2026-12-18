import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { CmsPage, cmsMetadata } from '@/components/cms/CmsPage';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Typography } from '@/components/ui/Typography';
import { Link } from '@/i18n/navigation';
import { routing, type Locale } from '@/i18n/routing';
import { cn } from '@/lib/cn';
import { cmsService } from '@/services/cms.service';

const STACK_ITEMS = [
  'Next.js 16',
  'React 19',
  'Payload CMS 3',
  'Cloudflare D1 + R2',
  'vinext',
  'TypeScript 6',
  'Tailwind v4',
  'shadcn/ui',
  'next-intl',
] as const;

type Props = {
  params: Promise<{ locale: string }>;
};

const resolveLocale = (value: string): Locale =>
  routing.locales.includes(value as Locale) ? (value as Locale) : routing.defaultLocale;

// ISR: vinext's response store keeps the rendered HTML for 60s (see docs/blueprint/EDGE_PERFORMANCE.md).
export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return cmsMetadata('home', resolveLocale(locale));
}

async function StarterFallback({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'home' });

  const features = [
    { key: 'i18n', badge: 'next-intl v4' },
    { key: 'components', badge: 'shadcn/ui + CVA' },
    { key: 'storybook', badge: 'Storybook 11' },
    { key: 'services', badge: 'DTO -> VO' },
    { key: 'testing', badge: 'Vitest + RTL' },
    { key: 'typescript', badge: 'Strict Mode' },
  ] as const;

  return (
    <main>
      <section className="relative overflow-hidden">
        <div className="container-page relative flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center py-20 text-center md:py-24">
          <Badge variant="secondary" className="mb-6">
            {t('hero.badge')}
          </Badge>

          <Typography
            variant="h1"
            className="from-foreground to-muted-foreground mb-6 max-w-3xl bg-gradient-to-b bg-clip-text text-3xl text-balance text-transparent sm:text-4xl lg:text-5xl"
            style={{ whiteSpace: 'pre-line' }}
          >
            {t('hero.title')}
          </Typography>

          <Typography variant="lead" className="text-muted-foreground mb-10 max-w-xl">
            {t('hero.description')}
          </Typography>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            {/* The admin is a separate root layout — this must be a full page load, not client navigation. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/admin" className={cn(buttonVariants({ size: 'lg' }), 'rounded-full')}>
              Open CMS Admin
            </a>
            <Link
              href="/about"
              className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'rounded-full')}
            >
              {t('hero.ctaSecondary')}
            </Link>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div className="bg-primary absolute top-1/3 left-1/2 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-10 blur-3xl md:size-[600px]" />
        </div>
      </section>

      <Separator />

      <section className="container-page py-20 md:py-24">
        <div className="mb-12 text-center">
          <Typography variant="h2" className="mb-3">
            {t('features.heading')}
          </Typography>
          <Typography variant="lead" className="text-muted-foreground">
            {t('features.subheading')}
          </Typography>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ key, badge }) => (
            <Card key={key} className="border-gradient transition-shadow hover:shadow-lg">
              <CardHeader>
                <Badge variant="outline" className="mb-2 w-fit text-xs">
                  {badge}
                </Badge>
                <CardTitle>{t(`features.${key}.title`)}</CardTitle>
                <CardDescription>{t(`features.${key}.description`)}</CardDescription>
              </CardHeader>
              <CardContent />
            </Card>
          ))}
        </div>
      </section>

      <section className="container-page pb-24">
        <Typography variant="h3" className="text-muted-foreground mb-8 text-center">
          {t('stack.heading')}
        </Typography>
        <div className="flex flex-wrap justify-center gap-3">
          {STACK_ITEMS.map((label) => (
            <Badge
              key={label}
              variant="outline"
              className="bg-surface px-4 py-1.5 font-mono text-sm font-medium"
            >
              {label}
            </Badge>
          ))}
        </div>
      </section>
    </main>
  );
}

export default async function HomePage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  setRequestLocale(locale);
  const [page, navigation, settings] = await Promise.all([
    cmsService.getPage('home', locale).catch(() => null),
    cmsService.getNavigation(locale).catch(() => null),
    cmsService.getSiteSettings(locale).catch(() => null),
  ]);

  return (
    <>
      <Header navigation={navigation?.header} settings={settings} />
      {page ? (
        <CmsPage slug="home" locale={locale} prefetchedPage={page} />
      ) : (
        <StarterFallback locale={locale} />
      )}
      <Footer navigation={navigation?.footer} settings={settings} />
    </>
  );
}
