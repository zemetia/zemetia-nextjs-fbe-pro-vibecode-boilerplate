import { Layers } from 'lucide-react';

/** Shared brand mark matching the ArchaDev indigo layers icon badge. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={className ?? 'za-icon-badge'} aria-hidden="true">
      <Layers strokeWidth={1.75} />
    </span>
  );
}

/** Form header for Login & CreateFirstUser screens inside `.login__brand`. */
export function Logo() {
  return (
    <div className="za-logo">
      <div className="za-logo__mobile-brand" aria-hidden="true">
        <span className="za-icon-badge">
          <Layers strokeWidth={1.75} />
        </span>
        <span className="za-logo__mobile-brand-name">
          Payload <span>· Cloudflare</span>
        </span>
      </div>
      <h1 className="za-logo__heading">Sign in to workspace</h1>
      <p className="za-logo__sub">Enter your credentials to access Payload admin</p>
    </div>
  );
}

/** Top-bar home link & browser-tab icon: 28x28 indigo rounded layers badge. */
export function Icon() {
  return (
    <span className="za-icon-badge" aria-hidden="true">
      <Layers strokeWidth={1.75} />
    </span>
  );
}
