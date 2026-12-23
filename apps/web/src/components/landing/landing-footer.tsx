import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function LandingFooter() {
  const t = await getTranslations('landing');
  const common = await getTranslations('common');
  const year = new Date().getFullYear();

  return (
    <footer className="bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-tight text-primary-foreground">
              P01
            </span>
            <span className="text-sm font-semibold tracking-tight">{common('appName')}</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{t('footer.tagline')}</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('footer.note')}</p>
        </div>

        <nav aria-label={t('nav.menu')} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <a
            href="#features"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.features')}
          </a>
          <a
            href="#lifecycle"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.lifecycle')}
          </a>
          <a
            href="#preview"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.preview')}
          </a>
          <a
            href="#roles"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.roles')}
          </a>
          <a
            href="#security"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.security')}
          </a>
          <Link
            href="/sign-in"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.signIn')}
          </Link>
          <Link
            href="/sign-up"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('nav.getStarted')}
          </Link>
        </nav>
      </div>

      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>{t('footer.rights', { year })}</p>
          <p>{common('tagline')}</p>
        </div>
      </div>
    </footer>
  );
}
