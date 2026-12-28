import { StorageSummary } from '@/components/StorageSummary';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Info,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import type { SubjectReadinessRow } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { SubmissionDetailsModal } from '@/components/submissions/SubmissionDetailsModal';
import { CrUploadModal } from '@/components/submissions/CrUploadModal';
import { ZipExportModal } from '@/components/submissions/ZipExportModal';
import { TopicPreviewModal } from '@/components/topics/TopicPreviewModal';

type StatusFilter = 'all' | 'Submitted' | 'Pending' | 'Problem';
const PAGE_SIZE = 15;

interface SubmissionDirectoryItem {
  key: string;
  subjectId: string;
  subjectName: string;
  row: SubjectReadinessRow;
}

export function SubmissionsPage() {
  const {
    students,
    subjects,
    readinessBySubject,
    hasLoadedStudents,
    hasLoadedSubjects,
    hasLoadedReadiness,
    refreshingDashboard,
    dashboardError,
    ensureDashboard,
  } = useManagementData();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [detailItem, setDetailItem] = useState<SubmissionDirectoryItem | null>(
    null
  );
  const [crUploadOpen, setCrUploadOpen] = useState(false);
  const [zipOpen, setZipOpen] = useState(false);
  const [previewInfo, setPreviewInfo] = useState<{
    title: string;
    filename: string;
    format: string;
    url: string;
    downloadUrl?: string;
    canEmbed?: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger' | 'warning';
    message: string;
  } | null>(null);

  useEffect(() => {
    ensureDashboard(false);
  }, [ensureDashboard]);

  useEffect(() => {
    setPage(1);
  }, [selectedSubjectId, statusFilter, searchQuery]);

  const loadingSummary = !hasLoadedStudents || !hasLoadedSubjects;
  const loadingDirectory = !hasLoadedReadiness;

  // Flatten active student submissions from readiness records
  const allItems = useMemo<SubmissionDirectoryItem[]>(() => {
    const list: SubmissionDirectoryItem[] = [];
    for (const sub of subjects) {
      if (selectedSubjectId !== 'all' && sub.id !== selectedSubjectId) continue;
      const payload = readinessBySubject[sub.id];
      if (!payload) continue;
      for (const row of payload.rows) {
        if (!row.student_is_active) continue;
        list.push({
          key: `${sub.id}:${row.student_id}`,
          subjectId: sub.id,
          subjectName: sub.name,
          row,
        });
      }
    }
    return list;
  }, [subjects, readinessBySubject, selectedSubjectId]);

  const { submittedCount, pendingCount, problemCount } = useMemo(() => {
    const scoped =
      selectedSubjectId === 'all'
        ? subjects
        : subjects.filter((s) => s.id === selectedSubjectId);

    return {
      submittedCount: scoped.reduce(
        (acc, s) => acc + s.progress.submitted_count,
        0
      ),
      pendingCount: scoped.reduce((acc, s) => acc + s.progress.pending_count, 0),
      problemCount: scoped.reduce((acc, s) => acc + s.progress.problem_count, 0),
    };
  }, [subjects, selectedSubjectId]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return allItems.filter((item) => {
      if (statusFilter !== 'all' && item.row.submission_state !== statusFilter) {
        return false;
      }
      if (q && !item.row.roll_number.includes(q)) return false;
      return true;
    });
  }, [allItems, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleDownload = async (versionId: string) => {
    setFeedback(null);
    try {
      const { download_url, filename } =
        await managementApi.getPresentationDownload(versionId);
      const a = document.createElement('a');
      a.href = download_url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to download presentation.',
      });
    }
  };

  const handlePreview = async (versionId: string) => {
    setFeedback(null);
    try {
      const view = await managementApi.getPresentationView(versionId);
      if (
        (view.viewer_mode === 'NATIVE_PDF' ||
          view.viewer_mode === 'PDF_PREVIEW' ||
          view.viewer_mode === 'OFFICE_VIEWER') &&
        view.view_url
      ) {
        setPreviewInfo({
          title: `${view.roll_number} · ${view.subject_name}`,
          filename: view.download_filename,
          format: view.detected_format,
          url: view.view_url,
          downloadUrl: view.download_url,
          canEmbed: true,
        });
      } else {
        setPreviewInfo({
          title: `${view.roll_number} · ${view.subject_name}`,
          filename: view.download_filename,
          format: view.detected_format,
          url: view.download_url,
          downloadUrl: view.download_url,
          canEmbed: false,
        });
      }
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to open presentation preview.',
      });
    }
  };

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
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Presentation Repository
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Submissions
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              View, manage and download student seminar presentations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="md"
              disabled={subjects.length === 0}
              onClick={() => setZipOpen(true)}
              leftIcon={<Archive className="h-4 w-4" />}
            >
              Export ZIP
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={subjects.length === 0 || students.length === 0}
              onClick={() => setCrUploadOpen(true)}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              CR Upload
            </Button>
          </div>
        </section>

        {feedback && (
          <NoticeBanner tone={feedback.tone}>{feedback.message}</NoticeBanner>
        )}

        {dashboardError && (
          <NoticeBanner
            tone="danger"
            title="Unable to load submissions"
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => ensureDashboard(true)}
              >
                Retry
              </Button>
            }
          >
            {dashboardError}
          </NoticeBanner>
        )}

        {/* B. Summary Cards */}
        <section aria-label="Submission summary">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Submissions</span>
                <FileText className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : submittedCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Valid active presentations
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Submitted</span>
                <CheckCircle2
                  className="h-4 w-4 text-[#1D7A3C]"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : submittedCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Verified in storage
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Awaiting Submission</span>
                <Clock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : pendingCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Not submitted yet
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Needs Re-upload</span>
                <AlertTriangle
                  className="h-4 w-4 text-[#C92A2A]"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : problemCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Missing or mismatched object
              </p>
            </div>
          </div>
        </section>

        {/* C. Submission Directory */}
        <section
          aria-label="Submission directory"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Submission Directory
              </h2>
              <StatusBadge tone="neutral">{filtered.length}</StatusBadge>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#868A96]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search roll number…"
                  aria-label="Search by roll number"
                  className="w-full sm:w-48 min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[13.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
                />
              </div>

              <select
                aria-label="Filter by subject"
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Subjects</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by submission status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Pending">Not Submitted</option>
                <option value="Problem">Needs Re-upload</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => ensureDashboard(true)}
                disabled={refreshingDashboard}
                leftIcon={
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      refreshingDashboard ? 'animate-spin' : ''
                    }`}
                  />
                }
              >
                Refresh
              </Button>
            </div>
          </div>

          {loadingDirectory ? (
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 rounded-[12px] bg-[#F4F6FA] animate-pulse"
                />
              ))}
            </div>
          ) : pageRows.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No matching submissions"
                description="Adjust your subject, status filter, or roll number search."
              />
            </div>
          ) : (
            <>
              {/* Mobile (< 768px): Submission Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {pageRows.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-[16px] border border-[#EEF1F6] bg-[#FAFBFD] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-code text-[15px] font-semibold text-[#1D1D1F]">
                          {item.row.roll_number}
                        </p>
                        <p className="text-[12.5px] text-[#636773]">
                          {item.subjectName}
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          item.row.submission_state === 'Submitted'
                            ? 'success'
                            : item.row.submission_state === 'Problem'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {item.row.submission_state === 'Submitted'
                          ? 'Submitted'
                          : item.row.submission_state === 'Problem'
                            ? 'Needs Re-upload'
                            : 'Not Submitted'}
                      </StatusBadge>
                    </div>

                    <p className="text-[13px] text-[#636773] truncate">
                      {item.row.original_filename || 'No file uploaded'}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setDetailItem(item)}
                        leftIcon={<Info className="h-3.5 w-3.5" />}
                      >
                        Details
                      </Button>
                      {item.row.version_id && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handlePreview(item.row.version_id!)}
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                          >
                            Preview
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownload(item.row.version_id!)}
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                          >
                            Download
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop (>= 768px): Submissions Table */}
              <div className="hidden md:block mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EEF1F6] text-[12px] font-semibold uppercase tracking-[0.06em] text-[#636773]">
                      <th className="py-2.5 pr-4">Student</th>
                      <th className="py-2.5 pr-4">Subject</th>
                      <th className="py-2.5 pr-4">File</th>
                      <th className="py-2.5 pr-4">Version</th>
                      <th className="py-2.5 pr-4">Submitted</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F6] text-[13.5px]">
                    {pageRows.map((item) => (
                      <tr key={item.key} className="hover:bg-[#FAFBFD]">
                        <td className="py-3 pr-4 font-mono-code font-medium text-[#1D1D1F] whitespace-nowrap">
                          {item.row.roll_number}
                        </td>
                        <td className="py-3 pr-4 text-[#1D1D1F] whitespace-nowrap">
                          {item.subjectName}
                        </td>
                        <td className="py-3 pr-4 text-[#636773] max-w-[200px] truncate">
                          {item.row.original_filename || '—'}
                        </td>
                        <td className="py-3 pr-4 text-[#636773] whitespace-nowrap">
                          —
                        </td>
                        <td className="py-3 pr-4 text-[#636773] whitespace-nowrap">
                          —
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge
                              tone={
                                item.row.submission_state === 'Submitted'
                                  ? 'success'
                                  : item.row.submission_state === 'Problem'
                                    ? 'danger'
                                    : 'neutral'
                              }
                            >
                              {item.row.submission_state === 'Submitted'
                                ? 'Submitted'
                                : item.row.submission_state === 'Problem'
                                  ? 'Needs Re-upload'
                                  : 'Not Submitted'}
                            </StatusBadge>
                            {item.row.uploaded_by_cr && (
                              <StatusBadge tone="accent">CR</StatusBadge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {item.row.version_id && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handlePreview(item.row.version_id!)
                                  }
                                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                                >
                                  Preview
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handleDownload(item.row.version_id!)
                                  }
                                  leftIcon={<Download className="h-3.5 w-3.5" />}
                                >
                                  Download
                                </Button>
                              </>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setDetailItem(item)}
                            >
                              More
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="mt-4 pt-4 border-t border-[#EEF1F6] flex items-center justify-between gap-3 text-[13px] text-[#636773]">
                  <span>
                    Page {safePage} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      leftIcon={<ChevronLeft className="h-4 w-4" />}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      leftIcon={<ChevronRight className="h-4 w-4" />}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Submission Details Modal */}
      <SubmissionDetailsModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
        onPreview={handlePreview}
        onDownload={handleDownload}
        onRestored={() => {
          setFeedback({
            tone: 'success',
            message: 'Restored previous presentation version.',
          });
          ensureDashboard(true);
        }}
      />

      {/* CR Upload on Behalf Modal */}
      <CrUploadModal
        open={crUploadOpen}
        students={students}
        subjects={subjects}
        onClose={() => setCrUploadOpen(false)}
        onUploaded={(roll, subName) => {
          setFeedback({
            tone: 'success',
            message: `Uploaded presentation for ${roll} (${subName}).`,
          });
          ensureDashboard(true);
        }}
      />

      {/* Bulk ZIP Export Modal */}
      <ZipExportModal
        open={zipOpen}
        subjects={subjects}
        initialSubjectId={selectedSubjectId}
        onClose={() => setZipOpen(false)}
      />

      {/* Presentation Preview Modal */}
      <TopicPreviewModal
        info={previewInfo}
        onClose={() => setPreviewInfo(null)}
      />
      <StorageSummary/>
    </main>
  );
}
