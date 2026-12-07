import type { PageBlockVO } from '@/types/value-objects';

import { CmsLink } from '../CmsLink';

type CallToActionBlockVO = Extract<PageBlockVO, { blockType: 'cta' }>;

export function CallToActionBlock({ block }: { block: CallToActionBlockVO }) {
  return (
    <section className="container-page py-16 md:py-24">
      <div className="bg-primary text-primary-foreground relative isolate overflow-hidden rounded-[2rem] px-8 py-14 md:px-16 md:py-20">
        <div
          aria-hidden="true"
          className="bg-primary-foreground/15 absolute -right-24 -bottom-24 -z-10 size-80 rounded-full blur-3xl"
        />
        <div className="max-w-2xl">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-5xl">
            {block.heading}
          </h2>
          {block.body && <p className="mt-4 text-lg leading-relaxed opacity-85">{block.body}</p>}
        </div>
        {block.links.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-3">
            {block.links.map((l, i) => (
              <CmsLink
                key={`${l.href}-${l.label}-${i}`}
                link={l}
                className={
                  i === 0
                    ? 'bg-primary-foreground text-primary hover:bg-primary-foreground/90 shadow-none'
                    : 'border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10'
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

CallToActionBlock.displayName = 'CallToActionBlock';
