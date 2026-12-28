import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Filter,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { ApiRequestError, managementApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import {
  formatActionTitle,
  formatEventSummary,
  getActorRoleLabel,
  getAuditCategory,
  getCategoryTone,
  getModuleLabel,
  getRoleTone,
} from '@/lib/activityFormat';
import type {
  ActivityActorType,
  AdminActivityLogItem,
  AdminActivityLogsQuery,
  AdminActivityLogsSummary,
} from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { EmptyState } from '@/components/ui/EmptyState';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  ActivityDetailDrawer,
  type EventDetailState,
} from '@/components/activity/ActivityDetailDrawer';

type LoadStatus = 'loading' | 'ready' | 'unavailable' | 'error';
type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

interface BackendFilters {
  search: string;
  category: string;
  actorType: '' | ActivityActorType;
  outcome: '' | 'SUCCESS' | 'FAILURE';
  action: string;
  rollNumber: string;
  subjectName: string;
  datePreset: DatePreset;
  startDate: string;
  endDate: string;
  limit: number;
}

const INITIAL_FILTERS: BackendFilters = {
  search: '',
  category: '',
  actorType: '',
  outcome: '',
  action: '',
  rollNumber: '',
  subjectName: '',
  datePreset: 'all',
  startDate: '',
  endDate: '',
  limit: 25,
};

