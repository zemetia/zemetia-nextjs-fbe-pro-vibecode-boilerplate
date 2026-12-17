'use client';

import { useLocale } from 'next-intl';
import type { PostHog } from 'posthog-js';
import { Suspense, useEffect, useRef } from 'react';

import { usePathname } from '@/i18n/navigation';

function PostHogPageView({ clientRef }: { clientRef: React.RefObject<PostHog | null> }) {
  const pathname = usePathname();
  const locale = useLocale();

  useEffect(() => {
    clientRef.current?.capture('$pageview', { $current_url: window.location.href });
  }, [pathname, locale, clientRef]);

  return null;
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const clientRef = useRef<PostHog | null>(null);

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;

    let cancelled = false;
    void import('posthog-js').then(({ default: posthog }) => {
      if (cancelled) return;
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
        capture_pageview: false,
        capture_pageleave: true,
        person_profiles: 'identified_only',
      });
      posthog.capture('$pageview', { $current_url: window.location.href });
      clientRef.current = posthog;
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <PostHogPageView clientRef={clientRef} />
      </Suspense>
      {children}
    </>
  );
}
