import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import type { ManagementStudent } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StudentFormModal } from '@/components/students/StudentFormModal';
import { CsvImportModal } from '@/components/students/CsvImportModal';

type StatusFilter = 'all' | 'active' | 'inactive';
const PAGE_SIZE = 15;

export function StudentsPage() {
  const {
    students,
    hasLoadedStudents,
    refreshingStudents,
    studentsError: error,
    ensureStudents,
  } = useManagementData();

  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  // Modals
  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    student: ManagementStudent | null;
  }>({ open: false, mode: 'add', student: null });
  const [csvOpen, setCsvOpen] = useState(false);

  // Activate / Deactivate confirmation
  const [toggleTarget, setToggleTarget] = useState<ManagementStudent | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    ensureStudents(false);
  }, [ensureStudents]);

  const loading = !hasLoadedStudents;

  // Summary counts from actual backend data
  const totalCount = students.length;
  const activeCount = useMemo(
    () => students.filter((s) => s.is_active).length,
    [students]
  );
  const inactiveCount = totalCount - activeCount;

  // Filtered directory
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return students.filter((s) => {
      if (statusFilter === 'active' && !s.is_active) return false;
      if (statusFilter === 'inactive' && s.is_active) return false;
      if (q && !s.roll_number.includes(q)) return false;
      return true;
    });
  }, [students, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter]);

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    setFeedback(null);
    const nextActive = !toggleTarget.is_active;
    try {
      await managementApi.updateStudent(toggleTarget.id, {
        is_active: nextActive,
      });
      setFeedback({
        tone: 'success',
        message: `${toggleTarget.roll_number} has been ${
          nextActive ? 'reactivated' : 'deactivated'
        }.`,
      });
      setToggleTarget(null);
      await ensureStudents(true);
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to update student status.',
      });
      setToggleTarget(null);
    } finally {
      setToggling(false);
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
              Class Roster
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Student Management
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Manage your class roster and student accounts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="md"
              onClick={() => setCsvOpen(true)}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              Import CSV
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() =>
                setFormModal({ open: true, mode: 'add', student: null })
              }
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Student
            </Button>
          </div>
        </section>

        {feedback && (
          <NoticeBanner tone={feedback.tone}>{feedback.message}</NoticeBanner>
        )}

        {error && (
          <NoticeBanner
            tone="danger"
            title="Unable to load roster"
            action={
              <Button variant="outline" size="sm" onClick={() => ensureStudents(true)}>
                Retry
              </Button>
            }
          >
            {error}
          </NoticeBanner>
        )}

        {/* B. Summary Cards */}
        <section aria-label="Roster summary">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Students</span>
                <Users className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : totalCount}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Active Students</span>
                <UserCheck className="h-4 w-4 text-[#1D7A3C]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : activeCount}
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Inactive Students</span>
                <UserX className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : inactiveCount}
              </p>
            </div>
          </div>
        </section>

        {/* C. Student Directory */}
        <section
          aria-label="Student directory"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Student Directory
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
                  placeholder="Search roll number…"
                  aria-label="Search by roll number"
                  className="w-full sm:w-56 min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[13.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
                />
              </div>

              <select
                aria-label="Filter by account status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => ensureStudents(true)}
                disabled={refreshingStudents}
                leftIcon={
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshingStudents ? 'animate-spin' : ''}`}
                  />
                }
              >
                Refresh
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 rounded-[10px] bg-[#F4F6FA] animate-pulse"
                />
              ))}
            </div>
          ) : pageRows.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title={
                  searchQuery || statusFilter !== 'all'
                    ? 'No matching students'
                    : 'No students in roster'
                }
                description={
                  searchQuery || statusFilter !== 'all'
                    ? 'Try clearing your search or changing the status filter.'
                    : 'Add a student manually or import a CSV of roll numbers to get started.'
                }
              />
            </div>
          ) : (
            <>
              {/* Mobile (< 768px): Dedicated Student Card Layout */}
              <div className="mt-4 space-y-3 md:hidden">
                {pageRows.map((student) => (
                  <div
                    key={student.id}
                    className="rounded-[16px] border border-[#EEF1F6] bg-[#FAFBFD] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code text-[15px] font-semibold text-[#1D1D1F]">
                        {student.roll_number}
                      </span>
                      <StatusBadge
                        tone={student.is_active ? 'success' : 'neutral'}
                      >
                        {student.is_active ? 'Active' : 'Inactive'}
                      </StatusBadge>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                          setFormModal({
                            open: true,
                            mode: 'edit',
                            student,
                          })
                        }
                        leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        variant={
                          student.is_active ? 'destructive' : 'secondary'
                        }
                        size="sm"
                        className="w-full"
                        onClick={() => setToggleTarget(student)}
                      >
                        {student.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop (>= 768px): Full Table Layout */}
              <div className="hidden md:block mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EEF1F6] text-[12px] font-semibold uppercase tracking-[0.06em] text-[#636773]">
                      <th className="py-2.5 pr-4">Roll Number</th>
                      <th className="py-2.5 pr-4">Account Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F6] text-[14px]">
                    {pageRows.map((student) => (
                      <tr key={student.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-3 pr-4 font-mono-code font-medium text-[#1D1D1F] whitespace-nowrap">
                          {student.roll_number}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <StatusBadge
                            tone={student.is_active ? 'success' : 'neutral'}
                          >
                            {student.is_active ? 'Active' : 'Inactive'}
                          </StatusBadge>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setFormModal({
                                  open: true,
                                  mode: 'edit',
                                  student,
                                })
                              }
                              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                            >
                              Edit
                            </Button>
                            <Button
                              variant={
                                student.is_active ? 'destructive' : 'secondary'
                              }
                              size="sm"
                              onClick={() => setToggleTarget(student)}
                            >
                              {student.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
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
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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

      {/* Add / Edit Modal */}
      <StudentFormModal
        open={formModal.open}
        mode={formModal.mode}
        student={formModal.student}
        onClose={() => setFormModal((m) => ({ ...m, open: false }))}
        onSaved={(msg) => {
          setFeedback({ tone: 'success', message: msg });
          ensureStudents(true);
        }}
      />

      {/* Bulk CSV Import Modal */}
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={(count) => {
          setFeedback({
            tone: 'success',
            message: `Imported ${count} student roll number${
              count === 1 ? '' : 's'
            }.`,
          });
          ensureStudents(true);
        }}
      />

      {/* Activate / Deactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.is_active
            ? 'Deactivate student?'
            : 'Activate student?'
        }
        description={
          toggleTarget?.is_active
            ? `Deactivating ${toggleTarget.roll_number} will hide them from the public Student Portal roll list and exclude them from active progress totals and ZIP exports. Their existing presentation files and historical records remain preserved.`
            : `Reactivating ${toggleTarget?.roll_number} will restore them to the public Student Portal roll list along with their retained presentation files.`
        }
        confirmLabel={
          toggleTarget?.is_active ? 'Deactivate Student' : 'Activate Student'
        }
        destructive={Boolean(toggleTarget?.is_active)}
        loading={toggling}
        onConfirm={handleConfirmToggle}
        onCancel={() => setToggleTarget(null)}
      />
    </main>
  );
}
