import { Link } from '@payloadcms/ui';

export function SiteSettingsNote() {
  return (
    <p className="za-note">
      Brand details, contact info, and social links are managed in{' '}
      <Link href="/admin/globals/site-settings">Site settings</Link> — edit them once and every page
      updates.
    </p>
  );
}
