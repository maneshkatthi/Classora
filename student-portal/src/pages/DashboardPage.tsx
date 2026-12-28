import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileText,
  Lock,
  Play,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import { studentApi } from '@/lib/api';
import { formatBytes, formatIstDisplay } from '@/lib/format';
import type { PublicPresentation, PublicSubject, SystemStatus } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { BorderBeam } from '@/components/ui/border-beam';
import { StudentIdentityBar } from '@/components/ui/StudentIdentityBar';
import { SubjectUploadControl } from '@/components/SubjectUploadControl';

interface DashboardPageProps {
  studentId: string;
  rollNumber: string;
  systemStatus: SystemStatus | null;
  onRefreshStatus: () => void;
  onRequestChangeRoll: () => void;
  onUploadActiveChange: (active: boolean) => void;
}

interface SubjectRowData {
  topic?:string|null;
  subject: PublicSubject;
  presentation: PublicPresentation | null;
}


export function DashboardPage({
  studentId,
  rollNumber,
  systemStatus,
  onRefreshStatus,
  onRequestChangeRoll,
  onUploadActiveChange,
}: DashboardPageProps) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<SubjectRowData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await studentApi.dashboard(studentId, signal);
        if (data.roll_number !== rollNumber) { navigate('/', {replace:true}); return }
        setRows(data.rows);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if ((err as {code?:string}).code==='SELECT_ROLL_AGAIN') { navigate('/', {replace:true}); return }
        setError((err as Error).message || 'Unable to load subjects.');
      } finally {
        setLoading(false);
      }
    },
    [studentId,rollNumber,navigate]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const handleDownload = async (versionId: string) => {
    setActionError(null);
    try {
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
      setActionError((err as Error).message || 'Unable to download presentation.');
    }
  };

  const handleDownloadTopics = async (subjectId: string) => {
    setActionError(null);
    try {
      const { download_url, original_filename } =
        await studentApi.getTopicAllocation(subjectId);
      const a = document.createElement('a');
      a.href = download_url;
      a.download = original_filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setActionError(
        (err as Error).message || 'Unable to download topic allocation.'
      );
    }
  };

  const uploadsGloballyBlocked = Boolean(
    systemStatus?.global_pause || systemStatus?.system_reset_in_progress
  );

  return (
    <main className="motion-page-enter mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-24 sm:pb-14">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8 space-y-6">
        <BorderBeam colorFrom="#6D28D9" colorTo="#EC4899" duration={14} borderWidth={1.5} />
        <StudentIdentityBar
          rollNumber={rollNumber}
          onRequestChange={onRequestChangeRoll}
        />

        {/* System banners */}
        {systemStatus?.system_reset_in_progress && (
          <NoticeBanner tone="danger" title="System reset in progress">
            {systemStatus.student_message ||
              'System reset in progress. Uploads and viewing are temporarily unavailable.'}
          </NoticeBanner>
        )}
        {!systemStatus?.system_reset_in_progress &&
          (systemStatus?.maintenance_enabled || systemStatus?.global_pause) && (
            <NoticeBanner tone="warning" title="Notice">
              {systemStatus.maintenance_message ||
                'Uploads are temporarily paused. You can still view, download, and delete existing presentations.'}
            </NoticeBanner>
          )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Seminar Workspace
            </p>
            <h1 className="mt-1 font-editorial text-[30px] sm:text-[36px] font-medium text-[#1D1D1F] leading-tight">
              Your Subjects
            </h1>
          </div>
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              onRefreshStatus();
              loadDashboard();
            }}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>

      {actionError && (
        <NoticeBanner tone="danger" className="mt-5">
          {actionError}
        </NoticeBanner>
      )}

      {/* Subject List */}
      <div className="mt-6 space-y-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="motion-skeleton h-[132px] rounded-[18px] bg-[#EEF1F6]"
            />
          ))
        ) : error ? (
          <NoticeBanner
            tone="danger"
            title="Unable to load subjects"
            action={
              <Button variant="outline" size="sm" onClick={() => loadDashboard()}>
                Retry
              </Button>
            }
          >
            {error}
          </NoticeBanner>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No subjects available"
            description="No seminar subjects have been created yet. Please check back later."
          />
        ) : (
          rows.map(({ subject, presentation, topic }) => {
            const isLocked = !subject.student_uploads_enabled;
            const uploadDisabled = isLocked || uploadsGloballyBlocked;
            const uploadDisabledReason = systemStatus?.system_reset_in_progress
              ? 'System reset in progress'
              : systemStatus?.global_pause
                ? 'Uploads are globally paused'
                : isLocked
                  ? 'Uploads are locked for this subject'
                  : null;

            return (
              <section
                key={subject.id}
                aria-label={subject.name}
                className="motion-card rounded-[18px] border border-[#D2D2D7] hover:border-[#B8C0D0] bg-white p-5 sm:p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-editorial text-[22px] sm:text-[24px] font-medium text-[#1D1D1F]">
                        {subject.name}
                      </h2>
                      {topic && <span className="text-sm break-words text-[#636773]">{topic}</span>}
                      {isLocked && (
                        <StatusBadge tone="warning">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Uploads Locked
                        </StatusBadge>
                      )}
                      {presentation ? (
                        presentation.readiness === 'Submitted' ? (
                          <StatusBadge tone="success">Submitted</StatusBadge>
                        ) : (
                          <StatusBadge tone="danger">Needs Re-upload</StatusBadge>
                        )
                      ) : (
                        <StatusBadge tone="neutral">Not Submitted</StatusBadge>
                      )}
                      {presentation?.uploaded_by_cr && (
                        <StatusBadge tone="accent">Uploaded by CR</StatusBadge>
                      )}
                    </div>

                    {presentation ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#6E6E73]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]">
                          <FileText className="h-3.5 w-3.5 text-[#6E6E73]" aria-hidden="true" />
                          {presentation.original_filename}
                        </span>
                        <span className="font-mono-code text-[12px]">
                          {presentation.detected_format} ·{' '}
                          {formatBytes(presentation.file_size_bytes)}
                        </span>
                        <span>{formatIstDisplay(presentation.activated_at_ist)}</span>
                      </div>
                    ) : (
                      <p className="mt-2 text-[14px] text-[#6E6E73]">
                        No presentation uploaded yet. Supported formats: PDF, PPT, PPTX.
                      </p>
                    )}
                  </div>

                  {subject.has_topic_allocation && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownloadTopics(subject.id)}
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                    >
                      Topic List
                    </Button>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-5 pt-4 border-t border-[#F5F5F7] flex flex-wrap items-center gap-2.5">
                  {presentation && (
                    <>
                      <Button
                        variant="primary"
                        size="md"
                        disabled={
                          Boolean(systemStatus?.system_reset_in_progress) ||
                          presentation.readiness === 'Problem'
                        }
                        onClick={() =>
                          navigate(`/present/${presentation.version_id}`)
                        }
                        leftIcon={<Play className="h-4 w-4 fill-current" />}
                      >
                        Present
                      </Button>

                      <Button
                        variant="outline"
                        size="md"
                        disabled={
                          Boolean(systemStatus?.system_reset_in_progress) ||
                          presentation.readiness === 'Problem'
                        }
                        onClick={() => handleDownload(presentation.version_id)}
                        leftIcon={<Download className="h-4 w-4" />}
                      >
                        Download
                      </Button>
                    </>
                  )}

                  <SubjectUploadControl
                    rollNumber={rollNumber}
                    subjectId={subject.id}
                    studentId={studentId}
                    expectedVersion={presentation?.version_id ?? null}
                    hasExisting={Boolean(presentation)}
                    disabled={uploadDisabled}
                    disabledReason={uploadDisabledReason}
                    onSuccess={() => loadDashboard()}
                    onUploadActiveChange={onUploadActiveChange}
                  />


                </div>
              </section>
            );
          })
        )}
      </div>


      </div>
    </main>
  );
}
