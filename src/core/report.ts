/**
 * Weekly / monthly progress report for sharing with a PE teacher, coach or physio.
 * Pure TypeScript, unit tested in Node.
 */
import { exerciseById } from './exercises';
import { DAY_MS, computeStreak, startOfDay } from './habits';
import type { SessionRecord } from './models';
import { type PlanState, templateById, totalSessions } from './plans';
import type { ScanRecord } from './postureScan';
import { levelFor, totalXp } from './xp';

export type ReportPeriod = 'week' | 'month';

export type Report = {
  period: ReportPeriod;
  from: number;
  to: number;
  sessions: number;
  activeDays: number;
  minutes: number;
  reps: number;
  cleanReps: number;
  avgForm: number | null;
  streak: number;
  level: number;
  posture: { latest: number | null; change: number | null };
  topFaults: { label: string; count: number }[];
  byExercise: { id: string; name: string; sessions: number; avg: number | null }[];
  plan: { title: string; done: number; total: number } | null;
  highlights: string[];
};

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function buildReport(
  history: SessionRecord[],
  scans: ScanRecord[],
  plan: PlanState | null,
  period: ReportPeriod,
  now: number = Date.now(),
): Report {
  const to = now;
  const from = startOfDay(now) - (period === 'week' ? 6 : 29) * DAY_MS;
  const inRange = history.filter((r) => {
    const t = new Date(r.date).getTime();
    return t >= from && t <= to;
  });

  const reps = inRange.filter((r) => exerciseById(r.exerciseId).kind === 'reps');
  const scores = inRange.map((r) => r.score).filter((s): s is number => s != null);

  // Faults by label, most frequent first.
  const faultCounts = new Map<string, number>();
  for (const r of inRange) {
    const e = exerciseById(r.exerciseId);
    for (const [id, n] of Object.entries(r.tally ?? {})) {
      if (n <= 0) continue;
      const label = e.faults[id] ?? id;
      faultCounts.set(label, (faultCounts.get(label) ?? 0) + n);
    }
  }

  const byId = new Map<string, SessionRecord[]>();
  for (const r of inRange) byId.set(r.exerciseId, [...(byId.get(r.exerciseId) ?? []), r]);
  const byExercise = [...byId.entries()]
    .map(([id, rs]) => ({ id, name: exerciseById(id).name, sessions: rs.length, avg: avg(rs.map((r) => r.score).filter((s): s is number => s != null)) }))
    .sort((a, b) => b.sessions - a.sessions);

  // Posture: latest scan, and change vs the newest scan before (or at the start of) the period.
  const sortedScans = [...scans].sort((a, b) => b.date.localeCompare(a.date));
  const latest = sortedScans[0] ?? null;
  const baseline = sortedScans.find((s) => new Date(s.date).getTime() < from) ?? sortedScans[sortedScans.length - 1] ?? null;
  const postureChange = latest && baseline && baseline.id !== latest.id ? latest.score - baseline.score : null;

  const highlights: string[] = [];
  const best = byExercise.filter((x) => x.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))[0];
  if (best) highlights.push(`Best form: ${best.name} (${best.avg})`);
  const clean = reps.reduce((a, r) => a + (r.repScores ?? []).filter((s) => s >= 85).length, 0);
  if (clean > 0) highlights.push(`${clean} clean reps`);
  if (postureChange != null && postureChange > 0) highlights.push(`Posture score up ${postureChange} points`);
  const streak = computeStreak(history, now).days;
  if (streak >= 3) highlights.push(`${streak}-day streak`);

  const t = plan ? templateById(plan.templateId) : null;

  return {
    period,
    from,
    to,
    sessions: inRange.length,
    activeDays: new Set(inRange.map((r) => startOfDay(new Date(r.date)))).size,
    minutes: Math.round(inRange.reduce((a, r) => a + r.durationMs, 0) / 60000),
    reps: reps.reduce((a, r) => a + r.amount, 0),
    cleanReps: clean,
    avgForm: avg(scores),
    streak,
    level: levelFor(totalXp(history)).level,
    posture: { latest: latest?.score ?? null, change: postureChange },
    topFaults: [...faultCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, count]) => ({ label, count })),
    byExercise,
    plan: plan && t ? { title: t.title, done: plan.done, total: totalSessions(t) } : null,
    highlights,
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** Printable HTML for the PDF version of the report. */
export function reportHtml(r: Report, name: string): string {
  const row = (k: string, v: string) => `<tr><td>${esc(k)}</td><td class="v">${esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#1E1B3A;margin:32px}
    h1{color:#6044EA;margin:0 0 4px} .sub{color:#625E85;margin:0 0 20px}
    .grid{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px}
    .tile{border:1px solid #E8E4F7;border-radius:12px;padding:12px 16px;min-width:120px}
    .tile b{display:block;font-size:24px;color:#6044EA} .tile span{color:#625E85;font-size:12px}
    h2{font-size:16px;margin:22px 0 8px} table{border-collapse:collapse;width:100%}
    td{padding:6px 4px;border-bottom:1px solid #F1EEFC} td.v{text-align:right;font-weight:700}
    li{margin:4px 0} .note{color:#625E85;font-size:11px;margin-top:28px}
  </style></head><body>
    <h1>Pip Coach progress report</h1>
    <p class="sub">${esc(name || 'Pip Coach user')} · ${r.period === 'week' ? 'Last 7 days' : 'Last 30 days'} · ${fmtDate(r.from)} – ${fmtDate(r.to)}</p>
    <div class="grid">
      <div class="tile"><b>${r.sessions}</b><span>sessions</span></div>
      <div class="tile"><b>${r.activeDays}</b><span>active days</span></div>
      <div class="tile"><b>${r.avgForm ?? '–'}</b><span>average form</span></div>
      <div class="tile"><b>${r.cleanReps}</b><span>clean reps</span></div>
      <div class="tile"><b>${r.posture.latest ?? '–'}</b><span>posture score${r.posture.change != null ? ` (${r.posture.change >= 0 ? '+' : ''}${r.posture.change})` : ''}</span></div>
    </div>
    ${r.highlights.length ? `<h2>Highlights</h2><ul>${r.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
    <h2>By exercise</h2>
    <table>${r.byExercise.map((x) => row(`${x.name} (${x.sessions}×)`, x.avg == null ? '–' : `form ${x.avg}`)).join('') || row('No sessions yet', '')}</table>
    ${r.topFaults.length ? `<h2>Work on</h2><table>${r.topFaults.map((f) => row(f.label, `${f.count}×`)).join('')}</table>` : ''}
    <h2>Totals</h2>
    <table>${row('Minutes trained', String(r.minutes))}${row('Total reps', String(r.reps))}${row('Current streak', `${r.streak} days`)}${row('Pip level', String(r.level))}${r.plan ? row(`Plan: ${r.plan.title}`, `${r.plan.done}/${r.plan.total} sessions`) : ''}</table>
    <p class="note">Generated by Pip Coach. Form scores come from on-device pose tracking and are for coaching, not medical assessment.</p>
  </body></html>`;
}
