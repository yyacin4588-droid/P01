import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthenticatedRedirect } from '@/components/landing/authenticated-redirect';
import { LandingCapabilities } from '@/components/landing/landing-capabilities';
import { LandingCta } from '@/components/landing/landing-cta';
import { LandingFooter } from '@/components/landing/landing-footer';
import { LandingHeader } from '@/components/landing/landing-header';
import { LandingHero } from '@/components/landing/landing-hero';
import { LandingLifecycle } from '@/components/landing/landing-lifecycle';
import { LandingSecurity } from '@/components/landing/landing-security';
import { LandingShowcase } from '@/components/landing/landing-showcase';
import { routing } from '@/i18n/routing';
import { SESSION_COOKIE_PREFIX, SITE_URL } from '@/lib/config';

function isSessionCookie(name: string): boolean {
  return (
    name === SESSION_COOKIE_PREFIX ||
    name.startsWith(`${SESSION_COOKIE_PREFIX}.`) ||
    name === `__Secure-${SESSION_COOKIE_PREFIX}` ||
    name.startsWith(`__Secure-${SESSION_COOKIE_PREFIX}.`)
  );
}

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }
  const t = await getTranslations({ locale, namespace: 'landing.meta' });
  const title = t('title');
  const description = t('description');
  const canonical = `/${locale}`;
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    alternates: {
      canonical,
      languages: {
        ar: '/ar',
        fr: '/fr',
        en: '/en',
        'x-default': '/ar',
      },
    },
    openGraph: {
      type: 'website',
      siteName: 'P01 Platform',
      title,
      description,
      url: canonical,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    robots: { index: true, follow: true },
  };
}

export default async function LandingPage({
  params,
}: {
  readonly params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const hasSession = (await cookies()).getAll().some((cookie) => isSessionCookie(cookie.name));
  if (hasSession) {
    return <AuthenticatedRedirect />;
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <LandingHeader />
      <main id="main-content">
        <LandingHero />
        <LandingCapabilities />
        <LandingLifecycle />
        <LandingShowcase />
        <LandingSecurity />
        <LandingCta />
      </main>
      <LandingFooter />
    </div>
  );
}

export const dynamic = 'force-dynamic';
