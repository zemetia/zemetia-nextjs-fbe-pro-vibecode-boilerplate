import { timingSafeEqual } from 'node:crypto';
import type { Endpoint, Payload, PayloadRequest } from 'payload';

import { resolveActorFromRequest } from '../../lib/authz/actor';
import { ensureDefaultRoles } from '../../lib/authz/invariants';
import { canAccess } from '../../lib/authz/resolve';
import type { UserStatus } from '../../lib/authz/types';

export interface SeedOptions {
  /** Seed dev/testing accounts for every RBAC role (`admin`, `editor`, `viewer`, `suspended`). */
  includeTestUsers?: boolean;
}

export interface SeedAccountSpec {
  name: string;
  email: string;
  password: string;
  roleSlug: 'super-admin' | 'admin' | 'editor' | 'viewer';
  status: UserStatus;
}

export interface SeedResult {
  rolesEnsured: number;
  createdUsers: string[];
  existingUsers: string[];
  homePageId: number;
  createdHomePage: boolean;
}

function shouldSeedTestUsers(options?: SeedOptions): boolean {
  if (typeof options?.includeTestUsers === 'boolean') return options.includeTestUsers;
  if (process.env['SEED_TEST_USERS'] === 'true') return true;
  if (process.env['SEED_TEST_USERS'] === 'false') return false;
  return process.env['NODE_ENV'] !== 'production';
}

function resolveSeedAccounts(includeTestUsers: boolean): SeedAccountSpec[] {
  const adminEmail = process.env['SEED_ADMIN_EMAIL']?.trim() || 'admin@example.com';
  const adminPassword = process.env['SEED_ADMIN_PASSWORD'] || (includeTestUsers ? 'Admin123!' : '');
  const adminName = process.env['SEED_ADMIN_NAME']?.trim() || 'Super Admin';
  const testPassword = process.env['SEED_TEST_PASSWORD'] || 'TestPass123!';

  const accounts: SeedAccountSpec[] = [];
  if (adminEmail && adminPassword) {
    accounts.push({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      roleSlug: 'super-admin',
      status: 'active',
    });
  }

  if (includeTestUsers) {
    accounts.push(
      {
        name: 'Admin User',
        email: 'admin-user@example.com',
        password: testPassword,
        roleSlug: 'admin',
        status: 'active',
      },
      {
        name: 'Editor User',
        email: 'editor@example.com',
        password: testPassword,
        roleSlug: 'editor',
        status: 'active',
      },
      {
        name: 'Viewer User',
        email: 'viewer@example.com',
        password: testPassword,
        roleSlug: 'viewer',
        status: 'active',
      },
      {
        name: 'Suspended User',
        email: 'suspended@example.com',
        password: testPassword,
        roleSlug: 'viewer',
        status: 'suspended',
      },
    );
  }

  return accounts;
}

