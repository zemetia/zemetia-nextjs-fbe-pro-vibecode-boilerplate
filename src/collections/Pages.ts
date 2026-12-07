import type { CollectionConfig } from 'payload';

import {
  payloadAccess,
  payloadAdminHidden,
  publishedOrPagesView,
} from '../cms/access';
import { pageBlocks } from '../cms/blocks';
import { seoTab } from '../cms/fields/seo';
import { slugField } from '../cms/fields/slug';
import { pagePath, previewUrl } from '../cms/preview';

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  admin: {
    group: 'Website',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status', 'updatedAt'],
    listSearchableFields: ['title', 'slug'],
    description:
      'Every public page on the site. Build pages from blocks, preview live, then publish.',
    hidden: payloadAdminHidden('pages'),
    livePreview: {
      url: ({ data, locale }) =>
        previewUrl(pagePath(data?.['slug'] as string), locale?.code ?? 'en'),
    },
    preview: (data, { locale }) => previewUrl(pagePath(data?.['slug'] as string), locale ?? 'en'),
  },
  access: {
    read: publishedOrPagesView,
    create: payloadAccess('pages', 'create'),
    update: payloadAccess('pages', 'edit', 'createdBy'),
    delete: payloadAccess('pages', 'delete', 'createdBy'),
  },
  versions: {
    drafts: { autosave: { interval: 400 } },
    maxPerDoc: 30,
  },
  fields: [
    { name: 'title', type: 'text', required: true, localized: true },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Content',
          fields: [
            {
              name: 'layout',
              type: 'blocks',
              blocks: pageBlocks,
              admin: { initCollapsed: true },
            },
          ],
        },
        seoTab,
      ],
    },
    slugField('title', 'Leave empty to generate from the title. Use "home" for the homepage.'),
    {
      name: 'publishedAt',
      type: 'date',
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } },
      hooks: {
        beforeChange: [
          ({ siblingData, value }) =>
            siblingData['_status'] === 'published' && !value ? new Date() : value,
        ],
      },
    },
    {
      name: 'createdBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { position: 'sidebar', readOnly: true },
      hooks: {
        beforeChange: [
          ({ req, operation, value }) => (operation === 'create' && req.user ? req.user.id : value),
        ],
      },
    },
  ],
};
