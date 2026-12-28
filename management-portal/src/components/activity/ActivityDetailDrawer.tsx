import { useEffect } from 'react';
import { ArrowRight, Clock, Shield, X } from 'lucide-react';
import type { AdminActivityLogItem } from '@/types/api';
import { formatIstDisplay } from '@/lib/format';
import {
  extractSafeMetadata,
  extractValueTransitions,
  formatActionTitle,
  formatEventSummary,
  getActorRoleLabel,
  getAuditCategory,
  getCategoryTone,
  getModuleLabel,
  getRoleTone,
} from '@/lib/activityFormat';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';

export type EventDetailState = 'closed' | 'loading' | 'ready' | 'unavailable';

interface ActivityDetailDrawerProps {
  state: EventDetailState;
  event: AdminActivityLogItem | null;
  onClose: () => void;
}

export function ActivityDetailDrawer({
  state,
  event,
  onClose,
}: ActivityDetailDrawerProps) {
  const isOpen = state !== 'closed';

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const category = event ? getAuditCategory(event) : null;
  const summary = event ? formatEventSummary(event) : '';
  const transitions = event ? extractValueTransitions(event.event_data) : [];
  const metadata = event ? extractSafeMetadata(event.event_data) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1D1D1F]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-detail-title"
      onClick={onClose}
    >
      <div
        className="relative w-full lg:max-w-[520px] h-full bg-white border-l border-[#D6DBE5] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E5EAF2] bg-[#FAFBFD]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Audit Event Details
            </p>
            <h2
              id="activity-detail-title"
              className="mt-0.5 text-[17px] font-semibold text-[#1D1D1F] leading-snug break-words"
            >
              {state === 'loading'
                ? 'Loading event details…'
                : state === 'unavailable' || !event
                  ? 'Event details unavailable'
                  : formatActionTitle(event)}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close event details"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {state === 'loading' && (
            <div className="space-y-3" aria-busy="true">
              <div className="h-14 rounded-[12px] bg-[#F2F4F8] animate-pulse" />
              <div className="h-28 rounded-[12px] bg-[#F2F4F8] animate-pulse" />
              <div className="h-24 rounded-[12px] bg-[#F2F4F8] animate-pulse" />
            </div>
          )}

          {state === 'unavailable' && (
            <NoticeBanner tone="warning" title="Event details unavailable">
              The selected audit record could not be loaded or is missing required
              event information.
            </NoticeBanner>
          )}

          {state === 'ready' && event && (
            <>
              {/* Badges row */}
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone={event.outcome === 'SUCCESS' ? 'success' : 'danger'}
                >
                  {event.outcome}
                </StatusBadge>
                {category && (
                  <StatusBadge tone={getCategoryTone(category)}>
                    {category}
                  </StatusBadge>
                )}
                <StatusBadge tone={getRoleTone(event)}>
                  {getActorRoleLabel(event)}
                </StatusBadge>
                <span className="ml-auto text-[12px] font-mono text-[#6E6E73]">
                  #{event.sequence_number}
                </span>
              </div>

              {/* Description / Snapshot summary */}
              <div className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-4 space-y-1.5">
                <p className="text-[12px] font-medium text-[#6E6E73]">
                  Action & Description
                </p>
                <p className="text-[14px] font-medium text-[#1D1D1F]">
                  {formatActionTitle(event)}
                </p>
                <p className="text-[12px] font-mono text-[#4B5563] break-all">
                  {event.action}
                </p>
                {summary && (
                  <p className="pt-1 text-[13px] text-[#374151] break-words">
                    {summary}
                  </p>
                )}
              </div>

              {/* Core metadata grid */}
              <div className="rounded-[12px] border border-[#E5EAF2] bg-white divide-y divide-[#E5EAF2]">
                <DetailRow
                  label="Event ID"
                  value={event.id || `seq-${event.sequence_number}`}
                  mono
                />
                <DetailRow
                  label="Performed by"
                  value={event.actor_display_snapshot || '—'}
                />
                <DetailRow
                  label="Actor role"
                  value={getActorRoleLabel(event)}
                />
                <DetailRow
                  label="Module"
                  value={getModuleLabel(event)}
                />
                <DetailRow
                  label="Category"
                  value={category || '—'}
                />
                <DetailRow
                  label="Timestamp"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                      <span>{formatIstDisplay(event.occurred_at_ist)}</span>
                    </span>
                  }
                />
                {event.entity_id && (
                  <DetailRow label="Target Entity ID" value={event.entity_id} mono />
                )}
                {event.roll_number_snapshot && (
                  <DetailRow
                    label="Student Roll Number"
                    value={event.roll_number_snapshot}
                    mono
                  />
                )}
                {event.subject_name_snapshot && (
                  <DetailRow
                    label="Subject"
                    value={event.subject_name_snapshot}
                  />
                )}
                {event.filename_snapshot && (
                  <DetailRow
                    label="Filename"
                    value={event.filename_snapshot}
                  />
                )}
                {event.failure_code && (
                  <DetailRow
                    label="Failure Code"
                    value={event.failure_code}
                    mono
                  />
                )}
              </div>

              {/* Genuine before/after transitions */}
              {transitions.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Recorded State Changes
                  </h3>
                  <div className="space-y-2">
                    {transitions.map((t) => (
                      <div
                        key={t.field}
                        className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-3.5 space-y-2"
                      >
                        <p className="text-[12px] font-medium capitalize text-[#4B5563]">
                          {t.field}
                        </p>
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[13px]">
                          <div className="rounded-[8px] border border-[#E5EAF2] bg-white px-2.5 py-1.5 min-w-0">
                            <span className="block text-[10px] font-semibold uppercase text-[#6E6E73]">
                              Previous
                            </span>
                            <span className="font-mono text-[#1D1D1F] break-all">
                              {t.previousValue}
                            </span>
                          </div>
                          <ArrowRight className="h-4 w-4 text-[#6E6E73] shrink-0" />
                          <div className="rounded-[8px] border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1.5 min-w-0">
                            <span className="block text-[10px] font-semibold uppercase text-[#5B21B6]">
                              New
                            </span>
                            <span className="font-mono text-[#1D1D1F] break-all">
                              {t.newValue}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Additional safe metadata */}
              {metadata.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Additional Recorded Metadata
                  </h3>
                  <div className="rounded-[12px] border border-[#E5EAF2] bg-white divide-y divide-[#E5EAF2]">
                    {metadata.map((entry) => (
                      <DetailRow
                        key={entry.key}
                        label={entry.key}
                        value={entry.value}
                        mono
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-[10px] border border-[#E5EAF2] bg-[#FAFBFD] px-3 py-2 text-[12px] text-[#6E6E73]">
                <Shield className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                <span>
                  Audit records are append-only and cannot be edited or deleted.
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E5EAF2] bg-[#FAFBFD] flex justify-end pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-4">
      <span className="text-[12px] text-[#6E6E73] shrink-0">{label}</span>
      <span
        className={`text-[13px] text-[#1D1D1F] sm:text-right break-all ${
          mono ? 'font-mono text-[12px]' : 'font-medium'
        }`}
      >
        {value}
      </span>
    </div>
  );
}
