import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import type { AdminUser, ManagementUser } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminUserFormModal } from '@/components/users/AdminUserFormModal';

interface AdminUsersPageProps {
  currentUser: ManagementUser;
}

type RoleFilter = 'all' | 'ADMIN' | 'CR';
type StatusFilter = 'all' | 'active' | 'inactive';
const PAGE_SIZE = 12;

export function AdminUsersPage({ currentUser }: AdminUsersPageProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    account: AdminUser | null;
  }>({ open: false, mode: 'create', account: null });

  const [toggleTarget, setToggleTarget] = useState<AdminUser | null>(null);
  const [toggling, setToggling] = useState(false);

  const fetchUsers = useCallback(async (isRefresh = false, signal?: AbortSignal) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const res = await managementApi.getAdminUsers(signal);
      if (!signal?.aborted) {
        setUsers(res.users);
      }
    } catch (err) {
      if (signal?.aborted || (err as Error).name === 'AbortError') return;
      setLoadError((err as Error).message || 'Unable to load management accounts.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchUsers(false, controller.signal);
    return () => controller.abort();
  }, [fetchUsers]);

  const totalCount = users.length;
  const activeCount = useMemo(() => users.filter((u) => u.is_active).length, [users]);
  const crCount = useMemo(() => users.filter((u) => u.role === 'CR').length, [users]);
  const adminCount = useMemo(() => users.filter((u) => u.role === 'ADMIN').length, [users]);
  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === 'ADMIN' && u.is_active).length,
    [users]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'inactive' && u.is_active) return false;
      if (
        q &&
        !u.display_name.toLowerCase().includes(q) &&
        !u.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const isToggleBlocked = useCallback(
    (account: AdminUser) => {
      if (account.id === currentUser.id && account.is_active) {
        return 'You cannot deactivate your own active account.';
      }
      if (account.role === 'ADMIN' && account.is_active && activeAdminCount <= 1) {
        return 'At least one active Administrator account must remain.';
      }
      return null;
    },
    [currentUser.id, activeAdminCount]
  );

  const handleConfirmToggle = async () => {
    if (!toggleTarget || toggling) return;
    const blockedReason = isToggleBlocked(toggleTarget);
    if (blockedReason) {
      setFeedback({ tone: 'danger', message: blockedReason });
      setToggleTarget(null);
      return;
    }

    setToggling(true);
    setFeedback(null);
    const nextActive = !toggleTarget.is_active;
    try {
      await managementApi.updateAdminUser(toggleTarget.id, {
        is_active: nextActive,
      });
      setFeedback({
        tone: 'success',
        message: `Account "${toggleTarget.display_name}" has been ${
          nextActive ? 'activated' : 'deactivated'
        }.`,
      });
      setToggleTarget(null);
      await fetchUsers(true);
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to update account status.',
      });
      setToggleTarget(null);
    } finally {
      setToggling(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-6 pb-24 lg:pb-12 space-y-6">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
            Administration
          </p>
          <h1 className="mt-0.5 font-editorial text-[32px] sm:text-[36px] font-medium leading-tight text-[#1D1D1F]">
            User Management
          </h1>
          <p className="mt-1 text-[14px] text-[#636773]">
            Manage Classora administrators and class representatives.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            loading={refreshing}
            onClick={() => fetchUsers(true)}
            leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() =>
              setFormModal({ open: true, mode: 'create', account: null })
            }
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Create Account
          </Button>
        </div>
      </header>

      {feedback ? (
        <NoticeBanner
          tone={feedback.tone}
          action={
            <Button size="sm" variant="ghost" onClick={() => setFeedback(null)}>
              Dismiss
            </Button>
          }
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {loadError ? (
        <NoticeBanner
          tone="danger"
          action={
            <Button size="sm" variant="secondary" onClick={() => fetchUsers(true)}>
              Retry
            </Button>
          }
        >
          {loadError}
        </NoticeBanner>
      ) : null}

      {/* Summary Cards */}
      <section aria-label="Account summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[#636773]">
            <span className="text-[13px] font-medium">Total Accounts</span>
            <span className="h-8 w-8 rounded-[10px] bg-[#EEF1F6] text-[#1D1D1F] inline-flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-editorial text-[34px] font-medium leading-none text-[#1D1D1F]">
            {loading ? '—' : totalCount}
          </p>
          <p className="mt-2 text-[12px] text-[#636773]">Total CR and Admin accounts</p>
        </div>

        <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[#636773]">
            <span className="text-[13px] font-medium">Active Accounts</span>
            <span className="h-8 w-8 rounded-[10px] bg-[#E8F6EE] text-[#1D7A3C] inline-flex items-center justify-center shrink-0">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-editorial text-[34px] font-medium leading-none text-[#1D1D1F]">
            {loading ? '—' : activeCount}
          </p>
          <p className="mt-2 text-[12px] text-[#636773]">Accounts currently active</p>
        </div>

        <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[#636773]">
            <span className="text-[13px] font-medium">CR Accounts</span>
            <span className="h-8 w-8 rounded-[10px] bg-[#F3EFFE] text-[#6D28D9] inline-flex items-center justify-center shrink-0">
              <UserCog className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-editorial text-[34px] font-medium leading-none text-[#1D1D1F]">
            {loading ? '—' : crCount}
          </p>
          <p className="mt-2 text-[12px] text-[#636773]">Class Representative accounts</p>
        </div>

        <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[#636773]">
            <span className="text-[13px] font-medium">Admin Accounts</span>
            <span className="h-8 w-8 rounded-[10px] bg-[#FFF4E5] text-[#9A5B00] inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 font-editorial text-[34px] font-medium leading-none text-[#1D1D1F]">
            {loading ? '—' : adminCount}
          </p>
          <p className="mt-2 text-[12px] text-[#636773]">Administrator accounts</p>
        </div>
      </section>

      {/* Account Directory */}
      <section className="relative overflow-hidden rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
        <BorderBeam size={260} duration={14} borderWidth={1.5} colorFrom="#6D28D9" colorTo="#8B5CF6" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
              Account Directory
            </h2>
            <p className="text-[13px] text-[#636773]">
              Showing {filtered.length} of {totalCount} accounts
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_auto] gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#868A96]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by display name or account ID..."
              aria-label="Search accounts"
              className="w-full h-10 rounded-[12px] border border-[#D6DBE5] bg-[#F7F8FC] pl-10 pr-3.5 text-[13px] text-[#1D1D1F] placeholder:text-[#868A96] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#6D28D9]/20 focus:border-[#6D28D9]"
            />
          </div>

          <div className="inline-flex rounded-[12px] border border-[#D6DBE5] bg-[#F7F8FC] p-1">
            {(['all', 'ADMIN', 'CR'] as RoleFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-[9px] text-[12px] font-medium transition-colors cursor-pointer ${
                  roleFilter === r
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#636773] hover:text-[#1D1D1F]'
                }`}
              >
                {r === 'all' ? 'All Roles' : r === 'ADMIN' ? 'Admin' : 'CR'}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-[12px] border border-[#D6DBE5] bg-[#F7F8FC] p-1">
            {(['all', 'active', 'inactive'] as StatusFilter[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-[9px] text-[12px] font-medium transition-colors cursor-pointer ${
                  statusFilter === s
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#636773] hover:text-[#1D1D1F]'
                }`}
              >
                {s === 'all' ? 'All Status' : s === 'active' ? 'Active' : 'Inactive'}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="mt-5">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <div className="h-7 w-7 rounded-full border-2 border-[#D6DBE5] border-t-[#6D28D9] animate-spin" />
            </div>
          ) : pageRows.length === 0 ? (
            <EmptyState
              icon={<UserCog className="h-6 w-6" aria-hidden="true" />}
              title="No matching accounts"
              description={
                users.length === 0
                  ? 'No management accounts found.'
                  : 'Try adjusting your search or filter criteria.'
              }
            />
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden md:block overflow-x-auto rounded-[14px] border border-[#E5E8F0]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F7F8FC] border-b border-[#E5E8F0] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#636773]">
                      <th className="py-3 px-4">Account</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F6] text-[13px]">
                    {pageRows.map((account) => {
                      const blockedReason = isToggleBlocked(account);
                      const isSelf = account.id === currentUser.id;
                      return (
                        <tr
                          key={account.id}
                          className="hover:bg-[#FAFBFD] transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#1D1D1F]">
                                {account.display_name}
                              </span>
                              {isSelf ? (
                                <StatusBadge tone="accent">You</StatusBadge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-[#636773]">
                              {account.id.slice(0, 8)}…
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge
                              tone={account.role === 'ADMIN' ? 'warning' : 'accent'}
                            >
                              {account.role === 'ADMIN'
                                ? 'Administrator'
                                : 'Class Representative'}
                            </StatusBadge>
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge
                              tone={account.is_active ? 'success' : 'neutral'}
                            >
                              {account.is_active ? 'Active' : 'Inactive'}
                            </StatusBadge>
                          </td>
                          <td className="py-3.5 px-4 text-[#636773] whitespace-nowrap">
                            {formatIstDisplay(account.created_at_ist)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setFormModal({
                                    open: true,
                                    mode: 'edit',
                                    account,
                                  })
                                }
                                leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant={account.is_active ? 'destructive' : 'secondary'}
                                disabled={Boolean(blockedReason)}
                                title={blockedReason || undefined}
                                onClick={() => setToggleTarget(account)}
                                leftIcon={
                                  account.is_active ? (
                                    <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  )
                                }
                              >
                                {account.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {pageRows.map((account) => {
                  const blockedReason = isToggleBlocked(account);
                  const isSelf = account.id === currentUser.id;
                  return (
                    <div
                      key={account.id}
                      className="rounded-[16px] border border-[#E5E8F0] bg-[#FAFBFD] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-[15px] text-[#1D1D1F] truncate">
                              {account.display_name}
                            </p>
                            {isSelf ? (
                              <StatusBadge tone="accent">You</StatusBadge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-[#636773]">
                            ID: {account.id.slice(0, 8)}…
                          </p>
                        </div>
                        <StatusBadge
                          tone={account.is_active ? 'success' : 'neutral'}
                        >
                          {account.is_active ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#636773]">
                        <StatusBadge
                          tone={account.role === 'ADMIN' ? 'warning' : 'accent'}
                        >
                          <Shield className="h-3 w-3 mr-1" aria-hidden="true" />
                          {account.role === 'ADMIN'
                            ? 'Administrator'
                            : 'Class Representative'}
                        </StatusBadge>
                        <span>Created {formatIstDisplay(account.created_at_ist)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="flex-1"
                          onClick={() =>
                            setFormModal({
                              open: true,
                              mode: 'edit',
                              account,
                            })
                          }
                          leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant={account.is_active ? 'destructive' : 'secondary'}
                          className="flex-1"
                          disabled={Boolean(blockedReason)}
                          title={blockedReason || undefined}
                          onClick={() => setToggleTarget(account)}
                          leftIcon={
                            account.is_active ? (
                              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                        >
                          {account.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                      {blockedReason ? (
                        <p className="text-[11px] text-[#636773]">{blockedReason}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between gap-3 pt-2 border-t border-[#EEF1F6]">
                  <p className="text-[12px] text-[#636773]">
                    Page {safePage} of {totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </section>

      <AdminUserFormModal
        open={formModal.open}
        mode={formModal.mode}
        account={formModal.account}
        currentUserId={currentUser.id}
        activeAdminCount={activeAdminCount}
        onClose={() =>
          setFormModal({ open: false, mode: 'create', account: null })
        }
        onSaved={(message) => {
          setFeedback({ tone: 'success', message });
          fetchUsers(true);
        }}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.is_active ? 'Deactivate Account' : 'Activate Account'
        }
        description={
          toggleTarget?.is_active
            ? `Deactivate "${toggleTarget.display_name}" (${toggleTarget.role})?`
            : `Reactivate "${toggleTarget?.display_name}" (${toggleTarget?.role})?`
        }
        warningText={
          toggleTarget?.is_active
            ? 'Deactivating revokes active management sessions and blocks login immediately. Audit history is preserved; the account is not deleted.'
            : 'This account will be able to sign in to the Management Portal again.'
        }
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
        destructive={Boolean(toggleTarget?.is_active)}
        loading={toggling}
        onConfirm={handleConfirmToggle}
        onCancel={() => {
          if (!toggling) setToggleTarget(null);
        }}
      />
    </main>
  );
}
