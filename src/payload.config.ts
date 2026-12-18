import path from 'path';
import { fileURLToPath } from 'url';
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite';
import type { SQLiteAdapterArgs } from '@payloadcms/db-d1-sqlite';
import { seoPlugin } from '@payloadcms/plugin-seo';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { r2Storage } from '@payloadcms/storage-r2';
import type { R2StorageOptions } from '@payloadcms/storage-r2';
import { buildConfig } from 'payload';
import sharp from 'sharp';

import { Footer } from './cms/globals/Footer';
import { Header } from './cms/globals/Header';
import { SiteSettings } from './cms/globals/SiteSettings';
import { pagePath } from './cms/preview';
import { payloadSecret } from './cms/secret';
import { seedEndpoint } from './cms/seed';
import { AuditLogs } from './collections/AuditLogs';
import { Media } from './collections/Media';
import { Pages } from './collections/Pages';
import { Roles } from './collections/Roles';
import { Users } from './collections/Users';
import { appUrl } from './config/app-url';
import { migrations } from './migrations';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

type D1Binding = SQLiteAdapterArgs['binding'];
type R2Binding = R2StorageOptions['bucket'];

interface ResolvedCloudflareEnv {
  d1: D1Binding;
  r2: R2Binding;
  isWorkersRuntime: boolean;
  appUrl?: string;
  secret?: string;
}

async function resolveCloudflareEnv(): Promise<ResolvedCloudflareEnv> {
  try {
    const { env } = await import('cloudflare:workers');
    if (env && 'D1' in env && env.D1) {
      const cfEnv = env as unknown as {
        D1: D1Binding;
        R2?: R2Binding;
        NEXT_PUBLIC_APP_URL?: string;
        PAYLOAD_SECRET?: string;
      };
      return {
        d1: cfEnv.D1,
        r2: cfEnv.R2 ?? ({} as R2Binding),
        isWorkersRuntime: true,
        appUrl: cfEnv.NEXT_PUBLIC_APP_URL,
        secret: cfEnv.PAYLOAD_SECRET,
      };
    }
  } catch {
    // Outside Cloudflare Workers (Payload CLI, scripts, Next dev)
  }

  // Deploy-time migrations (scripts/migrate-remote.ts): talk to the remote D1 over Cloudflare's REST API.
  if (process.env['PAYLOAD_REMOTE_D1'] === 'true') {
    const { createRemoteD1Binding } = await import('./cms/remote-d1');
    return { d1: await createRemoteD1Binding(), r2: {} as R2Binding, isWorkersRuntime: false };
  }

  if (process.env['PAYLOAD_MIGRATING'] === 'true') {
    return { d1: {} as D1Binding, r2: {} as R2Binding, isWorkersRuntime: false };
  }

  // Local Node fallback backed by Miniflare D1 & R2 in `.cloudflare/state/v3`
  const miniflarePkg = 'miniflare';
  const { Miniflare } = (await import(/* @vite-ignore */ miniflarePkg)) as {
    Miniflare: new (opts: Record<string, unknown>) => {
      getD1Database: (binding: string) => Promise<D1Binding>;
      getR2Bucket: (binding: string) => Promise<R2Binding>;
    };
  };
  const mf = new Miniflare({
    resourcePersistencePath: '.cloudflare/state/v3',
    workers: [
      {
        config: {
          name: 'template-app',
          compatibilityDate: '2026-12-03',
          env: {
            D1: { type: 'd1', name: 'app-db' },
            R2: { type: 'r2', name: 'app-media' },
          },
          manifest: {
            mainModule: 'index.js',
            modules: {
              'index.js': {
                type: 'esm',
                contents: 'export default { fetch() { return new Response("ok"); } }',
              },
            },
          },
        },
      },
    ],
  });
  return {
    d1: await mf.getD1Database('D1'),
    r2: await mf.getR2Bucket('R2'),
    isWorkersRuntime: false,
  };
}

const cfEnv = await resolveCloudflareEnv();
const rawSiteUrl = cfEnv.appUrl ?? appUrl ?? 'http://localhost:3000';
const siteUrl = (/^https?:\/\//.test(rawSiteUrl) ? rawSiteUrl : `https://${rawSiteUrl}`).replace(
  /\/+$/,
  '',
);
const resolvedSecret = cfEnv.secret || payloadSecret;

// Never migrate inside the Worker (each cold start would re-check sqlite_master). Migrations run at
// deploy time: `npm run deploy` -> `npm run db:migrate:remote`. Node/CLI only.
const prodMigrations =
  !cfEnv.isWorkersRuntime &&
  (process.env['NODE_ENV'] === 'production' || process.env['PAYLOAD_RUN_MIGRATIONS'] === 'true')
    ? migrations
    : undefined;

