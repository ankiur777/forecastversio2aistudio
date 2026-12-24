import { cn } from '@/lib/utils';

export const BRAND_LOGO_SRC = '/assets/aistudio/image_9b409e9f.png';

type BrandLogoProps = {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'mark';
  rounded?: boolean;
};

const FULL_SIZE_CLASSES = {
  sm: 'h-7 w-auto',
  md: 'h-9 w-auto',
  lg: 'h-12 w-auto',
  xl: 'h-16 w-auto',
};

const MARK_SIZE_CLASSES = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
  xl: 'h-14 w-14',
};

/**
 * Renders the official uploaded VITTVEDA brand logo verbatim without
 * recreating, distorting, or recolouring the artwork.
 *
 * The source artwork has a solid #0B3D2E forest-green background (562x355).
 * When placed on matching #0B3D2E surfaces, it sits seamlessly with zero borders.
 */
export function BrandLogo({
  className,
  size = 'md',
  variant = 'full',
  rounded = false,
}: BrandLogoProps) {
  if (variant === 'mark') {
    // Tightly frame the left "V" emblem from the official logo using overflow clipping
    // without distorting or modifying the image itself.
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-start overflow-hidden bg-[#0B3D2E]',
          rounded ? 'rounded-lg' : 'rounded-md',
          MARK_SIZE_CLASSES[size],
          className
        )}
        aria-label="VITTVEDA"
      >
        <img
          src={BRAND_LOGO_SRC}
          alt="VITTVEDA"
          className="h-full max-w-none select-none object-cover object-left"
          style={{ width: '310%', transform: 'translateX(-4%)' }}
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center bg-[#0B3D2E]',
        rounded && 'rounded-lg px-2 py-1',
        className
      )}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt="VITTVEDA"
        className={cn('block select-none object-contain', FULL_SIZE_CLASSES[size])}
        draggable={false}
      />
    </span>
  );
}
