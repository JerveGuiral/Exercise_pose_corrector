import React, { useMemo, useSyncExternalStore } from 'react';

import type { Pt } from '../core/landmarks';
import { SkeletonOverlay } from './SkeletonOverlay';

/**
 * The latest body points, kept outside React state. Only the skeleton subscribes to it, so a new
 * camera frame redraws the skeleton instead of re-rendering the whole screen (smoother on
 * low-end phones).
 */
export type PointStore = {
  set: (p: Pt[] | null) => void;
  get: () => Pt[] | null;
  subscribe: (fn: () => void) => () => void;
  version: () => number;
};

export function usePointStore(): PointStore {
  return useMemo(() => {
    let pts: Pt[] | null = null;
    let v = 0;
    const listeners = new Set<() => void>();
    return {
      set(p) {
        pts = p;
        v++;
        listeners.forEach((fn) => fn());
      },
      get: () => pts,
      subscribe(fn) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      version: () => v,
    };
  }, []);
}

const NONE = new Set<number>();

/** Skeleton overlay that redraws on its own whenever the store gets new points. */
export function LiveSkeletonView(props: { store: PointStore; frameWidth: number; frameHeight: number; viewWidth: number; viewHeight: number; mirrored: boolean; showNeck?: boolean }) {
  useSyncExternalStore(props.store.subscribe, props.store.version);
  return (
    <SkeletonOverlay
      points={props.store.get()}
      frameWidth={props.frameWidth}
      frameHeight={props.frameHeight}
      viewWidth={props.viewWidth}
      viewHeight={props.viewHeight}
      mirrored={props.mirrored}
      highlighted={NONE}
      labels={[]}
      showAngles={false}
      showNeck={!!props.showNeck}
    />
  );
}
