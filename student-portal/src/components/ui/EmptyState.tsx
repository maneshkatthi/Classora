import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-[18px] border border-[#E5E5EA] bg-[#F5F5F7]/60 px-6 py-12 text-center">
      {icon && (
        <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#E5E5EA] text-[#6E6E73]">
          {icon}
        </div>
      )}
      <h3 className="font-editorial text-[20px] font-medium text-[#1D1D1F]">{title}</h3>
      <p className="mt-1.5 mx-auto max-w-md text-[14px] text-[#6E6E73] leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="outline" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
