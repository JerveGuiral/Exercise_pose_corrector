import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { demoClip } from '../core/demos';
import { SkeletonReplay } from './SkeletonReplay';

/** Neck-focused moves draw the ear → shoulder line so the head movement is clear. */
const NECK = new Set(['posture', 'chintuck', 'neckstretch', 'shrug']);

/** A looping "perfect form" demo for an exercise that fills the width it's given. */
export function DemoCard({
  exerciseId,
  height = 190,
  width: fixedWidth,
  label = 'Perfect form',
}: {
  exerciseId: string;
  height?: number;
  /** Fixed width; when omitted, the demo stretches to its container. */
  width?: number;
  label?: string;
}) {
  const clip = useMemo(() => demoClip(exerciseId), [exerciseId]);
  const [w, setW] = useState(fixedWidth ?? 0);
  if (!clip) return null;
  return (
    <View style={{ height, width: fixedWidth }} onLayout={fixedWidth ? undefined : (e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && <SkeletonReplay clip={clip} width={w} height={height} mirrored={false} label={label} badge="✓" showNeck={NECK.has(exerciseId)} />}
    </View>
  );
}
