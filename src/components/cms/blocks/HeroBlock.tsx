import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import type { PageBlockVO } from '@/types/value-objects';

import { CmsImage } from '../CmsImage';
import { CmsLink } from '../CmsLink';

type HeroBlockVO = Extract<PageBlockVO, { blockType: 'hero' }>;

export function HeroBlock({ block, isFirst }: { block: HeroBlockVO; isFirst: boolean }) {
  const Heading = isFirst ? 'h1' : 'h2';

  const copy = (
    <>
      {block.eyebrow && (
        <Badge
          variant="secondary"
          className="border-border bg-secondary/80 text-primary mb-5 border px-3 py-1 text-xs font-semibold tracking-[0.14em] uppercase"
        >
          {block.eyebrow}
        </Badge>
      )}
      <Heading className="text-foreground text-3xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">
        {block.heading}
      </Heading>
      {block.subheading && (
        <p className="text-muted-foreground mt-6 max-w-xl text-base leading-relaxed sm:text-lg md:text-xl">
          {block.subheading}
        </p>
      )}
      {block.links.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-3 sm:mt-9">
          {block.links.map((l, i) => (
            <CmsLink key={`${l.href}-${l.label}-${i}`} link={l} />
          ))}
        </div>
      )}
    </>
  );

  if (block.variant === 'fullBleed') {
    return (
      <section className="relative isolate flex min-h-[72vh] items-end overflow-hidden">
        <CmsImage image={block.image} sizes="100vw" priority={isFirst} className="-z-20" />
        <div
          aria-hidden="true"
          className="from-background via-background/70 to-background/10 absolute inset-0 -z-10 bg-gradient-to-t"
        />
        <div className="container-page pt-32 pb-14 md:pt-36 md:pb-24">
          <div className="max-w-3xl">{copy}</div>
        </div>
      </section>
    );
  }

  if (block.variant === 'minimal') {
    return (
      <section className="border-border/60 relative overflow-hidden border-b">
        <div
          aria-hidden="true"
          className="bg-primary-subtle pointer-events-none absolute -top-40 -right-40 size-[420px] rounded-full blur-3xl md:size-[520px]"
        />
        <div className="container-page relative py-16 sm:py-20 md:py-28">
          <div className="max-w-3xl">{copy}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="container-page grid items-center gap-10 py-14 md:gap-12 md:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div className={cn('order-2 lg:order-1')}>{copy}</div>
      <div className="border-border bg-card relative order-1 aspect-[4/5] overflow-hidden rounded-3xl border shadow-sm lg:order-2">
        <CmsImage image={block.image} sizes="(min-width: 1024px) 45vw, 100vw" priority={isFirst} />
      </div>
    </section>
  );
}

HeroBlock.displayName = 'HeroBlock';
