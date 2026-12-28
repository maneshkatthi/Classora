import { useBoard } from '@/lib/useBoard'
import { saved } from '@/lib/offline'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Play, Search, FolderOpen } from 'lucide-react';
import { studentApi } from '@/lib/api';
import { formatBytes, formatIstDisplay } from '@/lib/format';
import type { SystemStatus } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { BorderBeam } from '@/components/ui/border-beam';
import { EmptyState } from '@/components/ui/EmptyState';
import { StudentIdentityBar } from '@/components/ui/StudentIdentityBar';

interface BrowseClassPageProps {
  rollNumber: string | null;
  systemStatus: SystemStatus | null;
  onRequestChangeRoll: () => void;
}

export function BrowseClassPage({
  rollNumber,
  systemStatus,
  onRequestChangeRoll,
}: BrowseClassPageProps) {
  const navigate = useNavigate();
  const {subjects,selectedSubjectId,select,presentations,loadingSubjects,loadingList,error,setError,offline,refresh,
    state,busy,chosen,setChosen,available,prepare,clear}=useBoard()
  const [rollSearch,setRollSearch]=useState('')
  const [confirmClear,setConfirmClear]=useState(false)
  const filtered = useMemo(() => {
    const q = rollSearch.trim().toUpperCase();
    if (!q) return presentations;
    return presentations.filter((p) => p.roll_number.endsWith(q));
  }, [presentations, rollSearch]);

  const handleDownload = async (versionId: string) => {
    try {
      const local=await saved(versionId).catch(()=>undefined)
      if(local){
        const a=document.createElement('a');a.href=URL.createObjectURL(local.blob);a.download=presentations.find(f=>f.version_id===versionId)?.original_filename??'presentation.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return
      }
      const { download_url, filename } = await studentApi.getPresentationDownload(
        versionId
      );
      const a = document.createElement('a');
      a.href = download_url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError((err as Error).message || 'Unable to download presentation.');
    }
  };

  return (
    <main className="motion-page-enter mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-24 sm:pb-14">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8">
        <BorderBeam colorFrom="#6D28D9" colorTo="#EC4899" duration={14} borderWidth={1.5} />
        {rollNumber && (
          <div className="mb-6">
            <StudentIdentityBar
              rollNumber={rollNumber}
              onRequestChange={onRequestChangeRoll}
            />
          </div>
        )}
        <div className="pb-6 border-b border-[#E5E9F2]">
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
            Shared Class Repository
          </p>
          <h1 className="mt-1 font-editorial text-[30px] sm:text-[36px] font-medium text-[#1D1D1F] leading-tight">
            Class Presentations
          </h1>
          <p className="mt-2 text-[14px] text-[#636773]">
            View or download submitted seminar presentations across the class.
          </p>
        </div>

      {/* Subject pills */}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Subjects">
        {loadingSubjects ? (
          <div className="h-10 w-48 rounded-full bg-[#F5F5F7] animate-pulse" />
        ) : (
          subjects.map((sub) => {
            const active = sub.id === selectedSubjectId;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={busy} onClick={() => select(sub.id)}
                className={`min-h-[40px] px-4 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                }`}
              >
                {sub.name}
              </button>
            );
          })
        )}
      </div>

      <section className="mt-5 space-y-3" aria-label="Offline files">
        <div className="flex flex-wrap gap-2 items-center">
          <Button disabled={busy||offline||!available||loadingList||!presentations.some(f=>f.detected_format==='PDF'&&state[f.version_id]!=='Ready')}
            onClick={()=>prepare(chosen.length?presentations.filter(f=>chosen.includes(f.version_id)):presentations)}>
            {busy?'Preparing…':chosen.length?'Prepare selected ('+chosen.length+')':'Prepare subject'}
          </Button>
          <Button variant="outline" disabled={busy||loadingSubjects} onClick={refresh}>Refresh</Button>
          <Button variant="ghost" disabled={busy||loadingList} onClick={()=>setConfirmClear(true)}>Clear offline files</Button>
        </div>
        <p className="text-sm text-[#636773]" role="status">
          {offline?'Offline · Showing the last saved list. Reconnect to check for replacements.':
            !available?'Offline preparation requires the installed site cache in a supported browser.':
            'Select PDFs or prepare this subject. Ready files are saved only on this device. PowerPoint requires internet.'}
        </p>
      </section>
      <ConfirmDialog open={confirmClear} title="Clear offline files?" destructive
        description="Remove saved PDFs and slide positions for all subjects on this device? Class uploads will stay available online."
        confirmLabel="Clear files" onCancel={()=>setConfirmClear(false)} onConfirm={()=>{setConfirmClear(false);void clear()}}/>

      <div className="mt-5 relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868B]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={rollSearch}
          onChange={(e) => setRollSearch(e.target.value)}
          placeholder="Filter by roll number…"
          aria-label="Filter by roll number"
          className="w-full min-h-[46px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-[#0071E3] text-[14px] text-[#1D1D1F] placeholder:text-[#86868B]"
        />
      </div>

      {error && (
        <NoticeBanner tone="danger" className="mt-5">
          {error}
        </NoticeBanner>
      )}

      <div className="mt-6 space-y-3">
        {loadingList ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="motion-skeleton h-[80px] rounded-[16px] bg-[#EEF1F6]" />
          ))
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="h-5 w-5" />}
            title="No presentations found"
            description={
              rollSearch
                ? `No submitted presentations matched "${rollSearch.trim()}".`
                : 'No students have submitted a presentation for this subject yet.'
            }
          />
        ) : (
          filtered.map((item) => (
            <div
              key={item.version_id}
              className="motion-card rounded-[16px] border border-[#D2D2D7] hover:border-[#B8C0D0] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-code text-[15px] font-medium text-[#1D1D1F]">
                    {item.roll_number}
                  </span>
                  <StatusBadge
                    tone={item.readiness === 'Submitted' ? 'success' : 'danger'}
                  >
                    {item.readiness === 'Submitted' ? 'Submitted' : 'Needs Re-upload'}
                  </StatusBadge>
                  <StatusBadge tone={state[item.version_id]==='Ready'?'success':state[item.version_id]==='Outdated'?'warning':state[item.version_id]==='Retry'?'danger':'neutral'}>
                    {state[item.version_id]??(item.detected_format==='PDF'?'Unavailable':'Online only')}
                  </StatusBadge>
                  {item.detected_format==='PDF' && state[item.version_id]!=='Ready' && available && !offline &&
                    <label className="flex gap-2 items-center min-h-11 text-sm cursor-pointer">
                      <input type="checkbox" className="size-5" disabled={busy} aria-label={'Prepare '+item.roll_number}
                        checked={chosen.includes(item.version_id)}
                        onChange={()=>setChosen(old=>old.includes(item.version_id)?old.filter(x=>x!==item.version_id):[...old,item.version_id])}/>
                      Select
                    </label>}
                  {state[item.version_id]==='Retry'&&<Button variant="outline" disabled={busy||offline} onClick={()=>prepare([item])}>Retry</Button>}
                  {item.uploaded_by_cr && (
                    <StatusBadge tone="accent">Uploaded by CR</StatusBadge>
                  )}
                </div>
                <p className="mt-1 text-[13px] text-[#6E6E73] truncate">
                  {item.original_filename} · {item.detected_format} ·{' '}
                  {formatBytes(item.file_size_bytes)} ·{' '}
                  {formatIstDisplay(item.activated_at_ist)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="primary"
                  size="md"
                  disabled={
                    busy || (offline && state[item.version_id]!=='Ready') || Boolean(systemStatus?.system_reset_in_progress) ||
                    item.readiness === 'Problem'
                  }
                  onClick={() => navigate(`/present/${item.version_id}`)}
                  leftIcon={<Play className="h-3.5 w-3.5 fill-current" />}
                >
                  Present
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={
                    busy || (offline && state[item.version_id]!=='Ready') || Boolean(systemStatus?.system_reset_in_progress) ||
                    item.readiness === 'Problem'
                  }
                  onClick={() => handleDownload(item.version_id)}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
      </div>
    </main>
  );
}
