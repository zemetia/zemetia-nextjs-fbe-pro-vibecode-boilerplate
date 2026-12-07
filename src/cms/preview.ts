import { appUrl } from '../config/app-url';

const SITE_URL = appUrl ?? 'http://localhost:3000';

/** Public path for a page slug — "home" maps to the site root. */
export const pagePath = (slug: string | null | undefined): string =>
  !slug || slug === 'home' ? '' : `/${slug}`;

/**
 * Absolute URL that enables Next.js draft mode and redirects to the localized page.
 * Used by both the "Preview" button and the Live Preview iframe.
 */
export const previewUrl = (path: string, locale = 'en'): string => {
  const normalized = !path || path === '/' ? '' : path.startsWith('/') ? path : `/${path}`;
  const localizedPath = `/${locale}${normalized}`;
  return `${SITE_URL}/preview?path=${encodeURIComponent(localizedPath)}`;
};
