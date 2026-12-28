import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { EmptyState } from '@/components/ui/EmptyState';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
}

export function ModulePlaceholderPage({
  title,
  description,
}: ModulePlaceholderPageProps) {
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

        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E5E9F2]">
          <h1 className="font-editorial text-[30px] font-medium text-[#1D1D1F]">
            {title}
          </h1>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/')}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to Dashboard
          </Button>
        </div>

        <EmptyState
          icon={<Construction className="h-5 w-5" />}
          title={`${title} — Scheduled Next`}
          description={description}
          actionLabel="Return to C01 Dashboard"
          onAction={() => navigate('/')}
        />
      </div>
    </main>
  );
}
