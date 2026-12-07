import type { GlobalConfig } from 'payload';

import { anyone, payloadAccess, payloadAdminHidden } from '../access';
import { link } from '../fields/link';

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  admin: {
    group: 'Site',
    description: 'Brand identity, contact details, social links, and announcement bar.',
    hidden: payloadAdminHidden('site-settings'),
  },
  access: { read: anyone, update: payloadAccess('site-settings', 'edit') },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Brand',
          fields: [
            { name: 'siteName', type: 'text', required: true, defaultValue: 'MyApp' },
            { name: 'tagline', type: 'text', localized: true },
            {
              name: 'logo',
              type: 'upload',
              relationTo: 'media',
              admin: { description: 'Optional brand mark. The site name is used when empty.' },
            },
            {
              name: 'defaultOgImage',
              type: 'upload',
              relationTo: 'media',
              admin: { description: 'Default social share image when a page does not set one.' },
            },
          ],
        },
        {
          label: 'Contact & location',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'contactEmail', type: 'email', admin: { width: '50%' } },
                {
                  name: 'phone',
                  type: 'text',
                  admin: { width: '50%', placeholder: '+1 555 0100' },
                },
              ],
            },
            { name: 'address', type: 'textarea', localized: true },
            { name: 'mapUrl', type: 'text', label: 'Map link' },
            {
              name: 'socialLinks',
              type: 'array',
              admin: { initCollapsed: true },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'platform',
                      type: 'select',
                      required: true,
                      options: [
                        { label: 'Instagram', value: 'instagram' },
                        { label: 'X / Twitter', value: 'x' },
                        { label: 'LinkedIn', value: 'linkedin' },
                        { label: 'GitHub', value: 'github' },
                        { label: 'YouTube', value: 'youtube' },
                        { label: 'Facebook', value: 'facebook' },
                        { label: 'TikTok', value: 'tiktok' },
                        { label: 'Website', value: 'website' },
                      ],
                      admin: { width: '40%' },
                    },
                    { name: 'url', type: 'text', required: true, admin: { width: '60%' } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Announcement',
          fields: [
            { name: 'announcementEnabled', type: 'checkbox', label: 'Show announcement bar' },
            {
              name: 'announcement',
              type: 'text',
              localized: true,
              admin: { condition: (data) => Boolean(data?.['announcementEnabled']) },
            },
            {
              ...link({ name: 'announcementLink', appearances: false, required: false }),
              admin: { condition: (data) => Boolean(data?.['announcementEnabled']) },
            },
          ],
        },
      ],
    },
  ],
};
