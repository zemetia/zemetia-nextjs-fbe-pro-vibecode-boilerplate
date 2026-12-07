import type { GlobalConfig } from 'payload';

import { anyone, payloadAccess, payloadAdminHidden } from '../access';
import { link } from '../fields/link';

export const Footer: GlobalConfig = {
  slug: 'footer',
  label: 'Footer',
  admin: {
    group: 'Site',
    description: 'Footer summary, link columns, copyright text, and social links toggle.',
    hidden: payloadAdminHidden('footer'),
  },
  access: { read: anyone, update: payloadAccess('footer', 'edit') },
  fields: [
    { name: 'blurb', type: 'textarea', localized: true },
    {
      name: 'columns',
      type: 'array',
      maxRows: 3,
      admin: {
        initCollapsed: true,
        components: { RowLabel: '/cms/admin/RowLabel#TextRowLabel' },
      },
      fields: [
        { name: 'heading', type: 'text', localized: true, required: true },
        {
          name: 'links',
          type: 'array',
          maxRows: 6,
          admin: {
            initCollapsed: true,
            components: { RowLabel: '/cms/admin/RowLabel#LinkRowLabel' },
          },
          fields: [link({ appearances: false })],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'copyright',
          type: 'text',
          localized: true,
          admin: {
            width: '60%',
            placeholder: 'MyApp, Inc.',
            description: '"© <year>" is prefixed automatically.',
          },
        },
        {
          name: 'showSocials',
          type: 'checkbox',
          defaultValue: true,
          label: 'Show social links from Site settings',
          admin: { width: '40%', style: { alignSelf: 'flex-end' } },
        },
      ],
    },
    {
      name: 'siteSettingsNote',
      type: 'ui',
      admin: { components: { Field: '/cms/admin/FieldNote#SiteSettingsNote' } },
    },
  ],
};
