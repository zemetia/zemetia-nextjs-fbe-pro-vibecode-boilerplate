import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Typography } from '@/components/ui/Typography';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';

const STACK_ITEMS = [
  { label: 'Next.js 15', color: 'text-white' },
  { label: 'React 19', color: 'text-cyan-400' },
  { label: 'TypeScript', color: 'text-blue-400' },
  { label: 'Tailwind v4', color: 'text-teal-400' },
  { label: 'next-intl', color: 'text-violet-400' },
  { label: 'Zustand', color: 'text-orange-400' },
  { label: 'Storybook 8', color: 'text-pink-400' },
  { label: 'Vitest', color: 'text-green-400' },
] as const;

export default function HomePage() {
  const t = useTranslations('home');

  const features = [
    { key: 'i18n', badge: 'next-intl v3' },
    { key: 'components', badge: 'CVA + Tailwind' },
    { key: 'storybook', badge: 'Storybook 8' },
    { key: 'services', badge: 'Typed Fetch' },
    { key: 'testing', badge: 'Vitest + RTL' },
    { key: 'typescript', badge: 'Strict Mode' },
  ] as const;

  return (
    <>
      <Header />
      <main>
        {/* Hero */}
        <section className="container-page flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center py-24 text-center">
          <Badge variant="secondary" className="mb-6">
            {t('hero.badge')}
          </Badge>

          <Typography
            variant="h1"
            className="from-foreground to-foreground-muted mb-6 max-w-3xl bg-gradient-to-b bg-clip-text text-balance text-transparent"
            style={{ whiteSpace: 'pre-line' }}
          >
            {t('hero.title')}
          </Typography>

          <Typography variant="lead" className="text-foreground-muted mb-10 max-w-xl">
            {t('hero.description')}
          </Typography>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Button size="lg">{t('hero.ctaPrimary')}</Button>
            <Button size="lg" variant="outline">
              {t('hero.ctaSecondary')}
            </Button>
          </div>

          {/* Ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
          >
            <div
              className="absolute top-1/3 left-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-10 blur-3xl"
              style={{ background: 'var(--color-primary)' }}
            />
          </div>
        </section>

        {/* Features */}
        <section className="container-page py-24">
          <div className="mb-12 text-center">
            <Typography variant="h2" className="mb-3">
              {t('features.heading')}
            </Typography>
            <Typography variant="lead" className="text-foreground-muted">
              {t('features.subheading')}
            </Typography>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ key, badge }) => (
              <Card key={key} className="border-gradient transition-shadow hover:shadow-lg">
                <CardHeader>
                  <Badge variant="outline" className="mb-2 w-fit text-xs">
                    {badge}
                  </Badge>
                  <CardTitle>{t(`features.${key}.title`)}</CardTitle>
                  <CardDescription>{t(`features.${key}.description`)}</CardDescription>
                </CardHeader>
                <CardContent />
              </Card>
            ))}
          </div>
        </section>

        {/* Stack */}
        <section className="container-page pb-24">
          <Typography variant="h3" className="text-foreground-muted mb-8 text-center">
            {t('stack.heading')}
          </Typography>
          <div className="flex flex-wrap justify-center gap-3">
            {STACK_ITEMS.map(({ label, color }) => (
              <span
                key={label}
                className={`border-border bg-surface rounded-full border px-4 py-1.5 font-mono text-sm font-medium ${color}`}
              >
                {label}
              </span>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
