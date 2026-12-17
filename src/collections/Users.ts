import { APIError, type CollectionConfig, type Where } from 'payload';

import { payloadAccess, payloadFieldAccess } from '../cms/access';
import { resolveActorFromRequest } from '../lib/authz/actor';
import { ensureDefaultRoles, hasOtherActiveSuperAdmin } from '../lib/authz/invariants';
import { scopeWhere } from '../lib/authz/resolve';
import { requireTurnstileOnLogin } from '../lib/turnstile/hook';

const extractRoleId = (value: unknown): number | null => {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'number') {
    return value.id;
  }
  return null;
};

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Team member', plural: 'Team' },
  // `depth: 1` populates `user.role` in auth sessions for synchronous admin UI & sidebar checks.
  auth: {
    depth: 1,
    tokenExpiration: 60 * 60 * 24 * 7,
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
  },
  admin: {
    group: 'Admin',
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'role', 'status', 'updatedAt'],
    description: 'Team accounts governed by dynamic RBAC roles and status lifecycle.',
    hidden: true,
  },
  access: {
    read: async ({ req }) => {
      if (!req.user) return false;
      const actor = await resolveActorFromRequest(req);
      if (!actor) return false;
      const scoped = scopeWhere(actor, 'users', 'view', 'id');
      if (scoped === true) return true;
      return { id: { equals: req.user.id } } as Where;
    },
    create: payloadAccess('users', 'create'),
    update: async ({ req }) => {
      if (!req.user) return false;
      const actor = await resolveActorFromRequest(req);
      if (!actor) return false;
      const scoped = scopeWhere(actor, 'users', 'edit', 'id');
      if (scoped === true) return true;
      return { id: { equals: req.user.id } } as Where;
    },
    delete: payloadAccess('users', 'delete'),
  },
  hooks: {
    // Cloudflare Turnstile gate: runs before the user lookup and password check.
    beforeOperation: [requireTurnstileOnLogin],
    beforeLogin: [
      ({ user }) => {
        const status = (user as { status?: string }).status;
        if (status && status !== 'active') {
          throw new APIError('Account is not active. Contact an administrator.', 403);
        }
        return user;
      },
    ],
    afterLogin: [
      async ({ user, req }) => {
        await req.payload
          .update({
            collection: 'users',
            id: user.id,
            data: { lastLoginAt: new Date().toISOString() },
            overrideAccess: true,
            req,
          })
          .catch(() => null);
      },
    ],
    beforeChange: [
      async ({ req, operation, data, originalDoc }) => {
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({
            collection: 'users',
            overrideAccess: true,
            req,
          });
          if (totalDocs === 0 && !data['role']) {
            data['role'] = await ensureDefaultRoles(req.payload, req);
            data['status'] = 'active';
          }
          if (typeof data['tokenVersion'] !== 'number') {
            data['tokenVersion'] = 1;
          }
          return data;
        }

        if (operation === 'update' && originalDoc) {
          const orig = originalDoc as {
            id: number;
            role?: unknown;
            status?: string;
            tokenVersion?: number;
          };
          const prevRoleId = extractRoleId(orig.role);
          const nextRoleId = data['role'] !== undefined ? extractRoleId(data['role']) : prevRoleId;
          const prevStatus = orig.status ?? 'active';
          const nextStatus = typeof data['status'] === 'string' ? data['status'] : prevStatus;

          const roleChanged = nextRoleId !== prevRoleId;
          const statusChanged = nextStatus !== prevStatus;

          if (roleChanged || statusChanged) {
            data['tokenVersion'] = (orig.tokenVersion ?? 1) + 1;

            if (prevRoleId && prevStatus === 'active') {
              const prevRole = (await req.payload
                .findByID({
                  collection: 'roles',
                  id: prevRoleId,
                  depth: 0,
                  overrideAccess: true,
                  req,
                })
                .catch(() => null)) as { isSuperAdmin?: boolean } | null;

              const demotingOrDeactivating =
                nextStatus !== 'active' ||
                (nextRoleId !== prevRoleId &&
                  !(await (async () => {
                    if (!nextRoleId) return false;
                    const nextRole = (await req.payload
                      .findByID({
                        collection: 'roles',
                        id: nextRoleId,
                        depth: 0,
                        overrideAccess: true,
                        req,
                      })
                      .catch(() => null)) as { isSuperAdmin?: boolean } | null;
                    return Boolean(nextRole?.isSuperAdmin);
                  })()));

              if (prevRole?.isSuperAdmin && demotingOrDeactivating) {
                const hasOther = await hasOtherActiveSuperAdmin(req.payload, orig.id, req);
                if (!hasOther) {
                  throw new APIError(
                    'Cannot deactivate or demote the last active Super Admin',
                    409,
                  );
                }
              }
            }
          }
        }
        return data;
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        if (req.user && Number(id) === req.user.id) {
          throw new APIError('You cannot delete your own account', 403);
        }
        const target = (await req.payload
          .findByID({ collection: 'users', id, depth: 1, overrideAccess: true, req })
          .catch(() => null)) as {
          id: number;
          status?: string;
          role?: { isSuperAdmin?: boolean } | number | null;
        } | null;

        if (!target) return;
        const isSuper =
          target.role && typeof target.role === 'object' && Boolean(target.role.isSuperAdmin);
        if (isSuper && (target.status ?? 'active') === 'active') {
          const hasOther = await hasOtherActiveSuperAdmin(req.payload, target.id, req);
          if (!hasOther) {
            throw new APIError('Cannot delete the last active Super Admin', 409);
          }
        }
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true, defaultValue: 'Team member' },
    {
      name: 'role',
      type: 'relationship',
      relationTo: 'roles',
      saveToJWT: true,
      access: {
        create: payloadFieldAccess('users', 'create'),
        update: payloadFieldAccess('users', 'edit'),
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      saveToJWT: true,
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Invited', value: 'invited' },
        { label: 'Suspended', value: 'suspended' },
      ],
      access: {
        create: payloadFieldAccess('users', 'create'),
        update: payloadFieldAccess('users', 'edit'),
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'tokenVersion',
      type: 'number',
      required: true,
      defaultValue: 1,
      saveToJWT: true,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'lastLoginAt',
      type: 'date',
      access: {
        create: () => false,
        update: () => false,
      },
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
};
