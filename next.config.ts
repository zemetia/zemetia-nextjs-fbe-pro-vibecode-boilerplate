import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { withSentryConfig } from '@sentry/nextjs/config';
import { withPayload } from '@payloadcms/next/withPayload';

import { cacheHeaderRules } from './src/config/cache-policy';
import { routing } from './src/i18n/routing';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: ['miniflare', 'workerd'],
  headers: async () => cacheHeaderRules(routing.locales),
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [],
  },
};

const baseConfig = withPayload(withNextIntl(nextConfig));

export default withSentryConfig(baseConfig, {
  org: process.env['SENTRY_ORG'],
  project: process.env['SENTRY_PROJECT'],
  // Suppress non-error output unless in CI
  silent: !process.env['CI'],
  widenClientFileUpload: true,
  reactComponentAnnotation: { enabled: true },
  webpack: {
    treeshake: { removeDebugLogging: true },
  },
  // Proxy Sentry requests through Next.js to avoid ad-blockers
  tunnelRoute: '/monitoring',
  sourcemaps: { disable: process.env['NODE_ENV'] !== 'production' },
});
