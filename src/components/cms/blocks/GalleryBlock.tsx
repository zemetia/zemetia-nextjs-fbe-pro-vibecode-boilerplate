import { cn } from '@/lib/cn';
import type { PageBlockVO } from '@/types/value-objects';

import { CmsImage } from '../CmsImage';
import { SectionHeading } from '../SectionHeading';

type GalleryBlockVO = Extract<PageBlockVO, { blockType: 'gallery' }>;

export function GalleryBlock({ block }: { block: GalleryBlockVO }) {
  if (block.images.length === 0) return null;

  return (
    <section className="container-page py-16 md:py-24">
      <SectionHeading heading={block.heading} />
      <div className="grid auto-rows-[180px] grid-cols-2 gap-3 md:auto-rows-[240px] md:grid-cols-4">
        {block.images.map((image, i) => (
          <figure
            key={`${image.url}-${i}`}
            className={cn(
              'border-border bg-card relative overflow-hidden rounded-2xl border',
              i % 5 === 0 && 'col-span-2 row-span-2',
            )}
          >
            <CmsImage image={image} sizes="(min-width: 768px) 25vw, 50vw" />
          </figure>
        ))}
      </div>
    </section>
  );
}

GalleryBlock.displayName = 'GalleryBlock';
