import { assertNever } from '@/lib/utils';
import type { PageBlockVO } from '@/types/value-objects';

import { CallToActionBlock } from './blocks/CallToActionBlock';
import { ContentBlock } from './blocks/ContentBlock';
import { FaqBlock } from './blocks/FaqBlock';
import { GalleryBlock } from './blocks/GalleryBlock';
import { HeroBlock } from './blocks/HeroBlock';
import { MediaContentBlock } from './blocks/MediaContentBlock';
import { TestimonialsBlock } from './blocks/TestimonialsBlock';

function renderBlock(block: PageBlockVO, index: number) {
  switch (block.blockType) {
    case 'hero':
      return <HeroBlock block={block} isFirst={index === 0} />;
    case 'content':
      return <ContentBlock block={block} />;
    case 'mediaContent':
      return <MediaContentBlock block={block} />;
    case 'cta':
      return <CallToActionBlock block={block} />;
    case 'faq':
      return <FaqBlock block={block} />;
    case 'gallery':
      return <GalleryBlock block={block} />;
    case 'testimonials':
      return <TestimonialsBlock block={block} />;
    default:
      return assertNever(block);
  }
}

export function RenderBlocks({ blocks }: { blocks: PageBlockVO[] }) {
  return (
    <>
      {blocks.map((block, i) => (
        <div key={block.id || i} id={block.anchorId ?? undefined}>
          {renderBlock(block, i)}
        </div>
      ))}
    </>
  );
}

RenderBlocks.displayName = 'RenderBlocks';
