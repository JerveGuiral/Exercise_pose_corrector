/**
 * Which milestone gifts have been opened. Loaded once at start-up and kept in memory so the
 * mascot and colour picker can read it synchronously; screens re-render via useClaimedGifts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const KEY = 'pc_gifts';
let claimed: string[] = [];
const listeners = new Set<() => void>();

export const claimedGifts = (): string[] => claimed;

export async function loadGifts(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    claimed = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    claimed = [];
  }
  return claimed;
}

export async function claimGift(id: string): Promise<void> {
  if (claimed.includes(id)) return;
  claimed = [...claimed, id];
  listeners.forEach((fn) => fn());
  await AsyncStorage.setItem(KEY, JSON.stringify(claimed));
}

export function useClaimedGifts(): string[] {
  const [v, setV] = useState(claimed);
  useEffect(() => {
    const fn = () => setV(claimed);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return v;
}
