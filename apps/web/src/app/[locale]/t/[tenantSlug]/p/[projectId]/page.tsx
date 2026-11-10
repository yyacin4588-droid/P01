import { redirect } from 'next/navigation';

export default async function ProjectIndexPage({
  params,
}: {
  readonly params: Promise<{ locale: string; tenantSlug: string; projectId: string }>;
}) {
  const { locale, tenantSlug, projectId } = await params;
  redirect(`/${locale}/t/${tenantSlug}/p/${projectId}/dashboard`);
}
