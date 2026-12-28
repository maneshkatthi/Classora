import { ClassGrid } from '@/components/ClassGrid';
import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { ApiRequestError, request } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import { formatIstDisplay } from '@/lib/format';
import type { SubjectReadinessRow } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

type CompletionFilter = 'all' | 'done' | 'not_done';
const PAGE_SIZE = 15;

interface ReadinessDirectoryItem {
  key: string;
  subjectId: string;
  subjectName: string;
  row: SubjectReadinessRow;
}

export function ReadinessPage() {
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
  const [searchQuery, setSearchQuery] = useState('');
  const [completionFilter, setCompletionFilter] =
    useState<CompletionFilter>('all');
  const [page, setPage] = useState(1);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger' | 'warning';
    message: string;
  } | null>(null);
  const [undoTarget, setUndoTarget] = useState<ReadinessDirectoryItem | null>(
    null
  );

  useEffect(() => {
    ensureDashboard(false);
  }, [ensureDashboard]);

  useEffect(() => {
    setPage(1);
  }, [selectedSubjectId, searchQuery, completionFilter]);

  const loadingSummary = !hasLoadedStudents || !hasLoadedSubjects || !hasLoadedReadiness;
  const loadingDirectory = !hasLoadedReadiness;

  // Summary metrics scoped to selectedSubjectId (or all subjects)
  const { totalActiveStudents, completedCount, pendingCount, completionPct } =
    useMemo(() => {
      const assigned=subjects.filter(s=>selectedSubjectId==='all'||s.id===selectedSubjectId)
        .flatMap(s=>readinessBySubject[s.id]?.rows??[]).filter(r=>r.student_is_active && r.topic)
      const completed=assigned.filter(r=>r.is_done).length
      return {
        totalActiveStudents:students.filter(s=>s.is_active).length,
        completedCount:completed,pendingCount:assigned.length-completed,
        completionPct:assigned.length?Math.round(completed*100/assigned.length):0
      }
    }, [students, subjects, selectedSubjectId, readinessBySubject]);

  // Flatten readiness rows for active students
  const allItems = useMemo<ReadinessDirectoryItem[]>(() => {
    const list: ReadinessDirectoryItem[] = [];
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

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return allItems.filter((item) => {
      if (completionFilter === 'done' && !item.row.is_done) return false;
      if (completionFilter === 'not_done' && item.row.is_done) return false;
      if (q && !item.row.roll_number.includes(q)) return false;
      return true;
    });
  }, [allItems, searchQuery, completionFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  async function update(item:ReadinessDirectoryItem, state:'pending'|'completed'|'postponed'|'undo') {
    setBusyKey(item.key)
    setFeedback(null)
    try {
      const undo=state==='undo'
      await request(undo?'/management/seminar-changes/'+item.row.change_id+'/undo':
        '/management/subjects/'+item.subjectId+'/students/'+item.row.student_id+'/seminar',
        {method:undo?'POST':'PATCH',body:JSON.stringify({state,revision:item.row.revision})})
      setFeedback({tone:'success',message:item.subjectName+' • '+item.row.roll_number+' updated.'})
      await ensureDashboard(true)
    } catch(error){
      const conflict=error instanceof ApiRequestError && error.status===409
      setFeedback({tone:'danger',message:conflict?'Another change was saved. Review the refreshed status before trying again.':(error as Error).message})
      if(conflict) await ensureDashboard(true)
    } finally {setBusyKey(null);setUndoTarget(null)}
  }
  function actions(item:ReadinessDirectoryItem,isBusy:boolean) {
    return <div className="flex gap-2 flex-wrap">
      <select disabled={busyKey!==null} className="rounded-xl px-3 py-2 border border-[#D6DBE5] bg-white text-sm"
        aria-label={'Seminar for '+item.row.roll_number+' in '+item.subjectName} value={item.row.seminar}
        onChange={e=>update(item,e.target.value as SubjectReadinessRow['seminar'])}>
        <option value="pending">Pending</option>
        <option value="postponed">Postponed</option>
        <option value="completed">Completed</option>
      </select>
      {item.row.change_id && <Button variant="outline" size="sm" loading={isBusy} disabled={busyKey!==null}
        onClick={()=>setUndoTarget(item)} leftIcon={<RotateCcw className="h-3.5 w-3.5"/>}>Undo</Button>}
    </div>
  }

  const renderSubmissionBadges = (row: SubjectReadinessRow) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {row.submission_state === 'Submitted' ? (
        <StatusBadge tone="accent">Submitted</StatusBadge>
      ) : row.submission_state === 'Problem' ? (
        <StatusBadge tone="danger">Needs Re-upload</StatusBadge>
      ) : (
        <StatusBadge tone="neutral">Not Submitted</StatusBadge>
      )}
      <span className="text-xs text-[#636773]">Preview {row.version_id ? (row.detected_format==="PDF"?"native PDF":"online only"):"unavailable"} · Local copy unverified</span>
      {row.uploaded_by_cr && (
        <StatusBadge tone="neutral">Uploaded by CR</StatusBadge>
      )}
    </div>
  );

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
              Seminar Progress
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Completion &amp; Readiness
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Track seminar completion across your class. Presentation completion is independent of file upload status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="min-h-[40px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13.5px] font-medium text-[#1D1D1F]"
            >
              <option value="all">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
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
        </section>

        {feedback && (
          <NoticeBanner tone={feedback.tone}>{feedback.message}</NoticeBanner>
        )}

        {dashboardError && (
          <NoticeBanner
            tone="danger"
            title="Unable to load readiness data"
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
        <section aria-label="Completion summary" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Students</span>
                <Users className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : totalActiveStudents}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Active students in roster
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Completed</span>
                <CheckCircle2
                  className="h-4 w-4 text-[#1D7A3C]"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                  {loadingSummary ? '—' : completedCount}
                </p>
                {!loadingSummary && (
                  <span className="text-[13px] font-medium text-[#1D7A3C]">
                    {completionPct}%
                  </span>
                )}
              </div>
              <p className="mt-2 text-[12px] text-[#636773]">
                Marked Done {selectedSubjectId === 'all' ? 'across subjects' : 'in subject'}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Pending</span>
                <Clock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loadingSummary ? '—' : pendingCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Not Done yet
              </p>
            </div>
          </div>

          <div className="rounded-[16px] bg-white border border-[#D6DBE5] px-5 py-4">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#1D1D1F]">
              <span>Completion for assigned topics</span>
              <span className="font-mono-code">
                {loadingSummary ? '—' : `${completionPct}%`}
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-[#E5E9F2] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1D7A3C] transition-all duration-300"
                style={{ width: `${loadingSummary ? 0 : completionPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* C. Readiness by Subject */}
        <section
          aria-label="Readiness by subject"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div>
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Readiness by Subject
              </h2>
              <p className="text-[13px] text-[#636773]">
                Select a subject to filter the student readiness directory below
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {loadingSummary ? (
              Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 rounded-[14px] bg-[#F4F6FA] animate-pulse"
                />
              ))
            ) : subjects.length === 0 ? (
              <div className="md:col-span-2">
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="No subjects found"
                  description="Create subjects in Subject Management to track seminar completion."
                />
              </div>
            ) : (
              subjects.map((sub) => {
                const assigned = (readinessBySubject[sub.id]?.rows??[]).filter(r=>r.topic && r.student_is_active);
                const total = assigned.length;
                const done = assigned.filter(r=>r.is_done).length;
                const pending = Math.max(total - done, 0);
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                const isSelected = selectedSubjectId === sub.id;

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      setSelectedSubjectId(isSelected ? 'all' : sub.id)
                    }
                    className={`text-left rounded-[16px] border p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#F3EEFF]/50'
                        : 'border-[#EEF1F6] bg-[#FAFBFD] hover:border-[#D6DBE5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-[#1D1D1F] truncate">
                        {sub.name}
                      </span>
                      <span className="font-mono-code text-[13px] font-medium text-[#1D7A3C] shrink-0">
                        {pct}%
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#636773]">
                      Done: <strong className="text-[#1D1D1F]">{done}</strong> /{' '}
                      {total} · Pending:{' '}
                      <strong className="text-[#1D1D1F]">{pending}</strong>
                    </p>
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#E5E9F2] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6D28D9] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <ClassGrid/>
        {/* D. Student Readiness Directory */}
        <section
          aria-label="Student readiness directory"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Student Readiness Directory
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
                  className="w-full sm:w-52 min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[13.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
                />
              </div>

              <select
                aria-label="Filter by completion status"
                value={completionFilter}
                onChange={(e) =>
                  setCompletionFilter(e.target.value as CompletionFilter)
                }
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Completion</option>
                <option value="done">Done</option>
                <option value="not_done">Not Done</option>
              </select>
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
                icon={<Users className="h-5 w-5" />}
                title="No matching student records"
                description="Try adjusting your subject, completion filter, or roll number search."
              />
            </div>
          ) : (
            <>
              {/* Mobile (< 768px): Dedicated Readiness Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {pageRows.map((item) => {
                  const isBusy = busyKey === item.key;
                  return (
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
                          tone={item.row.is_done ? 'success' : 'warning'}
                        >
                          {item.row.is_done ? 'Completed' : item.row.seminar==='postponed'?'Postponed':'Pending'}
                        </StatusBadge>
                      </div>

                      {renderSubmissionBadges(item.row)}

                      {item.row.is_done && item.row.done_at_ist && (
                        <p className="text-[11.5px] text-[#636773]">
                          Completed {formatIstDisplay(item.row.done_at_ist)}
                        </p>
                      )}

                      {actions(item,isBusy)}
                    </div>
                  );
                })}
              </div>

              {/* Tablet & Desktop (>= 768px): Readiness Table */}
              <div className="hidden md:block mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EEF1F6] text-[12px] font-semibold uppercase tracking-[0.06em] text-[#636773]">
                      <th className="py-2.5 pr-4">Roll Number</th>
                      <th className="py-2.5 pr-4">Subject</th>
                      <th className="py-2.5 pr-4">Submission Indicators</th>
                      <th className="py-2.5 pr-4">Completion</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F6] text-[13.5px]">
                    {pageRows.map((item) => {
                      const isBusy = busyKey === item.key;
                      return (
                        <tr key={item.key} className="hover:bg-[#FAFBFD]">
                          <td className="py-3 pr-4 font-mono-code font-medium text-[#1D1D1F] whitespace-nowrap">
                            {item.row.roll_number}
                          </td>
                          <td className="py-3 pr-4 text-[#1D1D1F] whitespace-nowrap">
                            {item.subjectName}
                          </td>
                          <td className="py-3 pr-4">
                            {renderSubmissionBadges(item.row)}
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                tone={item.row.is_done ? 'success' : 'warning'}
                              >
                                {item.row.is_done ? 'Completed' : item.row.seminar==='postponed'?'Postponed':'Pending'}
                              </StatusBadge>
                              {item.row.is_done && item.row.done_at_ist && (
                                <span className="text-[11.5px] text-[#636773]">
                                  {formatIstDisplay(item.row.done_at_ist)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            {actions(item,isBusy)}
                          </td>
                        </tr>
                      );
                    })}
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

      {/* Undo change Confirmation */}
      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Undo latest seminar change?"
        description={
          undoTarget
            ? `Restore the previous seminar status for ${undoTarget.row.roll_number} in ${undoTarget.subjectName}?`
            : ''
        }
        confirmLabel="Undo change"
        destructive
        loading={Boolean(undoTarget && busyKey === undoTarget.key)}
        onConfirm={()=>undoTarget && update(undoTarget,'undo')}
        onCancel={() => setUndoTarget(null)}
      />
    </main>
  );
}
