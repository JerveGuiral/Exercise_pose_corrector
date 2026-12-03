/**
 * How much Pip talks. Testers found the old coach "spammy": it repeated corrections every few
 * seconds and read out every setup hint. This policy decides which lines are worth saying.
 * Pure TypeScript, unit tested.
 */

/** quiet = rep counts and set/workout milestones only · normal = default · chatty = more cues. */
export type TalkLevel = 'quiet' | 'normal' | 'chatty';

/**
 * count/set = progress you need when you can't see the screen (always said).
 * command = a reply to something you just did (pause, calibrate, countdown): always said.
 * The rest are optional coaching and go through the policy.
 */
export type SpeechKind = 'count' | 'set' | 'command' | 'fault' | 'partial' | 'praise' | 'setup' | 'info';

const ALWAYS: ReadonlySet<SpeechKind> = new Set<SpeechKind>(['count', 'set', 'command']);

type Rules = {
  /** Minimum time between two optional lines. */
  gap: number;
  /** The same line isn't repeated within this window. */
  repeat: number;
  /** Extra spacing for setup hints ("step back"…). */
  setupGap: number;
  /** A fault must show up in this many of the last 3 reps before Pip mentions it. */
  faultReps: number;
};

export const TALK_RULES: Record<TalkLevel, Rules | null> = {
  quiet: null,
  normal: { gap: 5000, repeat: 30000, setupGap: 8000, faultReps: 2 },
  chatty: { gap: 2500, repeat: 12000, setupGap: 4000, faultReps: 1 },
};

export const TALK_LEVELS: TalkLevel[] = ['quiet', 'normal', 'chatty'];
export const TALK_LABEL: Record<TalkLevel, string> = { quiet: 'Quiet', normal: 'Normal', chatty: 'Chatty' };
export const TALK_HINT: Record<TalkLevel, string> = {
  quiet: 'Only rep counts and set milestones',
  normal: 'Counts, plus a tip when a mistake keeps repeating',
  chatty: 'More tips and encouragement',
};

export const isAlways = (k: SpeechKind): boolean => ALWAYS.has(k);

export class TalkPolicy {
  level: TalkLevel;
  private lastAt = -1e9;
  private lastSetupAt = -1e9;
  private said = new Map<string, number>();

  constructor(level: TalkLevel = 'normal') {
    this.level = level;
  }

  /** How many of the last 3 reps must share a fault before it is mentioned (Infinity when quiet). */
  get faultReps(): number {
    return TALK_RULES[this.level]?.faultReps ?? Infinity;
  }

  /** True when this line should be said now (and records it). `now` is in ms. */
  allow(kind: SpeechKind, msg: string, now: number): boolean {
    if (ALWAYS.has(kind)) return true;
    const r = TALK_RULES[this.level];
    if (!r || !msg) return false;
    if (now - this.lastAt < r.gap) return false;
    if (kind === 'setup' && now - this.lastSetupAt < r.setupGap) return false;
    const prev = this.said.get(msg);
    if (prev !== undefined && now - prev < r.repeat) return false;
    this.lastAt = now;
    if (kind === 'setup') this.lastSetupAt = now;
    this.said.set(msg, now);
    return true;
  }

  reset(): void {
    this.lastAt = this.lastSetupAt = -1e9;
    this.said.clear();
  }
}
