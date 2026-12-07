'use client';

import { useState } from 'react';

export function SeedButton() {
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const run = async () => {
    setState('loading');
    setMessage('');
    try {
      const res = await fetch('/api/seed', { method: 'POST', credentials: 'include' });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setState('done');
        window.location.reload();
      } else {
        setState('error');
        setMessage(body.error ?? 'Something went wrong');
      }
    } catch {
      setState('error');
      setMessage('Network error while seeding');
    }
  };

  return (
    <div className="za-seed">
      <div>
        <h2 className="za-panel__title">Start with starter content</h2>
        <p className="za-empty">
          Creates a starter Home page plus default Site Settings, Header, and Footer globals — all
          editable. Only runs on an empty site.
        </p>
        {state === 'error' && <p className="za-seed__error">{message}</p>}
      </div>
      <button
        type="button"
        className="za-seed__btn"
        onClick={run}
        disabled={state === 'loading' || state === 'done'}
      >
        {state === 'loading' ? 'Creating…' : state === 'done' ? 'Done' : 'Load starter content'}
      </button>
    </div>
  );
}
