import bookleyMarkUrl from '@/assets/brand/bookley-mark-raw.png';

interface BookleyLogoProps {
  size?: number;
  className?: string;
}

/**
 * Bookley brand mark: coffee cup resting on a book with bookmark ribbon.
 */
export function BookleyLogo({ size = 28, className }: BookleyLogoProps) {
  return (
    <img
      src={bookleyMarkUrl}
      alt="Bookley"
      width={size}
      height={size}
      draggable={false}
      className={`select-none object-contain dark:invert ${className ?? ''}`}
    />
  );
}
