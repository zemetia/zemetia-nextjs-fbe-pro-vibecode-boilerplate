import { describe, expect, it } from 'vitest';

import { isSafePath } from '@/lib/safe-path';
import type { Media, Page } from '@/payload-types';

import { populated, toImage, toLink, toNavItems, toPageVO } from './cms.mappers';

const makeMedia = (overrides: Partial<Media> = {}): Media => ({
  id: 1,
  alt: 'Sample image',
  url: 'https://example.com/api/media/file/sample.webp',
  width: 1600,
  height: 900,
  focalX: 40,
  focalY: 60,
  updatedAt: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  sizes: {
    card: {
      url: 'https://example.com/api/media/file/sample-900x675.webp',
      width: 900,
      height: 675,
    },
  },
  ...overrides,
});

describe('cms.mappers', () => {
  it('populated returns object values and nulls primitive IDs', () => {
    expect(populated(42)).toBeNull();
    expect(populated(null)).toBeNull();
    const doc = { id: 1, title: 'Home' };
    expect(populated(doc)).toBe(doc);
  });

  it('toImage strips origin on /api/media/ paths and computes focal position', () => {
    const img = toImage(makeMedia(), 'card');
    expect(img).toEqual({
      url: '/api/media/file/sample-900x675.webp',
      alt: 'Sample image',
      width: 900,
      height: 675,
      position: '40% 60%',
    });
  });

  it('toLink maps internal home reference to "/" and preserves custom links', () => {
    const homePage = { id: 1, slug: 'home' } as Page;
    const aboutPage = { id: 2, slug: 'about' } as Page;

    expect(
      toLink({ type: 'reference', reference: homePage, label: 'Home', appearance: 'primary' }),
    ).toEqual({
      href: '/',
      label: 'Home',
      newTab: false,
      appearance: 'primary',
    });

    expect(
      toLink({ type: 'reference', reference: aboutPage, label: 'About', newTab: true }),
    ).toEqual({
      href: '/about',
      label: 'About',
      newTab: true,
      appearance: 'primary',
    });

    expect(
      toLink({ type: 'custom', url: '/admin', label: 'Admin', appearance: 'outline' }),
    ).toEqual({
      href: '/admin',
      label: 'Admin',
      newTab: false,
      appearance: 'outline',
    });
  });

  it('toNavItems trims badges and drops invalid links', () => {
    const items = toNavItems([
      { link: { type: 'custom', url: '/docs', label: 'Docs' }, badge: '  New  ' },
      { link: { type: 'custom', url: '', label: 'Broken' }, badge: 'X' },
    ]);
    expect(items).toEqual([
      {
        href: '/docs',
        label: 'Docs',
        newTab: false,
        appearance: 'primary',
        badge: 'New',
      },
    ]);
  });

  it('toPageVO maps generic blocks and SEO metadata cleanly', () => {
    const page: Page = {
      id: 10,
      title: 'Home',
      slug: 'home',
      _status: 'published',
      updatedAt: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      meta: {
        title: 'Home Meta',
        description: 'Description',
        image: makeMedia({
          sizes: {
            og: { url: 'https://example.com/api/media/file/og.jpg', width: 1200, height: 630 },
          },
        }),
      },
      layout: [
        {
          id: 'b1',
          blockType: 'hero',
          blockName: 'Hero Top',
          variant: 'minimal',
          eyebrow: 'Intro',
          heading: 'Welcome',
          subheading: 'Sub',
          links: [{ link: { type: 'custom', url: '/about', label: 'Learn more' } }],
        },
        {
          id: 'b2',
          blockType: 'faq',
          heading: 'FAQ',
          items: [{ id: 'q1', question: 'Why?', answer: 'Because.' }],
        },
      ],
    };

    const vo = toPageVO(page);
    expect(vo.meta).toEqual({
      title: 'Home Meta',
      description: 'Description',
      ogImageUrl: '/api/media/file/og.jpg',
    });
    expect(vo.layout).toHaveLength(2);
    expect(vo.layout[0]).toMatchObject({
      id: 'b1',
      anchorId: 'hero-top',
      blockType: 'hero',
      variant: 'minimal',
      heading: 'Welcome',
    });
    expect(vo.layout[1]).toMatchObject({
      id: 'b2',
      blockType: 'faq',
      items: [{ id: 'q1', question: 'Why?', answer: 'Because.' }],
    });
  });

  it('isSafePath blocks protocol-relative and backslash open redirects', () => {
    expect(isSafePath('/en/about')).toBe(true);
    expect(isSafePath('/')).toBe(true);
    expect(isSafePath('//evil.com')).toBe(false);
    expect(isSafePath('/\\evil.com')).toBe(false);
    expect(isSafePath('https://evil.com')).toBe(false);
  });
});
