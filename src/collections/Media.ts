import type { CollectionConfig } from 'payload';

import { anyone, payloadAccess, payloadAdminHidden } from '../cms/access';

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Media', plural: 'Media library' },
  folders: true,
  admin: {
    group: 'Library',
    defaultColumns: ['filename', 'alt', 'filesize', 'updatedAt'],
    description: 'Images and assets used across pages. Set a focal point so crops look right.',
    hidden: payloadAdminHidden('media'),
  },
  access: {
    read: anyone,
    create: payloadAccess('media', 'create'),
    update: payloadAccess('media', 'edit', 'createdBy'),
    delete: payloadAccess('media', 'delete', 'createdBy'),
  },
  upload: {
    staticDir: 'media',
    adminThumbnail: 'thumbnail',
    focalPoint: true,
    crop: true,
    mimeTypes: ['image/*'],
    formatOptions: { format: 'webp', options: { quality: 82 } },
    imageSizes: [
      { name: 'thumbnail', width: 400, height: 400, formatOptions: { format: 'webp' } },
      { name: 'card', width: 900, height: 675, formatOptions: { format: 'webp' } },
      { name: 'hero', width: 2000, formatOptions: { format: 'webp' } },
      { name: 'og', width: 1200, height: 630, formatOptions: { format: 'jpeg' } },
    ],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      localized: true,
      admin: { description: 'Describe the image for screen readers and search engines.' },
    },
    { name: 'caption', type: 'text', localized: true },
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
