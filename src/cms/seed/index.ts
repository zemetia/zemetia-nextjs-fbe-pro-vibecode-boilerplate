import { timingSafeEqual } from 'node:crypto';
import type { Endpoint, Payload, PayloadRequest } from 'payload';

import { resolveActorFromRequest } from '../../lib/authz/actor';
import { ensureDefaultRoles } from '../../lib/authz/invariants';
import { canAccess } from '../../lib/authz/resolve';

export async function seed(payload: Payload, req: PayloadRequest) {
  // Pin the locale on every call: the Local API writes `locale` back onto the shared `req`.
  const base = {
    req,
    locale: 'en',
    overrideAccess: true,
    context: { disableRevalidate: true },
  } as const;

  // ─── Roles ───────────────────────────────────────────────────────────────
  const superAdminRoleId = await ensureDefaultRoles(payload, req);

  // ─── Users ───────────────────────────────────────────────────────────────
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = process.env;
  const { totalDocs: userCount } = await payload.count({ ...base, collection: 'users' });
  if (userCount === 0 && email && password) {
    await payload.create({
      ...base,
      collection: 'users',
      data: {
        name: process.env['SEED_ADMIN_NAME'] || 'Admin',
        email,
        password,
        role: superAdminRoleId,
        status: 'active',
        tokenVersion: 1,
      },
    });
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
  const home = await payload.create({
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
  });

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
