import type { GlobalConfig } from 'payload';

import { isAdmin } from '../access';
import { link } from '../fields/link';

export const Header: GlobalConfig = {
  slug: 'header',
  label: 'Header',
  admin: {
    group: 'Site',
    description: 'Primary navigation items and optional header call-to-action button.',
  },
  access: { read: () => true, update: isAdmin },
  fields: [
    {
      name: 'navItems',
      type: 'array',
      maxRows: 8,
      admin: {
        initCollapsed: true,
        components: { RowLabel: '/cms/admin/RowLabel#NavItemRowLabel' },
      },
      fields: [
        link({ appearances: false }),
        {
          name: 'badge',
          type: 'text',
          localized: true,
          admin: {
            placeholder: 'New',
            description: 'Optional short pill badge shown next to the navigation item.',
          },
        },
      ],
    },
    { ...link({ name: 'cta', required: false }), label: 'Header CTA button' },
  ],
};
