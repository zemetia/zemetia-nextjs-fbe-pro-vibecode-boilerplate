import { assertNever } from '@/lib/utils';
import type { Media, Page } from '@/payload-types';
import type {
  ImageVO,
  LinkVO,
  NavItemVO,
  PageBlockVO,
  PageVO,
  RichTextContentVO,
} from '@/types/value-objects';

type ImageSize = keyof NonNullable<Media['sizes']>;
type RawPageBlock = NonNullable<Page['layout']>[number];

/** Payload stores relations as an id until populated — only a populated doc is usable. */
export const populated = <T extends object>(value: number | T | null | undefined): T | null =>
  value && typeof value === 'object' ? value : null;

/** Payload prefixes size variants with `serverURL`; keep our own media relative so paths stay origin-agnostic. */
const relativeMedia = (url: string) => url.replace(/^https?:\/\/[^/]+(?=\/api\/media\/)/, '');

export function toImage(
  value: number | Media | null | undefined,
  size?: ImageSize,
): ImageVO | null {
  const media = populated(value);
  if (!media?.url) return null;
  const variant = size ? media.sizes?.[size] : undefined;
  const useVariant = Boolean(variant?.url);
  return {
    url: relativeMedia((useVariant ? variant?.url : media.url) ?? media.url),
    alt: media.alt,
    width: (useVariant ? variant?.width : media.width) ?? 1200,
    height: (useVariant ? variant?.height : media.height) ?? 800,
    position: `${media.focalX ?? 50}% ${media.focalY ?? 50}%`,
  };
}

export type CmsLink = {
  type?: 'reference' | 'custom' | null;
  newTab?: boolean | null;
  reference?: number | Page | null;
  url?: string | null;
  label?: string | null;
  appearance?: 'primary' | 'outline' | 'link' | null;
};

/** Internal hrefs are site paths (`/about`), with the homepage at `/`. */
export function toLink(link: CmsLink | null | undefined): LinkVO | null {
  if (!link?.label) return null;
  let href: string | null = null;
  if (link.type === 'custom') {
    href = link.url ?? null;
  } else {
    const page = populated(link.reference);
    if (page) href = !page.slug || page.slug === 'home' ? '/' : `/${page.slug}`;
  }
  if (!href) return null;
  return {
    href,
    label: link.label,
    newTab: Boolean(link.newTab),
    appearance: link.appearance ?? 'primary',
  };
}

export const toLinks = (rows: { link: CmsLink }[] | null | undefined): LinkVO[] =>
  (rows ?? []).map((r) => toLink(r.link)).filter((l): l is LinkVO => l !== null);

export const toNavItems = (
  rows: { link: CmsLink; badge?: string | null }[] | null | undefined,
): NavItemVO[] =>
  (rows ?? []).flatMap((r) => {
    const link = toLink(r.link);
    return link ? [{ ...link, badge: r.badge?.trim() || null }] : [];
  });

function toPageBlock(block: RawPageBlock, index: number): PageBlockVO {
  const id = block.id ?? `${block.blockType}-${index}`;
  const anchorId = block.blockName ? block.blockName.toLowerCase().replace(/\s+/g, '-') : null;

  switch (block.blockType) {
    case 'hero':
      return {
        id,
        anchorId,
        blockType: 'hero',
        variant: block.variant ?? 'split',
        eyebrow: block.eyebrow ?? null,
        heading: block.heading,
        subheading: block.subheading ?? null,
        image: toImage(block.image, 'hero'),
        links: toLinks(block.links),
      };
    case 'content':
      return {
        id,
        anchorId,
        blockType: 'content',
        width: block.width ?? 'narrow',
        body: (block.body as RichTextContentVO) ?? null,
      };
    case 'mediaContent':
      return {
        id,
        anchorId,
        blockType: 'mediaContent',
        imagePosition: block.imagePosition ?? 'left',
        eyebrow: block.eyebrow ?? null,
        image: toImage(block.image, 'card'),
        heading: block.heading,
        body: (block.body as RichTextContentVO) ?? null,
        links: toLinks(block.links),
      };
    case 'cta':
      return {
        id,
        anchorId,
        blockType: 'cta',
        heading: block.heading,
        body: block.body ?? null,
        links: toLinks(block.links),
      };
    case 'faq':
      return {
        id,
        anchorId,
        blockType: 'faq',
        heading: block.heading ?? null,
        items: (block.items ?? []).map((item, idx) => ({
          id: item.id ?? `faq-${idx}`,
          question: item.question,
          answer: item.answer,
        })),
      };
    case 'gallery':
      return {
        id,
        anchorId,
        blockType: 'gallery',
        heading: block.heading ?? null,
        images: (block.images ?? [])
          .map((m) => toImage(m, 'card'))
          .filter((img): img is ImageVO => img !== null),
      };
    case 'testimonials':
      return {
        id,
        anchorId,
        blockType: 'testimonials',
        heading: block.heading ?? null,
        quotes: (block.quotes ?? []).map((q, idx) => ({
          id: q.id ?? `quote-${idx}`,
          quote: q.quote,
          author: q.author,
          source: q.source ?? null,
        })),
      };
    default:
      return assertNever(block);
  }
}

export function toPageVO(page: Page): PageVO {
  return {
    id: page.id,
    title: page.title,
    slug: page.slug ?? 'home',
    publishedAt: page.publishedAt ?? null,
    updatedAt: page.updatedAt,
    meta: {
      title: page.meta?.title ?? null,
      description: page.meta?.description ?? null,
      ogImageUrl: toImage(page.meta?.image, 'og')?.url ?? null,
    },
    layout: (page.layout ?? []).map(toPageBlock),
  };
}
