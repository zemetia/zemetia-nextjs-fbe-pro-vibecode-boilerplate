import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import type { PageBlockVO } from '@/types/value-objects';

import { SectionHeading } from '../SectionHeading';

type FaqBlockVO = Extract<PageBlockVO, { blockType: 'faq' }>;

/** Radix Accordion via shadcn/ui — FAQPage JSON-LD is emitted by CmsPage. */
export function FaqBlock({ block }: { block: FaqBlockVO }) {
  if (block.items.length === 0) return null;

  return (
    <section className="container-page py-16 md:py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHeading heading={block.heading} />
        <Accordion type="single" collapsible className="border-border border-y">
          {block.items.map((item) => (
            <AccordionItem key={item.id} value={item.id}>
              <AccordionTrigger className="py-5 text-base font-medium hover:no-underline sm:text-lg">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground max-w-2xl pb-5 text-base leading-relaxed">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

FaqBlock.displayName = 'FaqBlock';
