import { Assignments } from '@/components/Assignments';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  NotebookTabs,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { ApiRequestError, managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import { formatIstDisplay } from '@/lib/format';
import type { ManagementSubject, TopicAllocationPublicInfo } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { TopicUploadModal } from '@/components/topics/TopicUploadModal';
import { TopicVersionsModal } from '@/components/topics/TopicVersionsModal';
import { TopicPreviewModal } from '@/components/topics/TopicPreviewModal';

type AllocationFilter = 'all' | 'published' | 'not_uploaded';

export function TopicsPage() {
  const {
    subjects,
    hasLoadedSubjects,
    refreshingSubjects,
    subjectsError,
    ensureSubjects,
  } = useManagementData();

  const [publishedBySubject, setPublishedBySubject] = useState<
    Record<string, TopicAllocationPublicInfo | null>
  >({});
  const [loadingAllocations, setLoadingAllocations] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AllocationFilter>('all');

  const [uploadModal, setUploadModal] = useState<{
    open: boolean;
    subjectId: string | null;
  }>({ open: false, subjectId: null });
  const [versionsSubject, setVersionsSubject] = useState<ManagementSubject | null>(
    null
  );
  const [previewInfo, setPreviewInfo] = useState<{
    title: string;
    filename: string;
    format: string;
    url: string;
    downloadUrl?: string;
  } | null>(null);

  const loadPublishedAllocations = useCallback(
    async (subjectList: ManagementSubject[], signal?: AbortSignal) => {
      if (subjectList.length === 0) {
        setPublishedBySubject({});
        return;
      }
      setLoadingAllocations(true);
      try {
        const entries = await Promise.all(
          subjectList.filter(sub=>sub.has_topic_allocation!==false).map(async (sub) => {
            try {
              const info = await managementApi.getPublishedTopicAllocation(
                sub.id,
                signal
              );
              return [sub.id, info] as const;
            } catch (err) {
              if (err instanceof ApiRequestError && err.status === 404) {
                return [sub.id, null] as const;
              }
              return [sub.id, null] as const;
            }
          })
        );
        setPublishedBySubject(Object.fromEntries(entries));
      } finally {
        setLoadingAllocations(false);
      }
    },
    []
  );

  useEffect(() => {
    ensureSubjects(false);
  }, [ensureSubjects]);

  useEffect(() => {
    if (!hasLoadedSubjects) return;
    const controller = new AbortController();
    loadPublishedAllocations(subjects, controller.signal);
    return () => controller.abort();
  }, [hasLoadedSubjects, subjects, loadPublishedAllocations]);

  const handleRefresh = async () => {
    await ensureSubjects(true);

  };

  const publishedCount = useMemo(
    () =>
      subjects.filter((s) => Boolean(publishedBySubject[s.id])).length,
    [subjects, publishedBySubject]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      const isPublished = Boolean(publishedBySubject[s.id]);
      if (statusFilter === 'published' && !isPublished) return false;
      if (statusFilter === 'not_uploaded' && isPublished) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjects, publishedBySubject, searchQuery, statusFilter]);

  const loading = !hasLoadedSubjects;

  return (
    <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-2 sm:pt-3 pb-24 lg:pb-16">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8 space-y-7">
        <BorderBeam
          colorFrom="#6D28D9"
          colorTo="#EC4899"
          duration={14}
          borderWidth={1.5}
        />

        {/* A. Page Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Faculty Topic Lists
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Topic Allocation Management
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Upload, publish and manage faculty-provided topic allocation files. Only published allocations are visible to students.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={subjects.length === 0}
            onClick={() => setUploadModal({ open: true, subjectId: null })}
            leftIcon={<Upload className="h-4 w-4" />}
          >
            Upload Topic Allocation
          </Button>
        </section>

        {feedback && (
          <NoticeBanner tone={feedback.tone}>{feedback.message}</NoticeBanner>
        )}

        {subjectsError && (
          <NoticeBanner
            tone="danger"
            title="Unable to load subjects"
            action={
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                Retry
              </Button>
            }
          >
            {subjectsError}
          </NoticeBanner>
        )}

        {/* B. Summary Cards */}
        <section aria-label="Topic allocation summary">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Subjects</span>
                <BookOpen className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : subjects.length}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Published</span>
                <CheckCircle2 className="h-4 w-4 text-[#1D7A3C]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading || loadingAllocations ? '—' : publishedCount}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Drafts</span>
                <NotebookTabs className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                —
              </p>
              <p className="mt-1.5 text-[11.5px] text-[#636773]">
                Requires management topic listing endpoint
              </p>
            </div>
          </div>
        </section>

        {/* C. Subject Allocations */}
        <section
          aria-label="Subject allocations"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Subject Allocations
              </h2>
              <StatusBadge tone="neutral">{filtered.length}</StatusBadge>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#868A96]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subject…"
                  aria-label="Search subject"
                  className="w-full sm:w-56 min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[13.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
                />
              </div>

              <select
                aria-label="Filter by allocation status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as AllocationFilter)}
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Subjects</option>
                <option value="published">Published</option>
                <option value="not_uploaded">Not Published</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={refreshingSubjects || loadingAllocations}
                leftIcon={
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      refreshingSubjects || loadingAllocations ? 'animate-spin' : ''
                    }`}
                  />
                }
              >
                Refresh
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 rounded-[14px] bg-[#F4F6FA] animate-pulse"
                />
              ))
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={<FileSpreadsheet className="h-5 w-5" />}
                title="No matching subjects"
                description="Create subjects in Subject Management or adjust your search filter."
              />
            ) : (
              filtered.map((subject) => {
                const published = publishedBySubject[subject.id] || null;

                return (
                  <div
                    key={subject.id}
                    className="rounded-[16px] border border-[#EEF1F6] bg-[#FAFBFD] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-semibold text-[#1D1D1F] truncate">
                          {subject.name}
                        </h3>
                        {published ? (
                          <>
                            <StatusBadge tone="success">Published</StatusBadge>
                            <StatusBadge tone="accent">
                              {published.detected_format}
                            </StatusBadge>
                          </>
                        ) : (
                          <StatusBadge tone="neutral">Not Published</StatusBadge>
                        )}
                      </div>

                      {published ? (
                        <p className="mt-1 text-[13px] text-[#636773] truncate">
                          {published.original_filename}
                          {published.published_at_ist
                            ? ` · Published ${formatIstDisplay(published.published_at_ist)}`
                            : ''}
                        </p>
                      ) : (
                        <p className="mt-1 text-[13px] text-[#636773]">
                          No published topic allocation visible to students.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setUploadModal({ open: true, subjectId: subject.id })
                        }
                        leftIcon={<Upload className="h-3.5 w-3.5" />}
                      >
                        Upload Draft
                      </Button>

                      {published && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPreviewInfo({
                                title: subject.name,
                                filename: published.original_filename,
                                format: published.detected_format,
                                url: published.preview_url || published.download_url,
                                downloadUrl: published.download_url,
                              })
                            }
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                          >
                            Preview
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const a = document.createElement('a');
                              a.href = published.download_url;
                              a.download = published.original_filename;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                            }}
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                          >
                            Download
                          </Button>
                        </>
                      )}

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setVersionsSubject(subject)}
                        leftIcon={<History className="h-3.5 w-3.5" />}
                      >
                        Versions
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <Assignments/>
      {/* Upload Draft Modal */}
      <TopicUploadModal
        open={uploadModal.open}
        subjects={subjects}
        initialSubjectId={uploadModal.subjectId}
        onClose={() => setUploadModal({ open: false, subjectId: null })}
        onUploaded={(name) => {
          setFeedback({
            tone: 'success',
            message: `Uploaded draft topic allocation for "${name}". Publish it when ready for students.`,
          });

        }}
      />

      {/* Version History & Draft Management Modal */}
      <TopicVersionsModal
        subject={versionsSubject}
        onClose={() => setVersionsSubject(null)}
        onChanged={() => ensureSubjects(true)}
        onPreview={(info) => setPreviewInfo(info)}
      />

      {/* File Preview Modal */}
      <TopicPreviewModal
        info={previewInfo}
        onClose={() => setPreviewInfo(null)}
      />
    </main>
  );
}
