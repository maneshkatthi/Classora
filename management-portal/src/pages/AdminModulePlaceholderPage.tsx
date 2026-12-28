import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  NoticeBanner,
  type NoticeTone,
} from '@/components/ui/NoticeBanner';

interface AdminModulePlaceholderPageProps {
  title: string;
  description: string;
  apiNote: string;
  noticeTone?: NoticeTone;
}

export function AdminModulePlaceholderPage({
  title,
  description,
  apiNote,
  noticeTone = 'info',
}: AdminModulePlaceholderPageProps) {
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-4xl px-3 sm:px-6 pt-2 sm:pt-3 pb-24 lg:pb-16">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-6 sm:p-8 space-y-6">
        <BorderBeam
          colorFrom="#6D28D9"
          colorTo="#EC4899"
          duration={14}
          borderWidth={1.5}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Admin Module
            </p>
            <h1 className="mt-1 font-editorial text-[30px] font-medium text-[#1D1D1F]">
              {title}
            </h1>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/')}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to Admin Dashboard
          </Button>
        </div>

        <NoticeBanner tone={noticeTone} title="Backend contract status">
          {apiNote}
        </NoticeBanner>

        <EmptyState
          icon={<Construction className="h-5 w-5" />}
          title={`${title} is outside A01`}
          description={description}
          actionLabel="Return to Admin Dashboard"
          onAction={() => navigate('/')}
        />
      </div>
    </main>
  );
}
