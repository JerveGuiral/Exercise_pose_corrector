/**
 * Pip's wardrobe: mix and match items in three slots (head, face, back), using only what
 * has been unlocked from gifts. Pure TypeScript, unit tested.
 */
import { GIFTS } from './rewards';
import type { Accessory } from './xp';

export type Head = 'none' | 'band' | 'star' | 'crown';
export type Look = { head: Head; shades: boolean; cape: boolean };

export const HEADS: ReadonlyArray<{ id: Head; name: string; icon: string; gift?: string }> = [
  { id: 'none', name: 'Nothing', icon: 'close' },
  { id: 'band', name: 'Sweatband', icon: 'headband' },
  { id: 'star', name: 'Star clip', icon: 'star-four-points', gift: 'lv3' },
  { id: 'crown', name: 'Golden crown', icon: 'crown', gift: 'lv12' },
];
export const SHADES_GIFT = 'lv5';
export const CAPE_GIFT = 'lv8';

/** The look a single legacy outfit stood for (used for gift previews). */
export function lookFromAccessory(a: Accessory): Look {
  switch (a) {
    case 'crown':
      return { head: 'crown', shades: false, cape: false };
    case 'shades':
      return { head: 'star', shades: true, cape: false };
    case 'cape':
      return { head: 'star', shades: false, cape: true };
    case 'star':
      return { head: 'star', shades: false, cape: false };
    default:
      return { head: 'band', shades: false, cape: false };
  }
}

const has = (claimed: string[], id?: string) => !id || claimed.includes(id);

export function headUnlocked(h: Head, claimed: string[]): boolean {
  return has(claimed, HEADS.find((x) => x.id === h)?.gift);
}

/** Everything unlocked, worn at once: what Pip wears until you pick your own look. */
export function defaultLook(claimed: string[]): Look {
  const head: Head = has(claimed, 'lv12') ? 'crown' : has(claimed, 'lv3') ? 'star' : 'band';
  return { head, shades: has(claimed, SHADES_GIFT), cape: has(claimed, CAPE_GIFT) };
}

/** A saved look with anything that isn't unlocked (any more) taken off. */
export function sanitizeLook(l: Look, claimed: string[]): Look {
  return {
    head: headUnlocked(l.head, claimed) ? l.head : 'band',
    shades: l.shades && has(claimed, SHADES_GIFT),
    cape: l.cape && has(claimed, CAPE_GIFT),
  };
}

/** Which gift (and milestone) unlocks an item, for the "locked" hint. */
export const giftById = (id?: string) => GIFTS.find((g) => g.id === id) ?? null;
