import type { Payload, PayloadRequest } from 'payload';

import { DEFAULT_ROLE_TEMPLATES } from './resources';

/**
 * Ensures the 4 built-in system roles (`super-admin`, `admin`, `editor`, `viewer`) exist in D1.
 * Returns the `super-admin` role document ID so first-user registration never creates an orphan.
 */
export async function ensureDefaultRoles(
  payload: Payload,
  req?: PayloadRequest,
): Promise<number> {
  const existing = await payload.find({
    collection: 'roles',
    depth: 0,
    limit: 100,
    overrideAccess: true,
    ...(req ? { req } : {}),
  });

  const bySlug = new Map(existing.docs.map((doc) => [doc.slug, doc.id]));
  let superAdminId = bySlug.get('super-admin');

  for (const tpl of DEFAULT_ROLE_TEMPLATES) {
    if (bySlug.has(tpl.slug)) continue;
    const created = await payload.create({
      collection: 'roles',
      depth: 0,
      overrideAccess: true,
      ...(req ? { req } : {}),
      data: {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        isSystem: tpl.isSystem,
        isSuperAdmin: tpl.isSuperAdmin,
        permissions: tpl.permissions,
      },
    });
    if (tpl.isSuperAdmin) {
      superAdminId = created.id;
    }
  }

  if (typeof superAdminId !== 'number') {
    throw new Error('Failed to resolve super-admin role');
  }
  return superAdminId;
}

/** True when at least one other active user holds an `isSuperAdmin` role. */
export async function hasOtherActiveSuperAdmin(
  payload: Payload,
  excludeUserId: number,
  req?: PayloadRequest,
): Promise<boolean> {
  const { docs: superRoles } = await payload.find({
    collection: 'roles',
    where: { isSuperAdmin: { equals: true } },
    depth: 0,
    limit: 50,
    overrideAccess: true,
    ...(req ? { req } : {}),
  });
  const superRoleIds = superRoles.map((r) => r.id);
  if (superRoleIds.length === 0) return true;

  const { totalDocs } = await payload.count({
    collection: 'users',
    where: {
      and: [
        { id: { not_equals: excludeUserId } },
        { status: { equals: 'active' } },
        { role: { in: superRoleIds } },
      ],
    },
    overrideAccess: true,
    ...(req ? { req } : {}),
  });

  return totalDocs > 0;
}
