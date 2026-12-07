import { cn } from '@/lib/cn';
import type { PageBlockVO } from '@/types/value-objects';

import { RichText } from '../RichText';

type ContentBlockVO = Extract<PageBlockVO, { blockType: 'content' }>;

export function ContentBlock({ block }: { block: ContentBlockVO }) {
  return (
    <section className="container-page py-16 md:py-20">
      <RichText
        data={block.body}
        className={cn('mx-auto', block.width === 'wide' ? 'max-w-5xl' : 'max-w-2xl')}
      />
    </section>
  );
}

ContentBlock.displayName = 'ContentBlock';
