import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { pagePath } from '@/cms/preview';
import { StructuredData } from '@/components/shared/StructuredData';
import { siteConfig } from '@/config/site';
import type { Locale } from '@/i18n/routing';
import { absoluteUrl, buildMetadata } from '@/lib/seo';
import { breadcrumbSchema, faqSchema, webPageSchema } from '@/lib/structured-data';
import { cmsService } from '@/services/cms.service';
import type { PageVO } from '@/types/value-objects';

import { LivePreviewListener } from './LivePreviewListener';
import { RenderBlocks } from './RenderBlocks';

const pathFor = (slug: string) => pagePath(slug) || '/';

/** Static copy from siteConfig wins as fallback; the CMS SEO tab overrides it. */
function describe(page: PageVO | null, slug: string) {
  const fallback = Object.values(siteConfig.pages).find((p) => p.path === pathFor(slug));
  return {
    title: page?.meta.title || fallback?.title || page?.title || siteConfig.seo.defaultTitle,
    description: page?.meta.description || fallback?.description || siteConfig.description,
  };
}

export async function cmsMetadata(slug: string, locale: Locale): Promise<Metadata> {
  const page = await cmsService.getPage(slug, locale).catch(() => null);
  if (!page && slug !== 'home') return { title: 'Not found', robots: { index: false } };

  const { title, description } = describe(page, slug);
  const ogImage = page?.meta.ogImageUrl ?? undefined;
  const metadata = buildMetadata({
    title,
    description,
    path: pathFor(slug),
    locale,
    ...(ogImage ? { ogImage } : {}),
  });
  return slug === 'home' ? { ...metadata, title: { absolute: title } } : metadata;
}

function DraftBanner({ path }: { path: string }) {
  return (
    <div className="bg-warning text-warning-foreground sticky top-0 z-[60] flex items-center justify-center gap-3 px-4 py-2 text-sm font-medium">
      <span>Preview mode — viewing unpublished CMS changes.</span>
      <a
        href={`/preview/exit?path=${encodeURIComponent(path)}`}
        className="underline underline-offset-2"
      >
        Exit preview
      </a>
    </div>
  );
}

export async function CmsPage({
  slug,
  locale,
  prefetchedPage,
}: {
  slug: string;
  locale: Locale;
  prefetchedPage?: PageVO | null;
}) {
  const [page, draft] = await Promise.all([
    prefetchedPage !== undefined
      ? Promise.resolve(prefetchedPage)
      : cmsService.getPage(slug, locale).catch(() => null),
    cmsService.isDraft().catch(() => false),
  ]);

  if (!page) {
    notFound();
  }

  const path = pathFor(slug);
  const localizedPath = `/${locale}${path === '/' ? '' : path}`;
  const url = absoluteUrl(path, locale);
  const { title, description } = describe(page, slug);
  const faqs = page.layout.flatMap((b) => (b.blockType === 'faq' ? b.items : []));

  return (
    <>
      {draft && (
        <>
          <DraftBanner path={localizedPath} />
          <LivePreviewListener />
        </>
      )}
      <StructuredData
        id="webpage"
        schema={webPageSchema({
          name: title,
          description,
          url,
          dateModified: page.updatedAt,
          ...(page.publishedAt ? { datePublished: page.publishedAt } : {}),
        })}
      />
      {slug !== 'home' && (
        <StructuredData
          id="breadcrumb"
          schema={breadcrumbSchema([
            { name: siteConfig.name, url: absoluteUrl('/', locale) },
            { name: page.title, url },
          ])}
        />
      )}
      {faqs.length > 0 && <StructuredData id="faq" schema={faqSchema(faqs)} />}
      <main>
        <RenderBlocks blocks={page.layout} />
      </main>
    </>
  );
}
