import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { AngleLabel } from '../core/exercises';
import { BONES, KEYPOINT_COUNT, NECK_BONES, type Pt, VISIBLE } from '../core/landmarks';
import { C } from '../theme';

type Props = {
  points: Pt[] | null;
  /** Size of the upright camera frame the points are measured in. */
  frameWidth: number;
  frameHeight: number;
  /** Size of the camera preview on screen. */
  viewWidth: number;
  viewHeight: number;
  /** True for the front camera, whose preview is shown mirrored. */
  mirrored: boolean;
  highlighted: Set<number>;
  labels: AngleLabel[];
  showAngles: boolean;
  showNeck: boolean;
};

/**
 * Draws the tracked skeleton over the camera preview. Assumes the preview
 * fills its view in "cover" mode (scaled up and center-cropped).
 */
export function SkeletonOverlay(props: Props) {
  const { points: p, frameWidth: fw, frameHeight: fh, viewWidth: vw, viewHeight: vh } = props;
  if (!p || p.length < KEYPOINT_COUNT || !fw || !fh || !vw || !vh) return null;

  const scale = Math.max(vw / fw, vh / fh);
  const ox = (vw - fw * scale) / 2;
  const oy = (vh - fh * scale) / 2;
  const X = (x: number) => {
    const sx = ox + x * scale;
    return props.mirrored ? vw - sx : sx;
  };
  const Y = (y: number) => oy + y * scale;
  const lw = Math.max(3, Math.min(6, vw / 90));
  const hl = props.highlighted;
  const bones = props.showNeck ? [...BONES, ...NECK_BONES] : BONES;
  let normalBones = '';
  let badBones = '';
  for (const [a, b] of bones) {
    if (p[a].v <= VISIBLE || p[b].v <= VISIBLE) continue;
    const seg = `M${X(p[a].x).toFixed(1)} ${Y(p[a].y).toFixed(1)} L${X(p[b].x).toFixed(1)} ${Y(p[b].y).toFixed(1)} `;
    if (hl.has(a) && hl.has(b)) badBones += seg;
    else normalBones += seg;
  }

  return (
    <Svg style={StyleSheet.absoluteFill} width={vw} height={vh} pointerEvents="none">
      <G>
        {/* All bones as 4 paths (outline + line, normal + faulty) instead of 2 shapes per bone: much cheaper per frame. */}
        {normalBones && <Path d={normalBones} stroke="rgba(5,9,11,0.55)" strokeWidth={lw + 3} strokeLinecap="round" fill="none" />}
        {badBones && <Path d={badBones} stroke="rgba(5,9,11,0.55)" strokeWidth={lw + 3} strokeLinecap="round" fill="none" />}
        {normalBones && <Path d={normalBones} stroke="rgba(240,250,248,0.92)" strokeWidth={lw} strokeLinecap="round" fill="none" />}
        {badBones && <Path d={badBones} stroke={C.bad} strokeWidth={lw} strokeLinecap="round" fill="none" />}
        {p.map((q, i) => {
          // Skip eyes and ears unless they matter (posture uses the ears).
          const face = i >= 1 && i <= 4 && !(props.showNeck && (i === 3 || i === 4));
          if (q.v <= VISIBLE || face) return null;
          if (i === 0) {
            // A modest head marker; a huge circle hides the face and looks wrong when the person is close.
            const shouldersSeen = p[5].v > VISIBLE && p[6].v > VISIBLE;
            const r = shouldersSeen ? Math.min(46, Math.max(12, Math.abs(X(p[5].x) - X(p[6].x)) * 0.16)) : 14;
            return (
              <React.Fragment key="head">
                <Circle cx={X(q.x)} cy={Y(q.y)} r={r} fill="none" stroke="rgba(5,9,11,0.55)" strokeWidth={lw + 3} />
                <Circle cx={X(q.x)} cy={Y(q.y)} r={r} fill="none" stroke={hl.has(0) ? C.bad : 'rgba(240,250,248,0.92)'} strokeWidth={lw} />
              </React.Fragment>
            );
          }
          const radius = hl.has(i) ? lw * 2.1 : lw * 1.45;
          return (
            <Circle
              key={`j${i}`}
              cx={X(q.x)}
              cy={Y(q.y)}
              r={radius}
              fill={hl.has(i) ? '#FB7185' : '#2DD4BF'}
              stroke="rgba(15,23,42,0.8)"
              strokeWidth={1.5}
            />
          );
        })}
        {props.showAngles &&
          props.labels.map((l) => {
            const q = p[l.joint];
            if (!q || q.v <= VISIBLE) return null;
            const text = `${l.tag ? `${l.tag} ` : ''}${Math.round(l.value)}°`;
            const w = text.length * 8.2 + 14;
            const x = Math.max(8, Math.min(vw - w - 8, X(q.x) + lw * 3));
            const y = Math.max(8, Math.min(vh - 30, Y(q.y) - 28));
            return (
              <G key={`l${l.joint}${l.tag ?? ''}`}>
                <Rect x={x} y={y} width={w} height={24} rx={7} fill="rgba(15,23,42,0.84)" stroke="rgba(45,212,191,0.55)" strokeWidth={1} />
                <SvgText x={x + 7} y={y + 16.5} fill="#5EEAD4" fontSize={13} fontWeight="700">
                  {text}
                </SvgText>
              </G>
            );
          })}
      </G>
    </Svg>
  );
}
