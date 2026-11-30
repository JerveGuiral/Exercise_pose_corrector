/** Pip's current outfit, shared by every screen that shows the mascot. */
import type { SessionRecord } from '../core/models';
import { type Accessory, accessoryFor, levelFor, totalXp } from '../core/xp';

let current: Accessory = 'band';

export const pipAccessory = (): Accessory => current;

/** Recompute from history (call after loading or saving sessions). */
export function updatePip(history: SessionRecord[]): void {
  current = accessoryFor(levelFor(totalXp(history)).level);
}