function getIstDateString(daysOffset = 0): string {
  const target = new Date(Date.now() + daysOffset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function resolveDateBounds(filters: BackendFilters): {
  startDate?: string;
  endDate?: string;
} {
  if (filters.datePreset === 'today') {
    const today = getIstDateString(0);
    return { startDate: today, endDate: today };
  }
  if (filters.datePreset === '7d') {
    return { startDate: getIstDateString(-6), endDate: getIstDateString(0) };
  }
  if (filters.datePreset === '30d') {
    return { startDate: getIstDateString(-29), endDate: getIstDateString(0) };
  }
  if (filters.datePreset === 'custom') {
    return {
      startDate: filters.startDate || undefined,
      endDate: filters.endDate || undefined,
    };
  }
  return {};
}

function buildQueryFromFilters(
  filters: BackendFilters,
  cursorSeq?: number | null
): AdminActivityLogsQuery {
  const query: AdminActivityLogsQuery = {
    limit: filters.limit,
  };
  if (cursorSeq !== null && cursorSeq !== undefined) {
    query.cursor_seq = cursorSeq;
  }
  if (filters.search.trim()) query.search = filters.search.trim();
  if (filters.category) query.category = filters.category;
  if (filters.actorType) query.actor_type = filters.actorType;
  if (filters.outcome) query.outcome = filters.outcome;
  if (filters.action.trim()) query.action = filters.action.trim();
  if (filters.rollNumber.trim()) {
    query.roll_number = filters.rollNumber.trim().toUpperCase();
  }
  if (filters.subjectName.trim()) {
    query.subject_name = filters.subjectName.trim();
  }
  const { startDate, endDate } = resolveDateBounds(filters);
  if (startDate) query.startDate = startDate;
  if (endDate) query.endDate = endDate;
  return query;
}

export function AdminActivityLogsPage() {
  const [items, setItems] = useState<AdminActivityLogItem[]>([]);
  const [summary, setSummary] = useState<AdminActivityLogsSummary | null>(null);
  const [nextCursorSeq, setNextCursorSeq] = useState<number | null>(null);
  const [cursorStack, setCursorStack] = useState<Array<number | null>>([null]);
  const [pageIndex, setPageIndex] = useState(0);

  const [status, setStatus] = useState<LoadStatus>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [draftFilters, setDraftFilters] =
    useState<BackendFilters>(INITIAL_FILTERS);
  const [activeFilters, setActiveFilters] =
    useState<BackendFilters>(INITIAL_FILTERS);

  // Event detail drawer state
  const [detailState, setDetailState] = useState<EventDetailState>('closed');
  const [selectedEvent, setSelectedEvent] =
    useState<AdminActivityLogItem | null>(null);

  const currentCursor = cursorStack[pageIndex] ?? null;

  const anyFilterActive = useMemo(
    () =>
      Boolean(
        activeFilters.search.trim() ||
          activeFilters.category ||
          activeFilters.actorType ||
          activeFilters.outcome ||
          activeFilters.action.trim() ||
          activeFilters.rollNumber.trim() ||
          activeFilters.subjectName.trim() ||
          activeFilters.datePreset !== 'all'
      ),
    [activeFilters]
  );

  // Debounce free-text search into activeFilters
  useEffect(() => {
    const trimmedDraft = draftFilters.search.trim();
    const trimmedActive = activeFilters.search.trim();
    if (trimmedDraft === trimmedActive) return;

    const timer = window.setTimeout(() => {
      setCursorStack([null]);
      setPageIndex(0);
      setActiveFilters((prev) => ({ ...prev, search: draftFilters.search }));
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draftFilters.search, activeFilters.search]);

  const fetchLogs = useCallback(
    async (
      cursorSeq: number | null,
      filters: BackendFilters,
      isRefresh = false,
      signal?: AbortSignal
    ) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setStatus('loading');
      }
      setErrorMessage(null);

      const query = buildQueryFromFilters(filters, cursorSeq);

      try {
        const res = await managementApi.getAdminActivityLogs(query, signal);
        if (signal?.aborted) return;
        setItems(res.items || []);
        setNextCursorSeq(res.next_cursor_seq ?? null);
        setSummary(res.summary ?? null);
        setStatus('ready');
      } catch (err) {
        if (signal?.aborted || (err as Error).name === 'AbortError') return;
        setItems([]);
        setNextCursorSeq(null);
        setSummary(null);

        if (
          err instanceof ApiRequestError &&
          (err.status === 404 || err.status === 502 || err.status === 503)
        ) {
          setStatus('unavailable');
          setErrorMessage(
            err.message ||
              'The admin activity logs endpoint is currently unavailable.'
          );
        } else {
          setStatus('error');
          setErrorMessage(
            (err as Error).message || 'Unable to load activity and audit logs.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchLogs(currentCursor, activeFilters, false, controller.signal);
    return () => controller.abort();
  }, [currentCursor, activeFilters, fetchLogs]);

  const handleRefresh = () => {
    fetchLogs(currentCursor, activeFilters, true);
  };

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setCursorStack([null]);
    setPageIndex(0);
    setActiveFilters({ ...draftFilters });
  };

  const handleResetFilters = () => {
    setDraftFilters(INITIAL_FILTERS);
    setActiveFilters(INITIAL_FILTERS);
    setCursorStack([null]);
    setPageIndex(0);
    setExportError(null);
  };

  const handleExportCsv = async () => {
    if (exporting || status === 'unavailable') return;
    setExporting(true);
    setExportError(null);
    try {
      const { limit: _ignored, cursor_seq: _ignoredCursor, ...exportQuery } =
        buildQueryFromFilters(activeFilters, null);
      const { blob, filename } =
        await managementApi.exportAdminActivityLogsCsv(exportQuery);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        (err as Error).message || 'Unable to export activity logs CSV.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleNextPage = () => {
    if (nextCursorSeq === null || status === 'loading' || refreshing) return;
    const nextIndex = pageIndex + 1;
    const updatedStack = cursorStack.slice(0, nextIndex);
    updatedStack.push(nextCursorSeq);
    setCursorStack(updatedStack);
    setPageIndex(nextIndex);
  };

  const handlePreviousPage = () => {
    if (pageIndex === 0 || status === 'loading' || refreshing) return;
    setPageIndex((prev) => Math.max(0, prev - 1));
  };

  const handleOpenDetail = (item: AdminActivityLogItem) => {
    setDetailState('loading');
    if (!item || !item.action) {
      setSelectedEvent(null);
      setDetailState('unavailable');
      return;
    }
    setSelectedEvent(item);
    setDetailState('ready');
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-28 pb-16 space-y-6 overflow-x-hidden">
      {/* Page Header */}
      <section className="relative overflow-hidden rounded-[20px] border border-[#D6DBE5] bg-white/95 p-5 sm:p-6 shadow-sm">
        <BorderBeam size={180} duration={14} borderWidth={1.5} />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#6D28D9]">
              <ScrollText className="h-3.5 w-3.5" />
              <span>Admin Audit Console</span>
            </div>
            <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#1D1D1F]">
              Activity & Audit Logs
            </h1>
            <p className="text-[14px] text-[#6E6E73]">
              Monitor administrative actions and important system events across
              Classora.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              loading={refreshing}
              disabled={status === 'loading'}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              loading={exporting}
              disabled={status === 'loading' || status === 'unavailable'}
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? 'Exporting…' : 'Export CSV'}</span>
            </Button>
          </div>
        </div>
      </section>

      {exportError && (
        <NoticeBanner
          tone="danger"
          title="CSV export failed"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExportError(null)}
            >
              Dismiss
            </Button>
          }
        >
          {exportError}
        </NoticeBanner>
      )}

      {/* Summary Cards */}
      <section
        aria-label="Audit summary"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <SummaryCard
          title="Total Events"
          icon={<Activity className="h-4 w-4 text-[#6D28D9]" />}
          status={status}
          value={summary ? summary.total_events : null}
          helper={
            anyFilterActive
              ? 'Matching active filters'
              : 'All recorded audit events'
          }
        />
        <SummaryCard
          title="Admin Actions"
          icon={<ShieldCheck className="h-4 w-4 text-[#059669]" />}
          status={status}
          value={summary ? summary.admin_actions : null}
          helper={
            anyFilterActive
              ? 'Admin actions matching filters'
              : 'Recorded actions by Admins'
          }
        />
        <SummaryCard
          title="System Events"
          icon={<Server className="h-4 w-4 text-[#D97706]" />}
          status={status}
          value={summary ? summary.system_events : null}
          helper={
            anyFilterActive
              ? 'System events matching filters'
              : 'System actor & configuration events'
          }
        />
      </section>

      {/* Search & Filters */}
      <section className="rounded-[18px] border border-[#D6DBE5] bg-white/95 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#1D1D1F]">
            <Filter className="h-4 w-4 text-[#6D28D9]" />
            <span>Search & Filters</span>
          </div>
          {anyFilterActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset filters</span>
            </Button>
          )}
        </div>

        <form onSubmit={handleApplyFilters} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-4">
              <label
                htmlFor="filter-search"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E6E73]" />
                <input
                  id="filter-search"
                  type="text"
                  placeholder="Actor, action, roll, subject, file..."
                  value={draftFilters.search}
                  onChange={(e) =>
                    setDraftFilters((f) => ({ ...f, search: e.target.value }))
                  }
                  className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white pl-9 pr-3 text-[13px] text-[#1D1D1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="filter-category"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Category
              </label>
              <select
                id="filter-category"
                value={draftFilters.category}
                onChange={(e) =>
                  setDraftFilters((f) => ({ ...f, category: e.target.value }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              >
                <option value="">All Categories</option>
                <option value="User Management">User Management</option>
                <option value="System Management">System Management</option>
                <option value="Subjects">Subjects</option>
                <option value="Topic Allocations">Topic Allocations</option>
                <option value="Submissions">Submissions</option>
                <option value="Authentication">Authentication</option>
                <option value="System Reset">System Reset</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="filter-actor-type"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Actor Role
              </label>
              <select
                id="filter-actor-type"
                value={draftFilters.actorType}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    actorType: e.target.value as BackendFilters['actorType'],
                  }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              >
                <option value="">All Actors</option>
                <option value="ADMIN">Admin</option>
                <option value="CR">CR</option>
                <option value="PUBLIC_PORTAL">Student Portal</option>
                <option value="SYSTEM">System</option>
              </select>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="filter-date-preset"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Date Range (IST)
              </label>
              <select
                id="filter-date-preset"
                value={draftFilters.datePreset}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    datePreset: e.target.value as DatePreset,
                  }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="custom">Custom range</option>
              </select>
            </div>
          </div>

          {draftFilters.datePreset === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="filter-start-date"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
                >
                  Start Date (IST)
                </label>
                <input
                  id="filter-start-date"
                  type="date"
                  value={draftFilters.startDate}
                  onChange={(e) =>
                    setDraftFilters((f) => ({ ...f, startDate: e.target.value }))
                  }
                  className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />
              </div>
              <div>
                <label
                  htmlFor="filter-end-date"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
                >
                  End Date (IST)
                </label>
                <input
                  id="filter-end-date"
                  type="date"
                  value={draftFilters.endDate}
                  onChange={(e) =>
                    setDraftFilters((f) => ({ ...f, endDate: e.target.value }))
                  }
                  className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-2">
              <label
                htmlFor="filter-outcome"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Outcome
              </label>
              <select
                id="filter-outcome"
                value={draftFilters.outcome}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    outcome: e.target.value as BackendFilters['outcome'],
                  }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              >
                <option value="">All Outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILURE">Failure</option>
              </select>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="filter-action"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Exact Action Code
              </label>
              <input
                id="filter-action"
                type="text"
                placeholder="e.g. GLOBAL_PAUSE_ENABLED"
                value={draftFilters.action}
                onChange={(e) =>
                  setDraftFilters((f) => ({ ...f, action: e.target.value }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="filter-roll"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Roll Number
              </label>
              <input
                id="filter-roll"
                type="text"
                placeholder="e.g. 23BCS001"
                value={draftFilters.rollNumber}
                onChange={(e) =>
                  setDraftFilters((f) => ({ ...f, rollNumber: e.target.value }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="filter-subject"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Subject Name
              </label>
              <input
                id="filter-subject"
                type="text"
                placeholder="Subject name..."
                value={draftFilters.subjectName}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    subjectName: e.target.value,
                  }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-3 text-[13px] text-[#1D1D1F] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              />
            </div>

            <div className="lg:col-span-1">
              <label
                htmlFor="filter-limit"
                className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73] mb-1"
              >
                Rows
              </label>
              <select
                id="filter-limit"
                value={draftFilters.limit}
                onChange={(e) =>
                  setDraftFilters((f) => ({
                    ...f,
                    limit: Number(e.target.value),
                  }))
                }
                className="w-full h-9 rounded-[10px] border border-[#D6DBE5] bg-white px-2 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div className="lg:col-span-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="w-full"
                loading={status === 'loading'}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </form>
      </section>

      {/* Main Content: States & Table/Cards */}
      <section className="rounded-[18px] border border-[#D6DBE5] bg-white/95 shadow-sm overflow-hidden">
        {status === 'loading' && (
          <div className="p-6 space-y-3" aria-busy="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-12 rounded-[12px] bg-[#F2F4F8] animate-pulse"
              />
            ))}
          </div>
        )}

        {status === 'unavailable' && (
          <div className="p-6">
            <NoticeBanner
              tone="warning"
              title="Audit history is currently unavailable"
              action={
                <Button variant="secondary" size="sm" onClick={handleRefresh}>
                  Retry
                </Button>
              }
            >
              {errorMessage ||
                'The backend audit log endpoint is unreachable or not mounted.'}
            </NoticeBanner>
          </div>
        )}

        {status === 'error' && (
          <div className="p-6">
            <NoticeBanner
              tone="danger"
              title="Unable to load audit logs"
              action={
                <Button variant="secondary" size="sm" onClick={handleRefresh}>
                  Retry
                </Button>
              }
            >
              {errorMessage ||
                'An unexpected error occurred while fetching audit logs.'}
            </NoticeBanner>
          </div>
        )}

        {status === 'ready' && items.length === 0 && (
          <div className="p-8">
            {anyFilterActive ? (
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No matching audit records"
                description="No events matched your active filter criteria."
                actionLabel="Clear filters"
                onAction={handleResetFilters}
              />
            ) : (
              <EmptyState
                icon={<ScrollText className="h-6 w-6" />}
                title="No audit history recorded yet"
                description="The backend returned zero audit events."
              />
            )}
          </div>
        )}

        {status === 'ready' && items.length > 0 && (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5EAF2] bg-[#FAFBFD] text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    <th className="py-3 pl-5 pr-3">Activity</th>
                    <th className="py-3 px-3">Actor</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3">Module</th>
                    <th className="py-3 px-3">Timestamp</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 pl-3 pr-5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF2] text-[13px]">
                  {items.map((item) => {
                    const category = getAuditCategory(item);
                    const summaryText = formatEventSummary(item);
                    return (
                      <tr
                        key={item.sequence_number}
                        onClick={() => handleOpenDetail(item)}
                        className="hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 pl-5 pr-3 align-top max-w-[300px]">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#1D1D1F]">
                              {formatActionTitle(item)}
                            </span>
                            {item.outcome === 'FAILURE' && (
                              <StatusBadge tone="danger">Failed</StatusBadge>
                            )}
                          </div>
                          {summaryText && (
                            <p className="mt-0.5 text-[12px] text-[#6E6E73] truncate">
                              {summaryText}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top text-[#1D1D1F] whitespace-nowrap">
                          {item.actor_display_snapshot || '—'}
                        </td>
                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          <StatusBadge tone={getRoleTone(item)}>
                            {getActorRoleLabel(item)}
                          </StatusBadge>
                        </td>
                        <td className="py-3.5 px-3 align-top text-[#4B5563] whitespace-nowrap">
                          {getModuleLabel(item)}
                        </td>
                        <td className="py-3.5 px-3 align-top text-[#4B5563] whitespace-nowrap font-mono text-[12px]">
                          {formatIstDisplay(item.occurred_at_ist)}
                        </td>
                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          <StatusBadge tone={getCategoryTone(category)}>
                            {category}
                          </StatusBadge>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDetail(item);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E5EAF2]">
              {items.map((item) => {
                const category = getAuditCategory(item);
                const summaryText = formatEventSummary(item);
                return (
                  <div
                    key={item.sequence_number}
                    className="p-4 space-y-2.5 bg-white"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[#1D1D1F] break-words">
                          {formatActionTitle(item)}
                        </p>
                        {summaryText && (
                          <p className="mt-0.5 text-[12px] text-[#6E6E73] break-words">
                            {summaryText}
                          </p>
                        )}
                      </div>
                      <StatusBadge
                        tone={item.outcome === 'SUCCESS' ? 'success' : 'danger'}
                      >
                        {item.outcome}
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={getRoleTone(item)}>
                        {getActorRoleLabel(item)}
                      </StatusBadge>
                      <StatusBadge tone={getCategoryTone(category)}>
                        {category}
                      </StatusBadge>
                      <span className="text-[12px] text-[#4B5563]">
                        {getModuleLabel(item)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-[#6E6E73]">
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-[#1D1D1F]">
                          {item.actor_display_snapshot || '—'}
                        </span>
                        <span className="mx-1.5">•</span>
                        <span>{formatIstDisplay(item.occurred_at_ist)}</span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDetail(item)}
                        className="shrink-0"
                      >
                        Details
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[#E5EAF2] bg-[#FAFBFD]">
              <p className="text-[12px] text-[#6E6E73]">
                Showing{' '}
                <span className="font-semibold text-[#1D1D1F]">
                  {items.length}
                </span>{' '}
                {items.length === 1 ? 'record' : 'records'} on page{' '}
                <span className="font-semibold text-[#1D1D1F]">
                  {pageIndex + 1}
                </span>
                {summary ? (
                  <>
                    {' '}
                    of{' '}
                    <span className="font-semibold text-[#1D1D1F]">
                      {summary.total_events}
                    </span>{' '}
                    total
                  </>
                ) : null}
              </p>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handlePreviousPage}
                  disabled={pageIndex === 0 || refreshing}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </Button>
                <span className="px-2 text-[12px] font-medium text-[#1D1D1F]">
                  Page {pageIndex + 1}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleNextPage}
                  disabled={nextCursorSeq === null || refreshing}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <ActivityDetailDrawer
        state={detailState}
        event={selectedEvent}
        onClose={() => setDetailState('closed')}
      />
    </main>
  );
}

function SummaryCard({
  title,
  icon,
  status,
  value,
  helper,
}: {
  title: string;
  icon: React.ReactNode;
  status: LoadStatus;
  value: number | null;
  helper: string;
}) {
  return (
    <div className="rounded-[16px] border border-[#D6DBE5] bg-white/95 p-4 shadow-sm space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-[#6E6E73]">
          {title}
        </span>
        {icon}
      </div>
      {status === 'loading' ? (
        <div className="h-7 w-20 rounded bg-[#F2F4F8] animate-pulse" />
      ) : value !== null ? (
        <p className="text-[24px] font-semibold tracking-tight text-[#1D1D1F]">
          {value}
        </p>
      ) : (
        <p className="text-[16px] font-semibold text-[#6E6E73]">Unavailable</p>
      )}
      <p className="text-[12px] text-[#6E6E73]">{helper}</p>
    </div>
  );
}
