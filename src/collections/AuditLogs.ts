import type { CollectionConfig } from 'payload';

import { payloadAccess, payloadAdminHidden } from '../cms/access';

export const AuditLogs: CollectionConfig = {
  slug: 'audit-logs',
  labels: { singular: 'Audit log', plural: 'Audit logs' },
  admin: {
    group: 'Admin',
    useAsTitle: 'action',
    defaultColumns: ['action', 'actorEmail', 'targetType', 'summary', 'createdAt'],
    description: 'Append-only audit trail of security, user, role, and CMS events.',
    hidden: payloadAdminHidden('audit-logs'),
  },
  access: {
    read: payloadAccess('audit-logs', 'view'),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    {
      name: 'actor',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    { name: 'actorEmail', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'action', type: 'text', required: true, index: true, admin: { readOnly: true } },
    {
      name: 'targetType',
      type: 'select',
      required: true,
      options: [
        { label: 'User', value: 'user' },
        { label: 'Role', value: 'role' },
        { label: 'CMS', value: 'cms' },
      ],
      admin: { readOnly: true },
    },
    { name: 'targetId', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'summary', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'metadata', type: 'json', admin: { readOnly: true } },
    { name: 'ip', type: 'text', admin: { readOnly: true } },
  ],
};
