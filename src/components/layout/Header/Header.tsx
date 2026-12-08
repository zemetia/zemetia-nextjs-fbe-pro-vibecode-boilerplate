'use client';

import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CmsImage } from '@/components/cms/CmsImage';
import { CmsLink, isLocalizedSitePath } from '@/components/cms/CmsLink';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import type { NavigationVO, SiteSettingsVO } from '@/types/value-objects';

export interface HeaderProps {
  className?: string;
  navigation?: NavigationVO['header'] | null;
  settings?: SiteSettingsVO | null;
}

const navLinkClass =
  'text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium transition-colors';

const mobileNavLinkClass =
  'text-foreground hover:bg-accent hover:text-accent-foreground flex items-center justify-between rounded-lg px-3 py-2.5 text-base font-medium transition-colors';

function BrandMark({ siteName, logo }: { siteName: string; logo: SiteSettingsVO['logo'] }) {
  if (logo) {
    return (
      <span className="relative size-7 shrink-0 overflow-hidden rounded-md">
        <CmsImage image={logo} sizes="28px" />
      </span>
    );
  }

  return (
    <span
      className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-sm font-black"
      aria-hidden="true"
    >
      {siteName.charAt(0).toUpperCase()}
    </span>
  );
}

export function Header({ className, navigation, settings }: HeaderProps) {
  const t = useTranslations('navigation');
  const siteName = settings?.siteName || 'NextTemplate';
  const navItems = navigation?.items ?? [];
  const announcement = settings?.announcement;

  const renderNavItems = (mobile: boolean) => {
    const linkClass = mobile ? mobileNavLinkClass : navLinkClass;

    if (navItems.length === 0) {
      const defaults = [
        { href: '/', label: t('home') },
        { href: '/about', label: t('about') },
      ];

      return defaults.map((item) =>
        mobile ? (
          <SheetClose asChild key={item.href}>
            <Link href={item.href} className={linkClass}>
              <span>{item.label}</span>
            </Link>
          </SheetClose>
        ) : (
          <Link key={item.href} href={item.href} className={linkClass}>
            <span>{item.label}</span>
          </Link>
        ),
      );
    }

    return navItems.map((item, i) => {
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

      const node = isLocalizedSitePath(item.href) ? (
        <Link key={`${item.href}-${i}`} href={item.href} className={linkClass} {...target}>
          {content}
        </Link>
      ) : (
        <a key={`${item.href}-${i}`} href={item.href} className={linkClass} {...target}>
          {content}
        </a>
      );

      return mobile ? (
        <SheetClose asChild key={`${item.href}-${i}`}>
          {node}
        </SheetClose>
      ) : (
        node
      );
    });
  };

  return (
    <>
      {announcement && (
        <div className="bg-primary text-primary-foreground px-4 py-2 text-center text-xs font-medium">
          <div className="container-page">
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
        </div>
      )}

      <header
        className={cn(
          'border-border/60 bg-background/85 sticky top-0 z-50 border-b backdrop-blur-md',
          className,
        )}
      >
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Link
            href="/"
            className="text-foreground flex min-w-0 items-center gap-2.5 font-bold tracking-tight"
          >
            <BrandMark siteName={siteName} logo={settings?.logo ?? null} />
            <span className="truncate">{siteName}</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 md:flex">
            {renderNavItems(false)}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <div className="hidden items-center gap-2 md:flex">
              {navigation?.cta ? (
                <CmsLink link={navigation.cta} size="sm" />
              ) : (
                <>
                  <Button size="sm" variant="ghost">
                    {t('signIn')}
                  </Button>
                  <Button size="sm" className="rounded-full">
                    {t('getStarted')}
                  </Button>
                </>
              )}
            </div>

            <Sheet>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="md:hidden"
                  aria-label={t('openMenu')}
                >
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[min(85vw,22rem)] gap-0 p-0">
                <SheetHeader className="border-border border-b px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-2.5 text-base">
                    <BrandMark siteName={siteName} logo={settings?.logo ?? null} />
                    <span className="truncate">{siteName}</span>
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Primary site navigation menu
                  </SheetDescription>
                </SheetHeader>

                <nav aria-label="Mobile navigation" className="flex flex-col gap-1 p-4">
                  {renderNavItems(true)}
                </nav>

                <Separator />

                <div className="mt-auto flex flex-col gap-3 p-4">
                  {navigation?.cta ? (
                    <SheetClose asChild>
                      <CmsLink link={navigation.cta} size="md" className="w-full" />
                    </SheetClose>
                  ) : (
                    <>
                      <Button variant="outline" className="w-full">
                        {t('signIn')}
                      </Button>
                      <Button className="w-full rounded-full">{t('getStarted')}</Button>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
    </>
  );
}

Header.displayName = 'Header';
