import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Edit3,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import { formatIstDisplay } from '@/lib/format';
import type { ManagementSubject } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SubjectFormModal } from '@/components/subjects/SubjectFormModal';

type UploadFilter = 'all' | 'open' | 'locked';

export function SubjectsPage() {
  const {
    subjects,
    hasLoadedSubjects,
    refreshingSubjects,
    subjectsError: error,
    ensureSubjects,
  } = useManagementData();

  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [uploadFilter, setUploadFilter] = useState<UploadFilter>('all');

  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    subject: ManagementSubject | null;
  }>({ open: false, mode: 'add', subject: null });

  const [lockTarget, setLockTarget] = useState<ManagementSubject | null>(null);
  const [togglingLock, setTogglingLock] = useState(false);


  useEffect(() => {
    ensureSubjects(false);
  }, [ensureSubjects]);

  const loading = !hasLoadedSubjects;

  const totalCount = subjects.length;
  const openCount = useMemo(
    () => subjects.filter((s) => s.student_uploads_enabled).length,
    [subjects]
  );
  const lockedCount = totalCount - openCount;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (uploadFilter === 'open' && !s.student_uploads_enabled) return false;
      if (uploadFilter === 'locked' && s.student_uploads_enabled) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjects, searchQuery, uploadFilter]);

  const handleConfirmLockToggle = async () => {
    if (!lockTarget) return;
    setTogglingLock(true);
    setFeedback(null);
    const nextEnabled = !lockTarget.student_uploads_enabled;
    try {
      await managementApi.updateSubject(lockTarget.id, {
        student_uploads_enabled: nextEnabled,
      });
      setFeedback({
        tone: 'success',
        message: `Student uploads for "${lockTarget.name}" are now ${
          nextEnabled ? 'open' : 'locked'
        }.`,
      });
      setLockTarget(null);
      await ensureSubjects(true);
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to update upload lock state.',
      });
      setLockTarget(null);
    } finally {
      setTogglingLock(false);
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
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Seminar Curriculum
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Subject Management
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Manage subjects and control student presentation submissions.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            onClick={() =>
              setFormModal({ open: true, mode: 'add', subject: null })
            }
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Subject
          </Button>
        </section>

        {feedback && (
          <NoticeBanner tone={feedback.tone}>{feedback.message}</NoticeBanner>
        )}

        {error && (
          <NoticeBanner
            tone="danger"
            title="Unable to load subjects"
            action={
              <Button variant="outline" size="sm" onClick={() => ensureSubjects(true)}>
                Retry
              </Button>
            }
          >
            {error}
          </NoticeBanner>
        )}

        {/* B. Summary Cards */}
        <section aria-label="Subject summary">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Subjects</span>
                <BookOpen className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : totalCount}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Open Uploads</span>
                <LockOpen className="h-4 w-4 text-[#1D7A3C]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : openCount}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Locked Uploads</span>
                <Lock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : lockedCount}
              </p>
            </div>
          </div>
        </section>

        {/* C. Subject Directory */}
        <section
          aria-label="Subject directory"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Subject Directory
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
                  placeholder="Search subject name…"
                  aria-label="Search by subject name"
                  className="w-full sm:w-56 min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[13.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
                />
              </div>

              <select
                aria-label="Filter by upload lock status"
                value={uploadFilter}
                onChange={(e) => setUploadFilter(e.target.value as UploadFilter)}
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Subjects</option>
                <option value="open">Uploads Open</option>
                <option value="locked">Uploads Locked</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => ensureSubjects(true)}
                disabled={refreshingSubjects}
                leftIcon={
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshingSubjects ? 'animate-spin' : ''}`}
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
                icon={<BookOpen className="h-5 w-5" />}
                title={
                  searchQuery || uploadFilter !== 'all'
                    ? 'No matching subjects'
                    : 'No subjects created yet'
                }
                description={
                  searchQuery || uploadFilter !== 'all'
                    ? 'Try clearing your search or changing the upload status filter.'
                    : 'Add your first seminar subject to start collecting student presentations.'
                }
              />
            ) : (
              filtered.map((subject) => {
                const isOpen = subject.student_uploads_enabled;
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
                        <StatusBadge tone={isOpen ? 'success' : 'warning'}>
                          {isOpen ? (
                            <>
                              <LockOpen className="h-3 w-3" aria-hidden="true" />
                              Uploads Open
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Uploads Locked
                            </>
                          )}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-[13px] text-[#636773]">
                        Submitted:{' '}
                        <span className="font-mono-code font-medium text-[#1D1D1F]">
                          {subject.progress.submitted_count}/
                          {subject.progress.total_active_students}
                        </span>{' '}
                        · Updated {formatIstDisplay(subject.updated_at_ist)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setFormModal({ open: true, mode: 'edit', subject })
                        }
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>

                      <Button
                        variant={isOpen ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => setLockTarget(subject)}
                        leftIcon={
                          isOpen ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <LockOpen className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {isOpen ? 'Lock Uploads' : 'Unlock Uploads'}
                      </Button>


                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Add / Edit Subject Modal */}
      <SubjectFormModal
        open={formModal.open}
        mode={formModal.mode}
        subject={formModal.subject}
        onClose={() => setFormModal((m) => ({ ...m, open: false }))}
        onSaved={(msg) => {
          setFeedback({ tone: 'success', message: msg });
          ensureSubjects(true);
        }}
      />

      {/* Lock / Unlock Confirmation */}
      <ConfirmDialog
        open={Boolean(lockTarget)}
        title={
          lockTarget?.student_uploads_enabled
            ? `Lock uploads for "${lockTarget.name}"?`
            : `Unlock uploads for "${lockTarget?.name}"?`
        }
        description={
          lockTarget?.student_uploads_enabled
            ? 'Students will no longer be able to upload new presentations or replace existing ones for this subject. Viewing and downloading remain available. CRs can still upload on behalf of students.'
            : 'Students will be able to upload and replace presentations for this subject again (unless global upload pause is enabled).'
        }
        confirmLabel={
          lockTarget?.student_uploads_enabled
            ? 'Lock Uploads'
            : 'Unlock Uploads'
        }
        loading={togglingLock}
        onConfirm={handleConfirmLockToggle}
        onCancel={() => setLockTarget(null)}
      />


    </main>
  );
}
