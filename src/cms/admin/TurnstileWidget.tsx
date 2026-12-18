'use client';

import { useEffect, useRef } from 'react';

import { createTokenGate } from '@/lib/turnstile/token-gate';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const LOGIN_PATH = /\/api\/users\/login(?:\?|$)/;
const HEADER = 'x-turnstile-token';
const TOKEN_WAIT_MS = 15_000;

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('turnstile script failed')), {
      once: true,
    });
    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

/**
 * Renders the Turnstile widget and attaches its token to Payload's login request as the
 * `x-turnstile-token` header (Payload's login form posts JSON and has no hook for extra fields).
 * The script is only fetched when this component mounts, i.e. on the login screen.
 */
export function TurnstileWidget({ siteKey }: { siteKey: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const gate = createTokenGate();
    let widgetId: string | undefined;
    let cancelled = false;
    const nativeFetch = window.fetch;

    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!LOGIN_PATH.test(url)) return nativeFetch(input, init);

      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : {}));
      // Wait for a token if none is ready yet (first click too early, or a quick retry while the
      // widget is re-issuing one after the previous attempt) instead of sending the login empty.
      const token = await gate.take(TOKEN_WAIT_MS);
      if (token) headers.set(HEADER, token);
      try {
        return await nativeFetch(input, { ...init, headers });
      } finally {
        // Tokens are single use; ask for a fresh one for the next attempt.
        if (widgetId) window.turnstile?.reset(widgetId);
      }
    };

    void loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId = window.turnstile.render(container.current, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          theme: 'auto',
          callback: (value: string) => gate.set(value),
          'expired-callback': () => gate.clear(),
          'error-callback': () => gate.clear(),
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      window.fetch = nativeFetch;
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [siteKey]);

  return <div ref={container} className="za-turnstile" />;
}
