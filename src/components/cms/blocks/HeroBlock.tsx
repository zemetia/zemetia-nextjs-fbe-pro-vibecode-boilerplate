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
        <p className="text-primary mb-5 text-xs font-semibold tracking-[0.2em] uppercase">
          {block.eyebrow}
        </p>
      )}
      <Heading className="text-foreground text-4xl leading-[1.06] font-semibold tracking-tight text-balance md:text-6xl">
        {block.heading}
      </Heading>
      {block.subheading && (
        <p className="text-foreground-muted mt-6 max-w-xl text-lg leading-relaxed md:text-xl">
          {block.subheading}
        </p>
      )}
      {block.links.length > 0 && (
        <div className="mt-9 flex flex-wrap gap-3">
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
        <div className="container-page pt-36 pb-16 md:pb-24">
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
          className="bg-primary-subtle pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full blur-3xl"
        />
        <div className="container-page relative py-20 md:py-28">
          <div className="max-w-3xl">{copy}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="container-page grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div className={cn('order-2 lg:order-1')}>{copy}</div>
      <div className="border-border relative order-1 aspect-[4/5] overflow-hidden rounded-[2rem] border lg:order-2">
        <CmsImage image={block.image} sizes="(min-width: 1024px) 45vw, 100vw" priority={isFirst} />
      </div>
    </section>
  );
}

HeroBlock.displayName = 'HeroBlock';
