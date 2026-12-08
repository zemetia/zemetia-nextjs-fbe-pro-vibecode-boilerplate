import { Layers } from 'lucide-react';

/** Left dark architectural prism panel for the Payload Admin login screen. */
export function LoginHero() {
  return (
    <aside className="za-login-hero" aria-label="Workspace overview">
      <svg
        className="za-login-hero__backdrop"
        viewBox="0 0 580 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="zaPrism1"
            x1="580"
            y1="0"
            x2="120"
            y2="540"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#818cf8" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#4f46e5" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="zaPrism2"
            x1="480"
            y1="-20"
            x2="40"
            y2="420"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.16" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="zaPrism3"
            x1="580"
            y1="160"
            x2="220"
            y2="620"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity="0.14" />
            <stop offset="60%" stopColor="#4f46e5" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="zaEdge1"
            x1="580"
            y1="360"
            x2="120"
            y2="520"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity="0.22" />
            <stop offset="60%" stopColor="#818cf8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="zaEdge2"
            x1="440"
            y1="0"
            x2="40"
            y2="410"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.18" />
            <stop offset="65%" stopColor="#6366f1" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="zaBottomFade"
            x1="0"
            y1="440"
            x2="0"
            y2="900"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#050811" stopOpacity="0" />
            <stop offset="50%" stopColor="#050811" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <polygon points="340,-20 580,-20 580,380 110,520" fill="url(#zaPrism1)" />
        <polygon points="190,-20 450,-20 580,210 30,410" fill="url(#zaPrism2)" />
        <polygon points="440,120 580,120 580,540 220,620" fill="url(#zaPrism3)" />
        <line x1="340" y1="-20" x2="110" y2="520" stroke="url(#zaEdge2)" strokeWidth="1" />
        <line x1="580" y1="380" x2="110" y2="520" stroke="url(#zaEdge1)" strokeWidth="1" />
        <rect x="0" y="440" width="580" height="460" fill="url(#zaBottomFade)" />
      </svg>

      <div className="za-login-hero__lockup">
        <span className="za-login-hero__mark" aria-hidden="true">
          <Layers strokeWidth={1.75} />
        </span>
        <span className="za-login-hero__brand">
          Payload <span>· Cloudflare</span>
        </span>
      </div>

      <div className="za-login-hero__copy">
        <h2 className="za-login-hero__title">
          Edge-native content
          <br />
          and <span>access control.</span>
        </h2>
        <p className="za-login-hero__sub">
          Manage collections, R2 media, analytics, and role-based permissions from a single
          Cloudflare Workers workspace.
        </p>
      </div>

      <div className="za-login-hero__footer">
        <span>v3.0 · Cloudflare Workers &amp; D1</span>
        <span className="za-login-hero__status">
          <span className="za-login-hero__dot" aria-hidden="true" />
          All systems operational
        </span>
      </div>
    </aside>
  );
}
