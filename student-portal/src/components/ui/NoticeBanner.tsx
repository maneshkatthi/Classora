import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

export type NoticeTone = 'info' | 'warning' | 'danger' | 'success';

interface NoticeBannerProps {
  tone?: NoticeTone;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const styles: Record<NoticeTone, { box: string; icon: React.ReactNode }> = {
  info: {
    box: 'bg-[#F5F5F7] border-[#D2D2D7] text-[#1D1D1F]',
    icon: <Info className="h-4 w-4 text-[#0071E3] shrink-0 mt-0.5" aria-hidden="true" />,
  },
  warning: {
    box: 'bg-[#FFF7E8] border-[#F3DDA8] text-[#9A5B00]',
    icon: <AlertTriangle className="h-4 w-4 text-[#9A5B00] shrink-0 mt-0.5" aria-hidden="true" />,
  },
  danger: {
    box: 'bg-[#FFF0F0] border-[#F5C2C2] text-[#C92A2A]',
    icon: <AlertCircle className="h-4 w-4 text-[#C92A2A] shrink-0 mt-0.5" aria-hidden="true" />,
  },
  success: {
    box: 'bg-[#EEF8F1] border-[#CBEAD4] text-[#1D7A3C]',
    icon: <CheckCircle2 className="h-4 w-4 text-[#1D7A3C] shrink-0 mt-0.5" aria-hidden="true" />,
  },
};

export function NoticeBanner({
  tone = 'info',
  title,
  children,
  action,
  className = '',
}: NoticeBannerProps) {
  const s = styles[tone];
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={`rounded-[14px] border px-4 py-3.5 flex items-start justify-between gap-3 ${s.box} ${className}`}
    >
      <div className="flex items-start gap-2.5 text-[14px] leading-relaxed">
        {s.icon}
        <div>
          {title && <p className="font-semibold mb-0.5">{title}</p>}
          <div>{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
