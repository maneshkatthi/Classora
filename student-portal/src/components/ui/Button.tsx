import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0071E3] text-white hover:bg-[#0077ED] active:bg-[#005BB5] border border-transparent shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
  secondary:
    'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED] active:bg-[#DCDCE2] border border-transparent',
  outline:
    'bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] active:bg-[#E8E8ED] border border-[#D2D2D7]',
  ghost:
    'bg-transparent text-[#1D1D1F] hover:bg-[#F5F5F7] active:bg-[#E8E8ED] border border-transparent',
  destructive:
    'bg-[#FFF0F0] text-[#C92A2A] hover:bg-[#FFE0E0] active:bg-[#FFD0D0] border border-[#F5C2C2]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 text-[13px] rounded-[10px] gap-1.5',
  md: 'min-h-[44px] px-4 text-[14px] rounded-[12px] gap-2',
  lg: 'min-h-[52px] px-5 text-[15px] rounded-[14px] gap-2.5',
  icon: 'min-h-[44px] min-w-[44px] p-2.5 rounded-[12px] justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      className = '',
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center font-medium transition-[background-color,border-color,color,transform,box-shadow] duration-[140ms] ease-[var(--ease-apple)] active:scale-[0.98] select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : leftIcon ? (
          <span className="shrink-0 inline-flex items-center" aria-hidden="true">
            {leftIcon}
          </span>
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
