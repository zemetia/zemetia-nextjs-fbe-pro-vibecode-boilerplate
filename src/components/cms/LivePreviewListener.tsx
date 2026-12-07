'use client';

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react';

import { appUrl } from '@/config/app-url';
import { useRouter } from '@/i18n/navigation';

/** Re-renders the server page whenever an editor autosaves in the admin's Live Preview pane. */
export function LivePreviewListener() {
  const router = useRouter();
  const serverURL = appUrl ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return <RefreshRouteOnSave refresh={() => router.refresh()} serverURL={serverURL} />;
}

LivePreviewListener.displayName = 'LivePreviewListener';
