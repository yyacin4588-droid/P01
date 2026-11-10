import { cn } from './lib/cn';

const sizes = {
  sm: 'size-7 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-12 text-base',
} as const;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) {
    return '?';
  }
  return parts.map((part) => part.charAt(0).toUpperCase()).join('');
}

export function Avatar({
  name,
  image,
  size = 'md',
  className,
}: {
  readonly name: string;
  readonly image?: string | null;
  readonly size?: keyof typeof sizes;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-primary/12 font-semibold text-primary',
        sizes[size],
        className,
      )}
    >
      {image ? <img src={image} alt="" className="size-full object-cover" /> : getInitials(name)}
    </span>
  );
}
