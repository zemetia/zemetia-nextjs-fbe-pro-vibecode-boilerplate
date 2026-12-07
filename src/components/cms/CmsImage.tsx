import Image from 'next/image';

import { cn } from '@/lib/cn';
import type { ImageVO } from '@/types/value-objects';

export interface CmsImageProps {
  image: ImageVO | null;
  sizes: string;
  priority?: boolean;
  /** `eager` for images that start hidden (e.g. off-screen carousel slides). */
  loading?: 'eager' | 'lazy';
  className?: string;
}

/** Fills its relatively positioned parent. Falls back to a subtle token gradient when no photo is set. */
export function CmsImage({ image, sizes, priority, loading, className }: CmsImageProps) {
  if (!image) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'bg-surface-raised absolute inset-0 bg-[radial-gradient(120%_120%_at_100%_0%,var(--color-primary-subtle),transparent_60%),radial-gradient(100%_100%_at_0%_100%,var(--color-surface-overlay),transparent_60%)]',
          className,
        )}
      />
    );
  }

  return (
    <Image
      src={image.url}
      alt={image.alt}
      fill
      sizes={sizes}
      priority={priority}
      loading={priority ? undefined : loading}
      // Payload serves media from `/api/media/file/...` (dynamic route handler), which vinext's
      // `/_next/image` endpoint rejects because it only optimizes static assets.
      unoptimized
      className={cn('object-cover', className)}
      style={{ objectPosition: image.position }}
    />
  );
}

CmsImage.displayName = 'CmsImage';
