import { APIError, type CollectionConfig } from 'payload';

import { payloadAccess, payloadAdminHidden } from '../cms/access';
import { formatSlug } from '../cms/fields/slug';
import { normalizePermissionMatrix } from '../lib/authz/resolve';
import type { PermissionMatrix } from '../lib/authz/types';

export const Roles: CollectionConfig = {
  slug: 'roles',
  labels: { singular: 'Role', plural: 'Roles' },
  admin: {
    group: 'Admin',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'isSystem', 'isSuperAdmin', 'updatedAt'],
    description: 'Dynamic RBAC roles and per-resource permission matrices.',
    hidden: payloadAdminHidden('roles'),
  },
  access: {
    read: payloadAccess('roles', 'view'),
    create: payloadAccess('roles', 'create'),
    update: payloadAccess('roles', 'edit'),
    delete: payloadAccess('roles', 'delete'),
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (!data) return data;
        if (!data['slug'] && typeof data['name'] === 'string') {
          data['slug'] = formatSlug(data['name']);
        } else if (typeof data['slug'] === 'string') {
          data['slug'] = formatSlug(data['slug']);
        }
        return data;
      },
    ],
    beforeChange: [
      ({ operation, data, originalDoc }) => {
        const orig = originalDoc as
          | {
              isSuperAdmin?: boolean;
              isSystem?: boolean;
              slug?: string;
              permissions?: PermissionMatrix;
            }
          | undefined;

        if (operation === 'update' && orig?.isSuperAdmin) {
          if (data['isSuperAdmin'] === false || data['isSystem'] === false) {
            throw new APIError('Cannot remove Super Admin or system flags', 403);
          }
          if (data['slug'] && data['slug'] !== orig.slug) {
            throw new APIError('Cannot rename Super Admin role slug', 403);
          }
          if (data['permissions'] !== undefined) {
            const prevJson = JSON.stringify(normalizePermissionMatrix(orig.permissions));
            const nextJson = JSON.stringify(
              normalizePermissionMatrix(data['permissions'] as PermissionMatrix),
            );
            if (prevJson !== nextJson) {
              throw new APIError('Super Admin role permissions are locked', 403);
            }
          }
        }

        if (data['permissions'] && typeof data['permissions'] === 'object') {
          data['permissions'] = normalizePermissionMatrix(data['permissions'] as PermissionMatrix);
        } else if (operation === 'create') {
          data['permissions'] = normalizePermissionMatrix({});
        }
        return data;
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        const role = (await req.payload
          .findByID({ collection: 'roles', id, depth: 0, overrideAccess: true, req })
          .catch(() => null)) as { isSystem?: boolean; isSuperAdmin?: boolean } | null;

        if (!role) return;
        if (role.isSystem || role.isSuperAdmin) {
          throw new APIError('Cannot delete system or Super Admin role', 403);
        }

        const { totalDocs } = await req.payload.count({
          collection: 'users',
          where: { role: { equals: id } },
          overrideAccess: true,
          req,
        });
        if (totalDocs > 0) {
          throw new APIError('Cannot delete a role that is still assigned to users', 409);
        }
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      required: true,
      index: true,
      admin: {
        description: 'Stable machine identifier (auto-generated from name if left blank).',
      },
    },
    { name: 'description', type: 'textarea' },
    {
      name: 'isSystem',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'isSuperAdmin',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Locked full-access role.',
      },
    },
    {
      name: 'permissions',
      type: 'json',
      required: true,
      defaultValue: {},
      admin: {
        description:
          'Permission matrix keyed by resource slug: { [resource]: { view, create, edit, delete } }.',
        components: {
          Field: '/cms/admin/fields/PermissionMatrixField#PermissionMatrixField',
        },
      },
    },
  ],
};
