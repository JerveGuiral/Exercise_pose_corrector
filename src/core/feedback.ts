/**
 * Feedback and crash reports from testers. Reports are queued on the phone and sent when
 * online, so nothing is lost offline or when the app crashes before it can upload.
 * Pure TypeScript, unit tested. No camera images or body keypoints are ever included.
 */

export type FeedbackKind = 'bug' | 'idea' | 'other' | 'crash';

export type Report = {
  kind: FeedbackKind;
  message: string;
  rating?: number;
  app_version: string;
  /** Device, screen and (for crashes) the error stack. Small on purpose. */
  context: Record<string, string | number | boolean | null>;
  /** When it happened (ISO), so queued reports keep their real time. */
  at: string;
};

export const MAX_MESSAGE = 4000;
const MAX_FIELD = 3000;
/** At most this many reports wait in the queue; the oldest are dropped. */
export const MAX_QUEUE = 20;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Trims and clips a report so it always fits the table's limits. */
export function cleanReport(r: Report): Report {
  const context: Report['context'] = {};
  for (const [k, v] of Object.entries(r.context)) context[k] = typeof v === 'string' ? clip(v, MAX_FIELD) : v;
  const rating = r.rating != null && r.rating >= 1 && r.rating <= 5 ? Math.round(r.rating) : undefined;
  return { ...r, message: clip(r.message.trim(), MAX_MESSAGE) || '(no message)', app_version: clip(r.app_version, 40), context, ...(rating ? { rating } : { rating: undefined }) };
}

/** A crash's identity: the same error from the same place counts once per queue. */
export const crashKey = (r: Report): string => `${r.message}|${String(r.context.stack ?? '').split('\n').slice(0, 3).join('|')}`;

/** Adds a report to the queue: duplicate crashes are skipped and the queue is capped. */
export function enqueue(queue: Report[], r: Report): Report[] {
  const clean = cleanReport(r);
  if (clean.kind === 'crash' && queue.some((q) => q.kind === 'crash' && crashKey(q) === crashKey(clean))) return queue;
  const next = [...queue, clean];
  return next.length > MAX_QUEUE ? next.slice(next.length - MAX_QUEUE) : next;
}

/** A readable crash report from a thrown value. */
export function crashReport(err: unknown, fatal: boolean, appVersion: string, device: Report['context'], where?: string, now = new Date()): Report {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err));
  return {
    kind: 'crash',
    message: `${e.name}: ${e.message}`,
    app_version: appVersion,
    context: { ...device, fatal, stack: e.stack ?? '', ...(where ? { where } : {}) },
    at: now.toISOString(),
  };
}
