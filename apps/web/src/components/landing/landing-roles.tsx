import { DraftingCompass, HardHat, LayoutDashboard } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './section-heading';

const ROLES = [
  { key: 'manager', icon: LayoutDashboard },
  { key: 'design', icon: DraftingCompass },
  { key: 'site', icon: HardHat },
] as const;

export async function LandingRoles() {
  const t = await getTranslations('landing');

  return (
    <section
      id="roles"
      className="scroll-mt-20 border-b border-border/70 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('roles.eyebrow')}
          title={t('roles.title')}
          subtitle={t('roles.subtitle')}
        />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {ROLES.map((role) => {
            const Icon = role.icon;
            return (
              <article
                key={role.key}
                className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]"
              >
                <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {t(`roles.items.${role.key}.title`)}
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                  {t(`roles.items.${role.key}.body`)}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
