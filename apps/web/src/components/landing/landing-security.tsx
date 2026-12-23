import { DatabaseBackup, LockKeyhole, ScrollText, UsersRound } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './section-heading';

const ITEMS = [
  { key: 'tenancy', icon: LockKeyhole },
  { key: 'roles', icon: UsersRound },
  { key: 'audit', icon: ScrollText },
  { key: 'backup', icon: DatabaseBackup },
] as const;

export async function LandingSecurity() {
  const t = await getTranslations('landing');

  return (
    <section
      id="security"
      className="scroll-mt-20 border-b border-border/70 bg-surface py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <SectionHeading
              eyebrow={t('security.eyebrow')}
              title={t('security.title')}
              subtitle={t('security.subtitle')}
            />
          </div>

          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
            {ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.key} className="border-t border-border pt-5">
                  <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-base font-semibold tracking-tight">
                    {t(`security.items.${item.key}.title`)}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    {t(`security.items.${item.key}.body`)}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
