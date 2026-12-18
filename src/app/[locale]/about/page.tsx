import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';

import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { StructuredData } from '@/components/shared/StructuredData';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Typography } from '@/components/ui/Typography';
import { siteConfig } from '@/config/site';
import { routing, type Locale } from '@/i18n/routing';
import { absoluteUrl, buildMetadata } from '@/lib/seo';
import { breadcrumbSchema, webPageSchema } from '@/lib/structured-data';
import { cmsService } from '@/services/cms.service';

type Props = {
  params: Promise<{ locale: string }>;
};

const resolveLocale = (value: string): Locale =>
  routing.locales.includes(value as Locale) ? (value as Locale) : routing.defaultLocale;

// ISR: vinext's response store keeps the rendered HTML for 60s (see docs/blueprint/EDGE_PERFORMANCE.md).
export const revalidate = 60;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const aboutPage = siteConfig.pages['about'];
  return buildMetadata({
    title: aboutPage?.title ?? 'About',
    description: aboutPage?.description ?? siteConfig.description,
    path: '/about',
    locale: resolveLocale(locale),
  });
}

export default async function AboutPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  setRequestLocale(locale);
  const [navigation, settings] = await Promise.all([
    cmsService.getNavigation(locale).catch(() => null),
    cmsService.getSiteSettings(locale).catch(() => null),
  ]);

  const aboutPage = siteConfig.pages['about'];
  const url = absoluteUrl('/about', locale);

  return (
    <>
      <StructuredData
        id="webpage"
        schema={webPageSchema({
          name: aboutPage?.title ?? 'About',
          description: aboutPage?.description ?? siteConfig.description,
          url,
        })}
      />
      <StructuredData
        id="breadcrumb"
        schema={breadcrumbSchema([
          { name: siteConfig.name, url: absoluteUrl('/', locale) },
          { name: 'About', url },
        ])}
      />
      <Header navigation={navigation?.header} settings={settings} />
      <main className="container-page py-16 md:py-20">
        <div className="max-w-2xl">
          <Badge variant="secondary" className="mb-4">
            Architecture
          </Badge>
          <Typography variant="h1" className="mb-4">
            About This Template
          </Typography>
          <Typography variant="lead" className="text-muted-foreground">
            A strict, opinionated starting point for production Next.js applications powered by
            Payload CMS, Cloudflare Workers, and shadcn/ui.
          </Typography>
        </div>

        <Separator className="my-10" />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <Badge variant="outline" className="mb-1 w-fit">
                Directories
              </Badge>
              <CardTitle>Structure</CardTitle>
              <CardDescription>
                Clean separation between routes, UI, CMS, and services.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="text-muted-foreground bg-surface overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-relaxed">
                {`src/
  app/          ← App Router + Payload Admin
  cms/          ← Collections, Globals, Blocks
  components/
    ui/         ← shadcn/ui primitives
    layout/     ← Header, Footer, PageWrapper
    shared/     ← Cross-feature components
  hooks/        ← Custom React hooks
  i18n/         ← Routing + request config
  lib/          ← cn(), authz, seo, validations
  services/     ← API client + services
  stores/       ← Zustand stores
  types/        ← DTOs + Value Objects`}
              </pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Badge variant="outline" className="mb-1 w-fit">
                UI System
              </Badge>
              <CardTitle>shadcn/ui + Design Tokens</CardTitle>
              <CardDescription>
                Tailwind v4 CSS variables with light and dark theme support.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="text-muted-foreground bg-surface overflow-x-auto rounded-lg border p-4 font-mono text-xs leading-relaxed">
                {`src/components/ui/
  accordion.tsx  ← Radix Accordion
  badge.tsx      ← Status & category pills
  button.tsx     ← CVA + Radix Slot (asChild)
  card.tsx       ← Composable surface cards
  input.tsx      ← Accessible text inputs
  separator.tsx  ← Radix Divider
  sheet.tsx      ← Mobile navigation drawer
  sonner.tsx     ← Toast notifications`}
              </pre>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer navigation={navigation?.footer} settings={settings} />
    </>
  );
}