const isLocalDevSite = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(siteUrl);
const csrfOrigins = isLocalDevSite
  ? Array.from(
      new Set([
        siteUrl,
        'http://localhost:3000',
        'http://localhost:3001',
        'http://localhost:4173',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3001',
        'http://127.0.0.1:4173',
      ]),
    )
  : [siteUrl];

type SeoDoc = {
  title?: string;
  name?: string;
  slug?: string;
  description?: string;
  image?: unknown;
};

export default buildConfig({
  serverURL: siteUrl,
  csrf: csrfOrigins,
  // Cloudflare Workers caps PBKDF2 at 100k iterations (Payload defaults to 600k).
  auth: { passwordHashIterations: 100000 },
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    theme: 'all',
    meta: {
      // Skips the dynamic OG image route (@vercel/og + WASM) for admin pages.
      defaultOGImageType: 'off',
      titleSuffix: ' · Admin Studio',
      description: 'Content & access management studio',
    },
    components: {
      graphics: { Logo: '/cms/admin/Brand#Logo', Icon: '/cms/admin/Brand#Icon' },
      beforeLogin: ['/cms/admin/LoginHero#LoginHero', '/cms/admin/LoginTurnstile#LoginTurnstile'],
      afterLogin: ['/cms/admin/LoginFooter#LoginFooter'],
      beforeDashboard: ['/cms/admin/Dashboard#Dashboard'],
      Nav: '/cms/admin/Nav#Nav',
      afterNavLinks: ['/cms/admin/NavAccessLinks#NavAccessLinks'],
      logout: { Button: '/cms/admin/NavAccount#NavAccount' },
      actions: ['/cms/admin/HeaderActions#HeaderActions'],
      views: {
        userManagement: {
          Component: '/cms/admin/views/UserManagementView#UserManagementView',
          path: '/user-management',
          meta: { title: 'User Management' },
        },
        rbac: {
          Component: '/cms/admin/views/RbacManagementView#RbacManagementView',
          path: '/rbac',
          meta: { title: 'Role & RBAC Matrix' },
        },
        auditLogs: {
          Component: '/cms/admin/views/AuditLogsView#AuditLogsView',
          path: '/audit-logs',
          meta: { title: 'Audit Logs' },
        },
      },
    },
    avatar: { Component: '/cms/admin/Avatar#Avatar' },
    livePreview: {
      collections: ['pages'],
      breakpoints: [
        { label: 'Mobile', name: 'mobile', width: 390, height: 844 },
        { label: 'Tablet', name: 'tablet', width: 820, height: 1180 },
        { label: 'Desktop', name: 'desktop', width: 1440, height: 900 },
      ],
    },
  },
  collections: [Pages, Media, Users, Roles, AuditLogs],
  globals: [SiteSettings, Header, Footer],
  endpoints: [seedEndpoint],
  localization: {
    locales: [
      { label: 'English', code: 'en' },
      { label: 'Bahasa Indonesia', code: 'id' },
    ],
    defaultLocale: 'en',
    fallback: true,
  },
  plugins: [
    // Media lives in Cloudflare R2 (`app-media`). Files are served through
    // `/api/media/file/...`. alwaysInsertFields keeps the `prefix` column consistent.
    r2Storage({
      alwaysInsertFields: true,
      bucket: cfEnv.r2,
      collections: { media: true },
    }),
    seoPlugin({
      generateTitle: ({ doc }: { doc: SeoDoc }) => doc.title ?? doc.name ?? 'MyApp',
      generateDescription: ({ doc }: { doc: SeoDoc }) => doc.description ?? '',
      generateImage: ({ doc }: { doc: SeoDoc }) => {
        const img = doc.image;
        if (typeof img === 'object' && img && 'id' in img) return img.id as number;
        return typeof img === 'number' ? img : '';
      },
      generateURL: ({ doc }: { doc: SeoDoc }) => `${siteUrl}${pagePath(doc.slug) || '/'}`,
    }),
  ],
  sharp,
  editor: lexicalEditor(),
  secret: resolvedSecret,
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: sqliteD1Adapter({
    binding: cfEnv.d1,
    // workerd cannot load `drizzle-kit/api` via `require.resolve`, so disable dev schema push inside Workers.
    push: !cfEnv.isWorkersRuntime,
    // Dev (Node) pushes the schema on the fly; production (Cloudflare Workers) runs these instead.
    ...(prodMigrations ? { prodMigrations } : {}),
  }),
});
