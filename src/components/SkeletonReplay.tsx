import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import type { RepClip } from '../core/engine';
import { BONES, NECK_BONES, VISIBLE } from '../core/landmarks';
import { C, R, scoreColor, tabular } from '../theme';
import { Text } from './Text';

const FRAME_MS = 66;
const END_PAUSE_MS = 700;

/**
 * Loops a recorded rep as an animated stick figure. Only skeleton points were saved, never video.
 * The figure is fitted to the box using the bounds of every frame, so it doesn't jump around.
 */
export function SkeletonReplay({
  clip,
  width,
  height,
  mirrored,
  label,
  showNeck = false,
  badge,
}: {
  clip: RepClip;
  width: number;
  height: number;
  mirrored: boolean;
  label: string;
  /** Draw ear → shoulder lines (posture and chin-tuck moves are all about the neck). */
  showNeck?: boolean;
  /** Text shown instead of the score (e.g. "✓" for a demo). */
  badge?: string;
}) {
  const [i, setI] = useState(0);
  const n = clip.frames.length;

  useEffect(() => {
    setI(0);
    let frame = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      frame = (frame + 1) % n;
      setI(frame);
      t = setTimeout(tick, frame === n - 1 ? END_PAUSE_MS : FRAME_MS);
    };
    t = setTimeout(tick, FRAME_MS);
    return () => clearTimeout(t);
  }, [clip, n]);

  // Fit every frame's visible points into the box with padding, preserving aspect ratio.
  const fit = useMemo(() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const f of clip.frames) {
      for (let k = 0; k < f.pts.length; k += 3) {
        if (f.pts[k + 2] < VISIBLE) continue;
        minX = Math.min(minX, f.pts[k]);
        maxX = Math.max(maxX, f.pts[k]);
        minY = Math.min(minY, f.pts[k + 1]);
        maxY = Math.max(maxY, f.pts[k + 1]);
      }
    }
    if (!Number.isFinite(minX)) return null;
    const pad = 18;
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    const scale = Math.min((width - 2 * pad) / bw, (height - 2 * pad - 20) / bh);
    const ox = (width - bw * scale) / 2 - minX * scale;
    const oy = (height - 20 - bh * scale) / 2 - minY * scale;
    return { scale, ox, oy };
  }, [clip, width, height]);

  const f = clip.frames[Math.min(i, n - 1)];
  const color = scoreColor(clip.score);
  if (!fit || !f) return null;
  const X = (x: number) => {
    const sx = fit.ox + x * fit.scale;
    return mirrored ? width - sx : sx;
  };
  const Y = (y: number) => fit.oy + y * fit.scale;
  const P = (j: number) => ({ x: f.pts[j * 3], y: f.pts[j * 3 + 1], v: f.pts[j * 3 + 2] });
  const hl = new Set(f.hl);
  const lw = 4;

  return (
    <View
      style={{ width, height, borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.ink }}
      accessible
      accessibilityLabel={badge ? `${label}: animated demo` : `${label}: replay of a rep scoring ${clip.score}`}
    >
      <Svg width={width} height={height}>
        <Rect x={0} y={0} width={width} height={height} fill={C.ink} />
        {(showNeck ? [...BONES, ...NECK_BONES] : BONES).map(([a, b]) => {
          const pa = P(a), pb = P(b);
          if (pa.v < VISIBLE || pb.v < VISIBLE) return null;
          const bad = hl.has(a) && hl.has(b);
          return (
            <Line key={`${a}-${b}`} x1={X(pa.x)} y1={Y(pa.y)} x2={X(pb.x)} y2={Y(pb.y)} stroke={bad ? C.bad : C.onDark} strokeWidth={lw} strokeLinecap="round" />
          );
        })}
        {Array.from({ length: 17 }, (_, j) => {
          const q = P(j);
          if (q.v < VISIBLE || (j >= 1 && j <= 4)) return null;
          if (j === 0) return <Circle key="h" cx={X(q.x)} cy={Y(q.y)} r={9} fill="none" stroke={hl.has(0) ? C.bad : C.onDark} strokeWidth={lw} />;
          return <Circle key={j} cx={X(q.x)} cy={Y(q.y)} r={hl.has(j) ? 6 : 4} fill={hl.has(j) ? C.bad : C.liveAccent} />;
        })}
      </Svg>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 6 }}>
        <Text style={{ color: C.onDarkMuted, fontSize: 12, fontWeight: '800' }}>{label}</Text>
        <Text style={[{ color: badge ? C.live : color, fontSize: 13, fontWeight: '900' }, tabular]}>{badge ?? clip.score}</Text>
      </View>
    </View>
  );
}
