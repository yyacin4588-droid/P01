import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = {
    ar: `${SITE_URL}/ar`,
    fr: `${SITE_URL}/fr`,
    en: `${SITE_URL}/en`,
    'x-default': `${SITE_URL}/ar`,
  };
  const lastModified = new Date();

  return (['ar', 'fr', 'en'] as const).map((locale) => ({
    url: `${SITE_URL}/${locale}`,
    lastModified,
    changeFrequency: 'monthly',
    priority: 1,
    alternates: { languages },
  }));
}
