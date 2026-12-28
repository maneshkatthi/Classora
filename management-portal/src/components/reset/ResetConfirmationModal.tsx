import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiRequestError, managementApi } from '@/lib/api';
import type {
  AdminResetExecuteResponse,
  AdminResetPreviewPayload,
  ResetOperationSlug,
} from '@/types/api';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface ResetOperationCardSpec {
  slug: ResetOperationSlug;
  title: string;
  purpose: string;
  confirmationPhrase: string;
  isEmergencyWipe?: boolean;
}

export type ResetExecutionState =
  | 'idle'
  | 'submitting'
  | 'completed'
  | 'interrupted'
  | 'failure'
  | 'unknown';

interface ResetConfirmationModalProps {
  open: boolean;
  operation: ResetOperationCardSpec | null;
  executionEnabled: boolean;
  secretConfigured: boolean;
  onCompletedOrChanged: () => void;
  onClose: () => void;
}

type Step = 1 | 2 | 3 | 4 | 5;

export function ResetConfirmationModal({
  open,
  operation,
  executionEnabled,
  secretConfigured,
  onCompletedOrChanged,
  onClose,
}: ResetConfirmationModalProps) {
  const [step, setStep] = useState<Step>(1);

  // Step 1: Backend preview state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<AdminResetPreviewPayload | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Step 2: Backup attestation + Admin password + Destructive secret (transient only)
  const [backupReference, setBackupReference] = useState('');
  const [backupAttested, setBackupAttested] = useState(false);
  const [password, setPassword] = useState('');
  const [destructiveSecret, setDestructiveSecret] = useState('');
  const [step2Error, setStep2Error] = useState<string | null>(null);

  // Step 3: Confirmation phrase
  const [phraseInput, setPhraseInput] = useState('');
  const [phraseError, setPhraseError] = useState<string | null>(null);

  // Step 4/5: Idempotency & Execution result
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [execState, setExecState] = useState<ResetExecutionState>('idle');
  const [execResponse, setExecResponse] =
    useState<AdminResetExecuteResponse | null>(null);
  const [execError, setExecError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [retryingStorage, setRetryingStorage] = useState(false);

  const loadPreview = useCallback(async (slug: ResetOperationSlug) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const data = await managementApi.previewAdminReset(slug);
      setPreview(data);
      setNowMs(Date.now());
    } catch (err) {
      setPreview(null);
      setPreviewError(
        (err as Error).message || 'Unable to generate reset preview.'
      );
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  // Reset all transient state whenever modal opens/closes or operation changes
  useEffect(() => {
    setStep(1);
    setPreview(null);
    setPreviewError(null);
    setBackupReference('');
    setBackupAttested(false);
    setPassword('');
    setDestructiveSecret('');
    setStep2Error(null);
    setPhraseInput('');
    setPhraseError(null);
    setIdempotencyKey('');
    setExecState('idle');
    setExecResponse(null);
    setExecError(null);
    setRetryingStorage(false);

    if (open && operation && executionEnabled) {
      loadPreview(operation.slug);
    }
  }, [open, operation, executionEnabled, loadPreview]);

  // Keep expiry clock updated while modal is open
  useEffect(() => {
    if (!open || !preview) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [open, preview]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && execState !== 'submitting' && !retryingStorage) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, execState, retryingStorage, onClose]);

  if (!open || !operation) return null;

  const previewExpired = preview
    ? new Date(preview.expires_at_ist).getTime() <= nowMs
    : false;
  const requiredPhrase =
    preview?.confirmation_phrase || operation.confirmationPhrase;
  const phraseMatches = phraseInput.trim() === requiredPhrase;

  const canAdvanceFromStep1 =
    executionEnabled &&
    secretConfigured &&
    Boolean(preview) &&
    Boolean(preview?.can_execute) &&
    !previewExpired &&
    !previewLoading;

  const handleStep2Next = () => {
    const trimmedRef = backupReference.trim();
    if (trimmedRef.length < 6 || trimmedRef.length > 120) {
      setStep2Error(
        'Provide a backup attestation reference between 6 and 120 characters.'
      );
      return;
    }
    if (!backupAttested) {
      setStep2Error(
        'Confirm your backup attestation before proceeding.'
      );
      return;
    }
    if (!password) {
      setStep2Error('Enter your current Admin password.');
      return;
    }
    if (!destructiveSecret) {
      setStep2Error('Enter the server destructive wipe secret.');
      return;
    }
    setStep2Error(null);
    setStep(3);
  };

  const handleStep3Next = () => {
    if (!phraseMatches) {
      setPhraseError(`Type "${requiredPhrase}" exactly to confirm.`);
      return;
    }
    setPhraseError(null);
    setIdempotencyKey(crypto.randomUUID());
    setStep(4);
  };

  const handleFinalSubmit = async () => {
    if (execState === 'submitting' || !preview || previewExpired) return;
    setExecState('submitting');
    setExecError(null);
    setExecResponse(null);
    setStep(5);

    const key = idempotencyKey || crypto.randomUUID();
    try {
      const res = await managementApi.executeAdminReset(
        operation.slug,
        {
          preview_id: preview.preview_id,
          password,
          destructive_secret: destructiveSecret,
          confirmation_phrase: phraseInput.trim(),
          backup_reference: backupReference.trim(),
        },
        key
      );
      setExecResponse(res);
      setExecState(res.status === 'interrupted' ? 'interrupted' : 'completed');
      onCompletedOrChanged();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setExecError({ code: err.code, message: err.message });
        setExecState('failure');
      } else {
        setExecError({
          message:
            (err as Error).message ||
            'Network interruption or timeout. Refresh system reset status before retrying.',
        });
        setExecState('unknown');
      }
      onCompletedOrChanged();
    } finally {
      // Never retain credentials in memory after submission
      setPassword('');
      setDestructiveSecret('');
    }
  };

  const handleRetryStorage = async () => {
    if (!execResponse?.operation_id || retryingStorage) return;
    setRetryingStorage(true);
    try {
      const res = await managementApi.retryAdminResetStorage(
        execResponse.operation_id
      );
      setExecResponse(res);
      setExecState(res.status === 'interrupted' ? 'interrupted' : 'completed');
      onCompletedOrChanged();
    } catch (err) {
      setExecError({
        code: err instanceof ApiRequestError ? err.code : undefined,
        message:
          (err as Error).message ||
          'Storage cleanup retry failed. Inspect operation status.',
      });
    } finally {
      setRetryingStorage(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1D1D1F]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
      onClick={() => {
        if (execState !== 'submitting' && !retryingStorage) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-[580px] max-h-[92dvh] bg-white rounded-t-[20px] sm:rounded-[20px] border border-[#D6DBE5] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E5EAF2] bg-[#FAFBFD]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="danger">Step {step} of 5</StatusBadge>
              {operation.isEmergencyWipe && (
                <StatusBadge tone="danger">Most Destructive</StatusBadge>
              )}
            </div>
            <h2
              id="reset-modal-title"
              className="mt-1.5 text-[18px] font-semibold text-[#1D1D1F] break-words"
            >
              {operation.title}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={execState === 'submitting' || retryingStorage}
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!executionEnabled && (
            <NoticeBanner tone="warning" title="Reset execution unavailable">
              The backend reports that destructive reset execution is disabled in
              this environment.
            </NoticeBanner>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[14px] text-[#374151]">{operation.purpose}</p>

              {previewLoading && (
                <div className="space-y-2.5" aria-busy="true">
                  <div className="h-20 rounded-[12px] bg-[#F2F4F8] animate-pulse" />
                  <div className="h-24 rounded-[12px] bg-[#F2F4F8] animate-pulse" />
                </div>
              )}

              {previewError && (
                <NoticeBanner
                  tone="danger"
                  title="Preview failed"
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => loadPreview(operation.slug)}
                    >
                      Retry Preview
                    </Button>
                  }
                >
                  {previewError}
                </NoticeBanner>
              )}

              {preview && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5EAF2] bg-[#FAFBFD] px-3 py-2 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
                      <Clock className="h-3.5 w-3.5 text-[#6D28D9]" />
                      <span>
                        Preview expires:{' '}
                        <strong className="text-[#1D1D1F]">
                          {preview.expires_at_ist}
                        </strong>
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => loadPreview(operation.slug)}
                      disabled={previewLoading}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Refresh Preview</span>
                    </Button>
                  </div>

                  {previewExpired && (
                    <NoticeBanner tone="warning" title="Preview expired">
                      This preview has expired. Refresh the preview before
                      continuing so counts and state fingerprints are current.
                    </NoticeBanner>
                  )}

                  {preview.blockers.length > 0 && (
                    <NoticeBanner
                      tone="danger"
                      title="Execution blocked by backend checks"
                    >
                      <ul className="list-disc pl-4 space-y-1">
                        {preview.blockers.map((b) => (
                          <li key={b.code}>{b.message}</li>
                        ))}
                      </ul>
                    </NoticeBanner>
                  )}

                  {/* Affected counts */}
                  <div className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-[#6E6E73]">
                        Affected Record & Storage Counts
                      </p>
                      <StatusBadge tone="neutral">
                        {preview.storage_object_count} storage object(s)
                      </StatusBadge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[12px]">
                      {Object.entries(preview.counts).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between rounded-[8px] border border-[#E5EAF2] bg-white px-2.5 py-1.5"
                        >
                          <span className="text-[#4B5563] truncate mr-2">
                            {k.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono font-semibold text-[#1D1D1F]">
                            {v}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Deletion scope */}
                  <div className="rounded-[12px] border border-[#F5C2C2] bg-[#FFF9F9] p-3.5 space-y-1.5">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[#C92A2A]">
                      Will Be Deleted
                    </p>
                    <ul className="list-disc pl-5 text-[13px] text-[#1D1D1F] space-y-1">
                      {preview.deletion_scope.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Preservation scope */}
                  <div className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-3.5 space-y-1.5">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[#6E6E73]">
                      Will Be Preserved
                    </p>
                    <ul className="list-disc pl-5 text-[13px] text-[#1D1D1F] space-y-1">
                      {preview.preservation_scope.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[14px] font-medium text-[#1D1D1F]">
                <KeyRound className="h-4 w-4 text-[#6D28D9]" />
                <span>Backup Attestation & Admin Verification</span>
              </div>

              <NoticeBanner tone="info" title="Backup attestation required">
                Classora cannot independently verify Supabase PITR or snapshots
                with runtime credentials. Enter your backup/snapshot reference
                and attest that a recoverable backup exists.
              </NoticeBanner>

              <div>
                <label
                  htmlFor="reset-backup-ref"
                  className="block text-[12px] font-medium text-[#1D1D1F] mb-1"
                >
                  Backup / Snapshot Reference
                </label>
                <input
                  id="reset-backup-ref"
                  type="text"
                  placeholder="e.g. supabase-pitr-2026-12-05T10:00"
                  value={backupReference}
                  onChange={(e) => {
                    setBackupReference(e.target.value);
                    if (step2Error) setStep2Error(null);
                  }}
                  className="w-full h-10 rounded-[10px] border border-[#D6DBE5] px-3 text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-[13px] text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={backupAttested}
                  onChange={(e) => {
                    setBackupAttested(e.target.checked);
                    if (step2Error) setStep2Error(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-[#D6DBE5]"
                />
                <span>
                  I attest that a verified backup or recovery point exists prior
                  to executing this destructive operation.
                </span>
              </label>

              <div>
                <label
                  htmlFor="reset-admin-password"
                  className="block text-[12px] font-medium text-[#1D1D1F] mb-1"
                >
                  Current Admin Password
                </label>
                <input
                  id="reset-admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (step2Error) setStep2Error(null);
                  }}
                  className="w-full h-10 rounded-[10px] border border-[#D6DBE5] px-3 text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-destructive-secret"
                  className="block text-[12px] font-medium text-[#1D1D1F] mb-1"
                >
                  Server Destructive Wipe Secret
                </label>
                <input
                  id="reset-destructive-secret"
                  type="password"
                  autoComplete="off"
                  value={destructiveSecret}
                  onChange={(e) => {
                    setDestructiveSecret(e.target.value);
                    if (step2Error) setStep2Error(null);
                  }}
                  className="w-full h-10 rounded-[10px] border border-[#D6DBE5] px-3 text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#C92A2A]/25 focus:border-[#C92A2A]"
                />
              </div>

              {step2Error && (
                <p className="text-[12px] font-medium text-[#C92A2A]">
                  {step2Error}
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[14px] font-medium text-[#1D1D1F]">
                <ShieldAlert className="h-4 w-4 text-[#C92A2A]" />
                <span>Explicit Confirmation Phrase</span>
              </div>
              <p className="text-[13px] text-[#6E6E73]">
                Type{' '}
                <code className="rounded bg-[#FFF0F0] px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[#C92A2A]">
                  {requiredPhrase}
                </code>{' '}
                below to proceed.
              </p>
              <div>
                <label
                  htmlFor="reset-confirm-phrase"
                  className="block text-[12px] font-medium text-[#1D1D1F] mb-1"
                >
                  Confirmation Phrase
                </label>
                <input
                  id="reset-confirm-phrase"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={phraseInput}
                  onChange={(e) => {
                    setPhraseInput(e.target.value);
                    if (phraseError) setPhraseError(null);
                  }}
                  placeholder={requiredPhrase}
                  className="w-full h-10 rounded-[10px] border border-[#D6DBE5] px-3 font-mono text-[13px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#C92A2A]/25 focus:border-[#C92A2A]"
                />
                {phraseError && (
                  <p className="mt-1.5 text-[12px] text-[#C92A2A]">
                    {phraseError}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <NoticeBanner tone="danger" title="Final confirmation required">
                You are about to execute <strong>{operation.title}</strong>. Once
                the point of no return is reached, deleted records cannot be
                recovered without restoring from your backup.
              </NoticeBanner>

              {previewExpired && (
                <NoticeBanner tone="warning" title="Preview expired">
                  Your preview expired while reviewing. Go back to Step 1 and
                  refresh the preview before executing.
                </NoticeBanner>
              )}

              <div className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-3.5 text-[13px] space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E6E73]">Operation</span>
                  <span className="font-medium text-[#1D1D1F]">
                    {operation.title}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E6E73]">Backup reference</span>
                  <span className="font-mono text-[#1D1D1F] break-all">
                    {backupReference.trim()}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E6E73]">Storage objects</span>
                  <span className="font-mono text-[#1D1D1F]">
                    {preview?.storage_object_count ?? 0}
                  </span>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              {execState === 'submitting' && (
                <div className="rounded-[12px] border border-[#E5EAF2] bg-[#FAFBFD] p-5 text-center space-y-2">
                  <div className="mx-auto h-7 w-7 rounded-full border-2 border-[#D6DBE5] border-t-[#C92A2A] animate-spin" />
                  <p className="text-[14px] font-medium text-[#1D1D1F]">
                    Executing {operation.title}…
                  </p>
                  <p className="text-[12px] text-[#6E6E73]">
                    Do not close this dialog or repeat the request.
                  </p>
                </div>
              )}

              {execState === 'completed' && execResponse && (
                <div className="space-y-3">
                  <NoticeBanner
                    tone="success"
                    title={
                      execResponse.replayed
                        ? 'Operation already completed (idempotent replay)'
                        : 'Reset completed and verified'
                    }
                  >
                    Lifecycle phase: <strong>{execResponse.phase}</strong>.
                  </NoticeBanner>
                  <p className="text-[12px] font-mono text-[#4B5563] break-all">
                    Operation / Audit ID: {execResponse.operation_id}
                  </p>
                  {operation.isEmergencyWipe && (
                    <NoticeBanner
                      tone="warning"
                      title="Global student uploads remain paused"
                    >
                      Student uploads remain paused after Emergency Full System
                      Wipe until an Admin explicitly resumes them in{' '}
                      <Link
                        to="/admin/system"
                        className="underline font-semibold"
                      >
                        System Management
                      </Link>
                      .
                    </NoticeBanner>
                  )}
                </div>
              )}

              {execState === 'interrupted' && execResponse && (
                <div className="space-y-3">
                  <NoticeBanner
                    tone="warning"
                    title="Operation interrupted during storage cleanup"
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={retryingStorage}
                        onClick={handleRetryStorage}
                      >
                        Retry Storage Cleanup
                      </Button>
                    }
                  >
                    {execResponse.failure_message ||
                      `${execResponse.remaining_objects ?? 'Remaining'} storage object(s) require cleanup. Write gate remains frozen.`}
                  </NoticeBanner>
                  <p className="text-[12px] font-mono text-[#4B5563] break-all">
                    Operation ID: {execResponse.operation_id} (Phase:{' '}
                    {execResponse.phase})
                  </p>
                </div>
              )}

              {execState === 'failure' && execError && (
                <div className="space-y-3">
                  <NoticeBanner tone="danger" title="Operation rejected or failed">
                    {execError.code ? `[${execError.code}] ` : ''}
                    {execError.message}
                  </NoticeBanner>
                  {(execError.code === 'STALE_PREVIEW' ||
                    execError.code === 'PREVIEW_EXPIRED' ||
                    execError.code === 'PREVIEW_ALREADY_CONSUMED') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setStep(1);
                        loadPreview(operation.slug);
                      }}
                    >
                      Generate Fresh Preview
                    </Button>
                  )}
                </div>
              )}

              {execState === 'unknown' && (
                <NoticeBanner
                  tone="warning"
                  title="Outcome unknown after network interruption"
                >
                  {execError?.message ||
                    'The request was interrupted before a response was received. Refresh reset status and inspect audit logs before attempting any retry.'}
                </NoticeBanner>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E5EAF2] bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-2 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {step < 5 ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={
                  step === 1 ? onClose : () => setStep((s) => (s - 1) as Step)
                }
              >
                {step === 1 ? 'Cancel' : 'Back'}
              </Button>
              {step === 1 && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!canAdvanceFromStep1}
                  onClick={() => setStep(2)}
                >
                  Continue to Verification
                </Button>
              )}
              {step === 2 && (
                <Button variant="primary" size="sm" onClick={handleStep2Next}>
                  Verify & Continue
                </Button>
              )}
              {step === 3 && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={!phraseMatches}
                  onClick={handleStep3Next}
                >
                  Review Final Summary
                </Button>
              )}
              {step === 4 && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={!executionEnabled || previewExpired}
                  onClick={handleFinalSubmit}
                >
                  <AlertOctagon className="h-4 w-4" />
                  <span>Execute {operation.title}</span>
                </Button>
              )}
            </>
          ) : (
            <div className="w-full flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                disabled={execState === 'submitting' || retryingStorage}
                onClick={onClose}
              >
                {execState === 'completed' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Done</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4" />
                    <span>Close</span>
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
