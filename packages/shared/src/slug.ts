export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateTenantSlug(name: string, fallbackId: string): string {
  const base = slugify(name).slice(0, 40).replace(/-+$/g, '');
  if (base.length >= 2) {
    return base;
  }
  return `t-${fallbackId.replace(/-/g, '').slice(0, 10)}`;
}
