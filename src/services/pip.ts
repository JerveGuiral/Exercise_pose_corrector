/** Pip's current look, shared by every screen that shows the mascot. */
import { type Look, defaultLook, sanitizeLook } from '../core/wardrobe';
import { claimedGifts } from './gifts';

let chosen: Look | null = null;

/** Set from the profile whenever it loads or changes (null = wear everything unlocked). */
export function setPipLook(l: Look | null | undefined): void {
  chosen = l ?? null;
}

export const pipLook = (): Look => (chosen ? sanitizeLook(chosen, claimedGifts()) : defaultLook(claimedGifts()));