export async function seed(
  payload: Payload,
  req: PayloadRequest,
  options?: SeedOptions,
): Promise<SeedResult> {
  // Pin the locale on every call: the Local API writes `locale` back onto the shared `req`.
  const base = {
    req,
    locale: 'en',
    overrideAccess: true,
    context: { disableRevalidate: true },
  } as const;

  // ─── Roles ───────────────────────────────────────────────────────────────
  const superAdminRoleId = await ensureDefaultRoles(payload, req);
  const allRoles = await payload.find({
    ...base,
    collection: 'roles',
    depth: 0,
    limit: 100,
  });
  const roleIdBySlug = new Map(allRoles.docs.map((r) => [r.slug, r.id]));

  // ─── Users ───────────────────────────────────────────────────────────────
  const includeTestUsers = shouldSeedTestUsers(options);
  const accounts = resolveSeedAccounts(includeTestUsers);
  const createdUsers: string[] = [];
  const existingUsers: string[] = [];

  for (const account of accounts) {
    const existing = await payload.find({
      ...base,
      collection: 'users',
      where: { email: { equals: account.email } },
      depth: 0,
      limit: 1,
    });
    if (existing.docs.length > 0) {
      existingUsers.push(account.email);
      continue;
    }

    const roleId = roleIdBySlug.get(account.roleSlug) ?? superAdminRoleId;
    await payload.create({
      ...base,
      collection: 'users',
      data: {
        name: account.name,
        email: account.email,
        password: account.password,
        role: roleId,
        status: account.status,
        tokenVersion: 1,
      },
    });
    createdUsers.push(account.email);
  }

  // Ensure any roleless user created prior to RBAC gets super-admin access so nobody is locked out.
  const roleless = await payload.find({
    ...base,
    collection: 'users',
    where: { role: { exists: false } },
    limit: 100,
  });
  for (const u of roleless.docs) {
    await payload.update({
      ...base,
      collection: 'users',
      id: u.id,
      data: { role: superAdminRoleId, status: 'active' },
    });
  }

  // ─── Pages ───────────────────────────────────────────────────────────────
  const existingHome = await payload.find({
    ...base,
    collection: 'pages',
    where: { slug: { equals: 'home' } },
    depth: 0,
    limit: 1,
  });

  let createdHomePage = false;
  const home =
    existingHome.docs[0] ??
    ((createdHomePage = true),
    await payload.create({
      ...base,
      collection: 'pages',
      data: {
        title: 'Home',
        slug: 'home',
        _status: 'published',
        layout: [
          {
            blockType: 'hero',
            variant: 'minimal',
            eyebrow: 'Zemetia Boilerplate',
            heading: 'Ship modern web apps with Payload CMS on Cloudflare.',
            subheading:
              'Built with Next.js 16, vinext, D1 SQLite, R2 storage, strict TypeScript, and next-intl localization.',
            links: [
              {
                link: {
                  type: 'custom',
                  url: '/about',
                  label: 'Learn more',
                  appearance: 'primary',
                },
              },
              {
                link: {
                  type: 'custom',
                  url: '/admin',
                  label: 'Open CMS Admin',
                  appearance: 'outline',
                },
              },
            ],
          },
          {
            blockType: 'testimonials',
            heading: 'Engineered for clarity',
            quotes: [
              {
                quote:
                  'Edge-ready Payload CMS with D1 and R2 means zero cold-start database pools and global media delivery.',
                author: 'Architecture Team',
                source: 'Cloudflare Workers + vinext',
              },
              {
                quote:
                  'Strict DTO-to-VO boundaries keep CMS schema changes isolated from your presentation components.',
                author: 'Frontend Guild',
                source: 'Next.js 16 + TypeScript 6',
              },
              {
                quote:
                  'Built-in draft mode, live preview, localization, and accessible blocks ready to customize.',
                author: 'Product Engineering',
                source: 'Zemetia Studio',
              },
            ],
          },
          {
            blockType: 'faq',
            heading: 'Frequently asked questions',
            items: [
              {
                question: 'How do I customize this homepage?',
                answer:
                  'Open the Admin Studio at /admin, edit the Home page blocks, preview changes live, and publish.',
              },
              {
                question: 'Where are uploaded images stored?',
                answer:
                  'Media files are stored in Cloudflare R2 and served through /api/media/file/... with pre-generated WebP variants.',
              },
            ],
          },
          {
            blockType: 'cta',
            heading: 'Ready to build your product?',
            body: 'Replace these starter blocks in the CMS admin or add your own domain collections.',
            links: [
              {
                link: {
                  type: 'custom',
                  url: '/admin',
                  label: 'Open Admin Studio',
                  appearance: 'primary',
                },
              },
            ],
          },
        ],
      },
    }));

  // ─── Globals ─────────────────────────────────────────────────────────────
  await payload.updateGlobal({
    ...base,
    slug: 'site-settings',
    data: {
      siteName: process.env['NEXT_PUBLIC_APP_NAME'] || 'MyApp',
      tagline: 'Production-ready Next.js + Payload CMS on Cloudflare Workers.',
      contactEmail: 'contact@example.com',
      announcementEnabled: false,
    },
  });

  await payload.updateGlobal({
    ...base,
    slug: 'header',
    data: {
      navItems: [
        {
          link: { type: 'reference', reference: home.id, label: 'Home' },
        },
        {
          link: { type: 'custom', url: '/about', label: 'About' },
        },
      ],
      cta: {
        type: 'custom',
        url: '/admin',
        label: 'Admin Studio',
        appearance: 'primary',
      },
    },
  });

  await payload.updateGlobal({
    ...base,
    slug: 'footer',
    data: {
      blurb: 'Production-ready Next.js + Payload CMS boilerplate on Cloudflare Workers.',
      columns: [
        {
          heading: 'Navigation',
          links: [
            { link: { type: 'reference', reference: home.id, label: 'Home' } },
            { link: { type: 'custom', url: '/about', label: 'About' } },
          ],
        },
        {
          heading: 'Platform',
          links: [
            { link: { type: 'custom', url: '/admin', label: 'Admin Studio' } },
            { link: { type: 'custom', url: '/api/health', label: 'API Health', newTab: true } },
          ],
        },
      ],
      copyright: process.env['NEXT_PUBLIC_APP_NAME'] || 'MyApp, Inc.',
      showSocials: true,
    },
  });

  return {
    rolesEnsured: allRoles.docs.length,
    createdUsers,
    existingUsers,
    homePageId: home.id,
    createdHomePage,
  };
}

async function isAuthenticatedAdmin(req: PayloadRequest): Promise<boolean> {
  const actor = await resolveActorFromRequest(req);
  if (!actor) return false;
  return Boolean(actor.role?.isSuperAdmin || canAccess(actor, 'pages', 'create'));
}

// `POST /api/seed` authenticates with SEED_SECRET (or an authenticated admin session).
function hasSeedSecret(req: PayloadRequest): boolean {
  const secret = process.env['SEED_SECRET'];
  const given = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!secret || secret.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const seedEndpoint: Endpoint = {
  path: '/seed',
  method: 'post',
  handler: async (req) => {
    if (!(await isAuthenticatedAdmin(req)) && !hasSeedSecret(req)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const existing = await req.payload.count({ collection: 'pages', overrideAccess: true });
    if (existing.totalDocs > 0) {
      return Response.json(
        { error: 'Content already exists — seeding only runs on an empty site.' },
        { status: 409 },
      );
    }

    try {
      await seed(req.payload, req);
      return Response.json({ ok: true });
    } catch (error) {
      req.payload.logger.error({ err: error, msg: 'Seeding failed' });
      return Response.json({ error: 'Seeding failed — see server logs.' }, { status: 500 });
    }
  },
};
