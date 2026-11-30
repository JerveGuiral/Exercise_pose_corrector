/**
 * Pip grows with you: every good habit earns XP, levels unlock outfits for Pip.
 * Inspired by self-care pets (Finch): progress is shown as a companion growing, not just numbers.
 * Pure TypeScript, unit tested in Node.
 */
import { BADGES, badgeStats, isEarned } from './habits';
import type { SessionRecord } from './models';

export const XP_RULES = {
  session: 20,
  cleanRep: 2,
  uprightMinute: 3,
  holdSecond: 0.5,
  badge: 50,
} as const;

/** XP earned by one session (before badge bonuses). */
export function sessionXp(r: SessionRecord): number {
  const clean = (r.repScores ?? []).filter((s) => s >= 85).length;
  let xp = XP_RULES.session + clean * XP_RULES.cleanRep;
  if (r.exerciseId === 'posture' && r.score != null) xp += Math.floor(((r.amount * r.score) / 100 / 60) * XP_RULES.uprightMinute);
  else if ((r.repScores ?? []).length === 0) xp += Math.floor(r.amount * XP_RULES.holdSecond);
  return Math.round(xp);
}

export function totalXp(history: SessionRecord[]): number {
  const stats = badgeStats(history);
  const badges = BADGES.filter((b) => isEarned(b, stats)).length;
  return history.reduce((a, r) => a + sessionXp(r), 0) + badges * XP_RULES.badge;
}

/** XP needed to go from `level` to `level + 1`: 100, 150, 200, … (gentle so early levels come fast). */
export const xpForNext = (level: number) => 50 + level * 50;

export type LevelInfo = { level: number; into: number; need: number; progress: number };

export function levelFor(xp: number): LevelInfo {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (rest >= xpForNext(level)) {
    rest -= xpForNext(level);
    level++;
  }
  const need = xpForNext(level);
  return { level, into: rest, need, progress: rest / need };
}

export type Accessory = 'band' | 'star' | 'shades' | 'cape' | 'crown';

/** Outfits unlocked by level. Pip always wears the best one unlocked so far. */
export const ACCESSORIES: { id: Accessory; level: number; name: string }[] = [
  { id: 'band', level: 1, name: 'Sweatband' },
  { id: 'star', level: 3, name: 'Star clip' },
  { id: 'shades', level: 5, name: 'Cool shades' },
  { id: 'cape', level: 8, name: 'Hero cape' },
  { id: 'crown', level: 12, name: 'Golden crown' },
];

export function accessoryFor(level: number): Accessory {
  let best: Accessory = 'band';
  for (const a of ACCESSORIES) if (level >= a.level) best = a.id;
  return best;
}

export function nextAccessory(level: number) {
  return ACCESSORIES.find((a) => a.level > level) ?? null;
}

/** What a finished session changed: XP gained and whether Pip levelled up. */
export function xpGain(before: SessionRecord[], latest: SessionRecord): { gained: number; before: LevelInfo; after: LevelInfo } {
  const a = totalXp(before);
  const b = totalXp([latest, ...before]);
  return { gained: b - a, before: levelFor(a), after: levelFor(b) };
}

// ---------------------------------------------------------------- Pip's daily line

export type PipTalk = { text: string; mood: 'happy' | 'proud' | 'coaching' | 'cheer' | 'sleepy' };

/** What Pip says on the Today screen: warm, specific, never guilt-tripping. */
export function pipSays(opts: { sessions: number; streak: number; todayDone: boolean; weekDone: number; weekGoal: number; name: string; hour: number }): PipTalk {
  const hi = opts.name ? `, ${opts.name}` : '';
  if (opts.sessions === 0) return { text: `Hi${hi}! I'm Pip. Let's do your very first check together!`, mood: 'cheer' };
  if (opts.todayDone && opts.weekDone >= opts.weekGoal) return { text: `Weekly goal smashed! You're amazing${hi} 🎉`, mood: 'cheer' };
  if (opts.todayDone) return { text: `You showed up today${hi}! I'm so proud of you 🥹`, mood: 'proud' };
  if (opts.hour >= 22 || opts.hour < 4) return { text: `It's late${hi}… a 1-minute posture check, then sleep? 🌙`, mood: 'sleepy' };
  if (opts.streak >= 2) return { text: `Our ${opts.streak}-day streak is alive! Let's keep it going 🔥`, mood: 'coaching' };
  if (opts.hour < 12) return { text: `Good morning${hi}! A quick stretch wakes up your back ☀️`, mood: 'happy' };
  return { text: `Ready when you are${hi}! Even 1 minute counts 💪`, mood: 'happy' };
}
