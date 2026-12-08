import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import type { LinkVO } from '@/types/value-objects';

export interface CmsLinkProps {
  link: LinkVO;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const NON_LOCALIZED_PREFIX = /^\/(?:admin|api|preview)(?:\/|$)/;

/** True when `href` should go through `next-intl`'s locale-aware `<Link>`. */
export const isLocalizedSitePath = (href: string): boolean =>
  href.startsWith('/') && !NON_LOCALIZED_PREFIX.test(href);

export function CmsLink({ link, size = 'lg', className }: CmsLinkProps) {
  const buttonSize = size === 'md' ? 'default' : size;
  const classes = cn(
    buttonVariants({
      variant:
        link.appearance === 'outline' ? 'outline' : link.appearance === 'link' ? 'link' : 'default',
      size: buttonSize,
    }),
    link.appearance !== 'link' && 'rounded-full',
    className,
  );
  const target = link.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  if (isLocalizedSitePath(link.href)) {
    return (
      <Link href={link.href} className={classes} {...target}>
        {link.label}
      </Link>
    );
  }

  return (
    <a href={link.href} className={classes} {...target}>
      {link.label}
    </a>
  );
}

CmsLink.displayName = 'CmsLink';
