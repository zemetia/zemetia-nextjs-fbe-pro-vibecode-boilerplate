/**
 * Generic studio brand marks for the Payload admin.
 * Styled through `.za-wordmark` and `.za-badge` in `src/app/(payload)/custom.css`.
 */

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 190 36"
      fill="none"
      aria-hidden="true"
      className={`za-wordmark ${className ?? ''}`}
    >
      <rect x="0" y="2" width="32" height="32" rx="9" className="za-wordmark__ink" />
      <path
        d="M10 12h12l-12 12h12"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ color: 'var(--brand-navy)' }}
      />
      <text
        x="42"
        y="25"
        fontFamily="Outfit, ui-sans-serif, system-ui, sans-serif"
        fontSize="20"
        fontWeight="700"
        letterSpacing="-0.03em"
        className="za-wordmark__text"
      >
        Zemetia
      </text>
    </svg>
  );
}

/** Login + create-first-user screen. */
export function Logo() {
  return (
    <div className="za-logo">
      <Wordmark className="za-logo__mark" />
      <span className="za-logo__sub">Admin Studio</span>
    </div>
  );
}

/** Top-bar home link + browser-tab icon: 28x28 geometric monogram badge. */
export function Icon() {
  return (
    <svg width={28} height={28} viewBox="0 0 100 100" aria-hidden="true" className="za-badge">
      <circle cx="50" cy="50" r="50" className="za-badge__bg" />
      <path
        d="M32 34h36L32 66h36"
        fill="none"
        stroke="currentColor"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="za-badge__ink"
      />
    </svg>
  );
}
