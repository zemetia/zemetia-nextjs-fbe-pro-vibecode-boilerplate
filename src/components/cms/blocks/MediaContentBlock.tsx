import { cn } from '@/lib/cn';
import type { PageBlockVO } from '@/types/value-objects';

import { CmsImage } from '../CmsImage';
import { CmsLink } from '../CmsLink';
import { RichText } from '../RichText';
import { SectionHeading } from '../SectionHeading';

type MediaContentBlockVO = Extract<PageBlockVO, { blockType: 'mediaContent' }>;

export function MediaContentBlock({ block }: { block: MediaContentBlockVO }) {
  return (
    <section className="container-page grid items-center gap-10 py-16 md:grid-cols-2 md:gap-16 md:py-24">
      <div
        className={cn(
          'border-border bg-card relative aspect-[5/4] overflow-hidden rounded-3xl border shadow-sm',
          block.imagePosition === 'right' && 'md:order-2',
        )}
      >
        <CmsImage image={block.image} sizes="(min-width: 768px) 50vw, 100vw" />
      </div>
      <div>
        <SectionHeading eyebrow={block.eyebrow} heading={block.heading} className="mb-6" />
        <RichText data={block.body} />
        {block.links.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-3">
            {block.links.map((l, i) => (
              <CmsLink key={`${l.href}-${l.label}-${i}`} link={l} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

MediaContentBlock.displayName = 'MediaContentBlock';
