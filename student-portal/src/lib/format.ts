/**
 * Format bytes into human-readable file size.
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Format an ISO-8601 IST timestamp into a clean, consistent student-facing display:
 * e.g. "04 Dec 2026, 01:45 PM IST"
 */
export function formatIstDisplay(isoIst: string | null | undefined): string {
  if (!isoIst) return '—';
  const d = new Date(isoIst);
  if (Number.isNaN(d.getTime())) return '—';

  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);

  return `${formatted} IST`;
}
