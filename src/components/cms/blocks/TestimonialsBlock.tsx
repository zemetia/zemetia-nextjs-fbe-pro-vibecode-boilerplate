import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { PageBlockVO } from '@/types/value-objects';

import { SectionHeading } from '../SectionHeading';

type TestimonialsBlockVO = Extract<PageBlockVO, { blockType: 'testimonials' }>;

export function TestimonialsBlock({ block }: { block: TestimonialsBlockVO }) {
  if (block.quotes.length === 0) return null;

  return (
    <section className="border-border/60 bg-surface/50 border-y">
      <div className="container-page py-16 md:py-24">
        <SectionHeading heading={block.heading} align="center" />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {block.quotes.map((q) => (
            <Card key={q.id} className="bg-card/90 flex h-full flex-col justify-between gap-0 py-0">
              <CardContent className="flex flex-1 flex-col p-6 sm:p-7">
                <span
                  aria-hidden="true"
                  className="text-primary text-4xl leading-none font-semibold select-none"
                >
                  &ldquo;
                </span>
                <blockquote className="text-foreground mt-2 flex-1 text-base leading-relaxed sm:text-lg">
                  {q.quote}
                </blockquote>
              </CardContent>
              <Separator />
              <CardFooter className="px-6 py-4 text-sm sm:px-7">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-foreground font-semibold">{q.author}</span>
                  {q.source && <span className="text-muted-foreground">· {q.source}</span>}
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

TestimonialsBlock.displayName = 'TestimonialsBlock';
