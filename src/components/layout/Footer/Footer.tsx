import { isLocalizedSitePath } from '@/components/cms/CmsLink';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import type { LinkVO, NavigationVO, SiteSettingsVO } from '@/types/value-objects';

export interface FooterProps {
  className?: string;
  navigation?: NavigationVO['footer'] | null;
  settings?: SiteSettingsVO | null;
}

const STARTER_LINKS = [
  { label: 'Next.js', href: 'https://nextjs.org' },
  { label: 'Storybook', href: 'https://storybook.js.org' },
  { label: 'next-intl', href: 'https://next-intl-docs.vercel.app' },
  { label: 'Tailwind CSS', href: 'https://tailwindcss.com' },
] as const;

const linkClass = 'text-muted-foreground hover:text-foreground text-sm transition-colors';

function FooterLink({ link }: { link: LinkVO }) {
  const target = link.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  if (isLocalizedSitePath(link.href)) {
    return (
      <Link href={link.href} className={linkClass} {...target}>
        {link.label}
      </Link>
    );
  }
  return (
    <a href={link.href} className={linkClass} {...target}>
      {link.label}
    </a>
  );
}

export function Footer({ className, navigation, settings }: FooterProps) {
  const year = new Date().getFullYear();
  const hasCmsContent = Boolean(
    navigation && (navigation.columns.length > 0 || navigation.blurb || navigation.copyright),
  );

  if (!hasCmsContent) {
    return (
      <footer className={cn('border-border/60 bg-surface border-t', className)}>
        <div className="container-page flex flex-col items-center justify-between gap-4 py-8 sm:flex-row">
          <p className="text-muted-foreground text-sm">
            © {year} {settings?.siteName || 'NextTemplate'}. Built with{' '}
            <span className="text-primary">♥</span>
          </p>

          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
            {STARTER_LINKS.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    );
  }

  const siteName = settings?.siteName || 'MyApp';
  const blurb = navigation?.blurb ?? settings?.tagline;
  const socials = navigation?.showSocials ? (settings?.socialLinks ?? []) : [];
  const copyright = navigation?.copyright || siteName;

  return (
    <footer className={cn('border-border/60 bg-surface border-t', className)}>
      <div className="container-page py-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-[1.5fr_repeat(3,minmax(0,1fr))] md:gap-10">
          <div className="space-y-3 sm:col-span-2 md:col-span-1">
            <Link href="/" className="text-foreground text-base font-bold tracking-tight">
              {siteName}
            </Link>
            {blurb && (
              <p className="text-muted-foreground max-w-sm text-sm leading-relaxed">{blurb}</p>
            )}
            {settings?.contactEmail && (
              <p className="text-muted-foreground text-sm">
                <a href={`mailto:${settings.contactEmail}`} className="hover:text-foreground">
                  {settings.contactEmail}
                </a>
              </p>
            )}
          </div>

          {navigation?.columns.map((col, idx) => (
            <nav key={`${col.heading}-${idx}`} aria-label={col.heading} className="space-y-3">
              <h2 className="text-foreground text-xs font-semibold tracking-wider uppercase">
                {col.heading}
              </h2>
              <ul className="space-y-2.5">
                {col.links.map((link, linkIdx) => (
                  <li key={`${link.href}-${linkIdx}`}>
                    <FooterLink link={link} />
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <Separator className="my-8" />

        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-muted-foreground text-sm">
            © {year} {copyright}
          </p>

          {socials.length > 0 && (
            <nav aria-label="Social links" className="flex flex-wrap items-center gap-4">
              {socials.map((social, idx) => (
                <a
                  key={`${social.platform}-${idx}`}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(linkClass, 'capitalize')}
                >
                  {social.platform}
                </a>
              ))}
            </nav>
          )}
        </div>
      </div>
    </footer>
  );
}

Footer.displayName = 'Footer';
