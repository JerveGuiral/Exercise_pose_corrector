/**
 * Gifts for milestones: reaching a level or a streak drops a gift box that you open and claim.
 * Rewards are things you can see and show off: new colours for Pip, outfits and titles.
 * Pure TypeScript, unit tested.
 */
import type { AvatarStyle } from './models';
import type { Accessory } from './xp';

export type Reward = { kind: 'color'; value: AvatarStyle } | { kind: 'outfit'; value: Accessory } | { kind: 'title'; value: string };
export type Trigger = { kind: 'level' | 'streak'; n: number };
export type Gift = { id: string; trigger: Trigger; reward: Reward; name: string; text: string };

export const GIFTS: Gift[] = [
  { id: 'lv2', trigger: { kind: 'level', n: 2 }, reward: { kind: 'color', value: 'grape' }, name: 'Grape Pip', text: 'A brand-new colour for Pip. Try it on in Edit profile!' },
  { id: 'lv3', trigger: { kind: 'level', n: 3 }, reward: { kind: 'outfit', value: 'star' }, name: 'Star clip', text: 'A shiny star for Pip’s sweatband.' },
  { id: 'lv4', trigger: { kind: 'level', n: 4 }, reward: { kind: 'title', value: 'Posture Pro' }, name: 'Title: Posture Pro', text: 'Shown on your profile for everyone to see.' },
  { id: 'lv5', trigger: { kind: 'level', n: 5 }, reward: { kind: 'outfit', value: 'shades' }, name: 'Cool shades', text: 'Pip is officially too cool for slouching.' },
  { id: 'lv6', trigger: { kind: 'level', n: 6 }, reward: { kind: 'color', value: 'midnight' }, name: 'Midnight Pip', text: 'A deep night-sky colour for Pip.' },
  { id: 'lv7', trigger: { kind: 'level', n: 7 }, reward: { kind: 'title', value: 'Form Master' }, name: 'Title: Form Master', text: 'Clean reps, every time.' },
  { id: 'lv8', trigger: { kind: 'level', n: 8 }, reward: { kind: 'outfit', value: 'cape' }, name: 'Hero cape', text: 'Every hero needs a cape.' },
  { id: 'lv10', trigger: { kind: 'level', n: 10 }, reward: { kind: 'color', value: 'gold' }, name: 'Golden Pip', text: 'Rare and shiny. Only the most dedicated get this one.' },
  { id: 'lv12', trigger: { kind: 'level', n: 12 }, reward: { kind: 'outfit', value: 'crown' }, name: 'Golden crown', text: 'Royalty of good posture.' },
  { id: 'lv15', trigger: { kind: 'level', n: 15 }, reward: { kind: 'title', value: 'Pip Legend' }, name: 'Title: Pip Legend', text: 'You and Pip have come a long way together.' },
  { id: 'st3', trigger: { kind: 'streak', n: 3 }, reward: { kind: 'title', value: 'On a Roll' }, name: 'Title: On a Roll', text: 'Three days in a row. That’s how habits start!' },
  { id: 'st7', trigger: { kind: 'streak', n: 7 }, reward: { kind: 'color', value: 'lime' }, name: 'Lime Pip', text: 'A fresh, zesty colour for a full week streak.' },
  { id: 'st14', trigger: { kind: 'streak', n: 14 }, reward: { kind: 'title', value: 'Unstoppable' }, name: 'Title: Unstoppable', text: 'Two weeks straight. Nothing can stop you.' },
  { id: 'st30', trigger: { kind: 'streak', n: 30 }, reward: { kind: 'color', value: 'rose' }, name: 'Rose Pip', text: 'A whole month! A special colour for a special streak.' },
];

/** Colours everyone has from the start. */
export const BASE_COLORS: AvatarStyle[] = ['teal', 'coral', 'sky', 'amber'];

export const earned = (g: Gift, level: number, bestStreak: number) => (g.trigger.kind === 'level' ? level : bestStreak) >= g.trigger.n;

/** Gifts reached but not yet opened, lowest milestone first (levels before streaks at a tie). */
export function pendingGifts(level: number, bestStreak: number, claimed: string[]): Gift[] {
  return GIFTS.filter((g) => earned(g, level, bestStreak) && !claimed.includes(g.id)).sort(
    (a, b) => (a.trigger.kind === b.trigger.kind ? a.trigger.n - b.trigger.n : a.trigger.kind === 'level' ? -1 : 1),
  );
}

export function unlockedColors(claimed: string[]): AvatarStyle[] {
  const extra = GIFTS.filter((g) => claimed.includes(g.id) && g.reward.kind === 'color').map((g) => (g.reward as { value: AvatarStyle }).value);
  return [...BASE_COLORS, ...extra];
}

/** Which gift unlocks a colour (for the "locked" hint), or null for the base colours. */
export const giftForColor = (c: AvatarStyle): Gift | null => GIFTS.find((g) => g.reward.kind === 'color' && g.reward.value === c) ?? null;

const OUTFIT_ORDER: Accessory[] = ['band', 'star', 'shades', 'cape', 'crown'];

/** The best outfit opened so far; Pip always has the sweatband. */
export function bestOutfit(claimed: string[]): Accessory {
  let best: Accessory = 'band';
  for (const g of GIFTS) {
    if (g.reward.kind === 'outfit' && claimed.includes(g.id) && OUTFIT_ORDER.indexOf(g.reward.value) > OUTFIT_ORDER.indexOf(best)) best = g.reward.value;
  }
  return best;
}

/** Titles from least to most impressive. */
const TITLE_RANK = ['On a Roll', 'Posture Pro', 'Unstoppable', 'Form Master', 'Pip Legend'];

/** The most impressive title earned so far. */
export function currentTitle(claimed: string[]): string | null {
  let t: string | null = null;
  for (const g of GIFTS) {
    if (g.reward.kind !== 'title' || !claimed.includes(g.id)) continue;
    if (t === null || TITLE_RANK.indexOf(g.reward.value) > TITLE_RANK.indexOf(t)) t = g.reward.value;
  }
  return t;
}

export const triggerLabel = (t: Trigger) => (t.kind === 'level' ? `Level ${t.n}` : `${t.n}-day streak`);
