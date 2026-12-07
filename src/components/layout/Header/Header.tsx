'use client';

import { useTranslations } from 'next-intl';

import { CmsImage } from '@/components/cms/CmsImage';
import { CmsLink, isLocalizedSitePath } from '@/components/cms/CmsLink';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import type { NavigationVO, SiteSettingsVO } from '@/types/value-objects';

export interface HeaderProps {
  className?: string;
  navigation?: NavigationVO['header'] | null;
  settings?: SiteSettingsVO | null;
}

const navLinkClass =
  'text-foreground-muted hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors';

export function Header({ className, navigation, settings }: HeaderProps) {
  const t = useTranslations('navigation');
  const siteName = settings?.siteName || 'NextTemplate';
  const navItems = navigation?.items ?? [];
  const announcement = settings?.announcement;

  return (
    <>
      {announcement && (
        <div className="bg-primary text-primary-foreground px-4 py-2 text-center text-xs font-medium">
          <span>{announcement.text}</span>
          {announcement.link && (
            <>
              {' '}
              {isLocalizedSitePath(announcement.link.href) ? (
                <Link
                  href={announcement.link.href}
                  className="underline underline-offset-2"
                  {...(announcement.link.newTab
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                >
                  {announcement.link.label}
                </Link>
              ) : (
                <a
                  href={announcement.link.href}
                  className="underline underline-offset-2"
                  {...(announcement.link.newTab
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                >
                  {announcement.link.label}
                </a>
              )}
            </>
          )}
        </div>
      )}

      <header
        className={cn(
          'border-border/50 bg-background/80 sticky top-0 z-50 border-b backdrop-blur-md',
          className,
        )}
      >
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Link
            href="/"
            className="text-foreground flex items-center gap-2 font-bold tracking-tight"
          >
            {settings?.logo ? (
              <span className="relative size-7 overflow-hidden rounded-md">
                <CmsImage image={settings.logo} sizes="28px" />
              </span>
            ) : (
              <span
                className="bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-md text-sm font-black"
                aria-hidden="true"
              >
                {siteName.charAt(0).toUpperCase()}
              </span>
            )}
            <span>{siteName}</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 md:flex">
            {navItems.length > 0 ? (
              navItems.map((item, i) => {
                const target = item.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};
                const content = (
                  <>
                    <span>{item.label}</span>
                    {item.badge && (
                      <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                        {item.badge}
                      </Badge>
                    )}
                  </>
                );
                return isLocalizedSitePath(item.href) ? (
                  <Link
                    key={`${item.href}-${i}`}
                    href={item.href}
                    className={navLinkClass}
                    {...target}
                  >
                    {content}
                  </Link>
                ) : (
                  <a
                    key={`${item.href}-${i}`}
                    href={item.href}
                    className={navLinkClass}
                    {...target}
                  >
                    {content}
                  </a>
                );
              })
            ) : (
              <>
                <Link href="/" className={navLinkClass}>
                  {t('home')}
                </Link>
                <Link href="/about" className={navLinkClass}>
                  {t('about')}
                </Link>
              </>
            )}
          </nav>

          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            {navigation?.cta ? (
              <CmsLink link={navigation.cta} size="sm" />
            ) : (
              <>
                <Button size="sm" variant="ghost">
                  {t('signIn')}
                </Button>
                <Button size="sm">{t('getStarted')}</Button>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
