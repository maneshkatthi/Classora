import { ArrowLeftRight, GraduationCap } from 'lucide-react';

interface StudentIdentityBarProps {
  rollNumber: string;
  onRequestChange: () => void;
}

export function StudentIdentityBar({
  rollNumber,
  onRequestChange,
}: StudentIdentityBarProps) {
  return (
    <section
      aria-label="Active student workspace"
      className="motion-identity-enter rounded-[18px] bg-[#F2F6FD]/90 border border-[#DFE6F3] px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="h-10 w-10 rounded-[12px] bg-[#E5EFFD] border border-[#D3E3FA] text-[#0071E3] flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <GraduationCap className="h-5 w-5" />
        </div>

        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#636773] leading-none">
            Currently Using
          </p>
          <p className="mt-1 font-mono-code text-[17px] sm:text-[19px] font-medium text-[#1D1D1F] tracking-tight truncate">
            {rollNumber}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRequestChange}
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-[12px] bg-white/95 hover:bg-white active:bg-[#EEF1F6] active:scale-[0.98] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(20,28,46,0.04)] transition-[background-color,border-color,transform] duration-[140ms] ease-[var(--ease-apple)] cursor-pointer shrink-0"
      >
        <ArrowLeftRight className="h-3.5 w-3.5 text-[#636773]" aria-hidden="true" />
        <span>Change</span>
      </button>
    </section>
  );
}
