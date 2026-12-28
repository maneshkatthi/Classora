import React from 'react';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent';

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[#F5F5F7] text-[#6E6E73] border-[#E5E5EA]',
  success: 'bg-[#EEF8F1] text-[#1D7A3C] border-[#CBEAD4]',
  warning: 'bg-[#FFF7E8] text-[#9A5B00] border-[#F3DDA8]',
  danger: 'bg-[#FFF0F0] text-[#C92A2A] border-[#F5C2C2]',
  accent: 'bg-[#EEF5FD] text-[#0071E3] border-[#C6DFFA]',
};

export function StatusBadge({ tone = 'neutral', children, className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border leading-5 whitespace-nowrap ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
