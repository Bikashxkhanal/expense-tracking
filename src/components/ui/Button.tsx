'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants = {
      primary:
        'bg-accent text-accent-foreground hover:bg-accent-hover border border-transparent',
      secondary:
        'bg-surface-elevated text-text hover:opacity-90 border border-border',
      outline:
        'bg-transparent text-text hover:bg-surface-elevated border border-border',
      ghost: 'bg-transparent text-text hover:bg-surface-elevated border border-transparent',
      danger: 'bg-danger text-danger-foreground hover:opacity-90 border border-transparent',
    };

    const sizes = {
      sm: 'h-11 px-3 text-xs rounded-lg gap-1.5 min-h-[44px]',
      md: 'h-11 px-4 text-sm rounded-xl gap-2 min-h-[44px]',
      lg: 'h-12 px-5 text-base rounded-xl gap-2 min-h-[48px]',
      icon: 'h-11 w-11 rounded-xl min-h-[44px] min-w-[44px]',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap select-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
