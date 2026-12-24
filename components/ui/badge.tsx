import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground hover:bg-primary/90',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80',
        destructive:
          'border-[#D95353]/20 bg-[#D95353]/10 text-[#B43838] dark:border-[#D95353]/30 dark:bg-[#D95353]/15 dark:text-[#F49A9A]',
        success:
          'border-[#16875D]/20 bg-[#E5F7F0] text-[#0B3D2E] dark:border-[#2DBF91]/30 dark:bg-[#2DBF91]/15 dark:text-[#86E6C6]',
        warning:
          'border-[#D99A32]/25 bg-[#D99A32]/12 text-[#8F6012] dark:border-[#D99A32]/30 dark:bg-[#D99A32]/15 dark:text-[#F0C87A]',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
