export interface ImageVO {
  url: string;
  alt: string;
  width: number;
  height: number;
  /** Focal point as CSS object-position, e.g. "40% 60%" */
  position: string;
}

export interface LinkVO {
  href: string;
  label: string;
  newTab: boolean;
  appearance: 'primary' | 'outline' | 'link';
}

export interface NavItemVO extends LinkVO {
  badge: string | null;
}

export interface FooterColumnVO {
  heading: string;
  links: LinkVO[];
}

export interface SiteSettingsVO {
  siteName: string;
  tagline: string | null;
  logo: ImageVO | null;
  defaultOgImage: ImageVO | null;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  mapUrl: string | null;
  socialLinks: { platform: string; url: string }[];
  announcement: { text: string; link: LinkVO | null } | null;
}

export interface NavigationVO {
  header: {
    items: NavItemVO[];
    cta: LinkVO | null;
  };
  footer: {
    blurb: string | null;
    columns: FooterColumnVO[];
    copyright: string | null;
    showSocials: boolean;
  };
}

export type RichTextContentVO = { root: object } | null;

export type PageBlockVO =
  | {
      id: string;
      anchorId: string | null;
      blockType: 'hero';
      variant: 'split' | 'fullBleed' | 'minimal';
      eyebrow: string | null;
      heading: string;
      subheading: string | null;
      image: ImageVO | null;
      links: LinkVO[];
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'content';
      width: 'narrow' | 'wide';
      body: RichTextContentVO;
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'mediaContent';
      imagePosition: 'left' | 'right';
      eyebrow: string | null;
      image: ImageVO | null;
      heading: string;
      body: RichTextContentVO;
      links: LinkVO[];
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'cta';
      heading: string;
      body: string | null;
      links: LinkVO[];
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'faq';
      heading: string | null;
      items: { id: string; question: string; answer: string }[];
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'gallery';
      heading: string | null;
      images: ImageVO[];
    }
  | {
      id: string;
      anchorId: string | null;
      blockType: 'testimonials';
      heading: string | null;
      quotes: { id: string; quote: string; author: string; source: string | null }[];
    };

export interface PageVO {
  id: number;
  title: string;
  slug: string;
  publishedAt: string | null;
  updatedAt: string;
  meta: {
    title: string | null;
    description: string | null;
    ogImageUrl: string | null;
  };
  layout: PageBlockVO[];
}
