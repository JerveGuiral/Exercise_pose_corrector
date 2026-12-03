import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import type { Facing } from '../core/exercises';
import { C } from '../theme';

/**
 * A see-through "stand here" outline shown before Start: where to stand, how big to be in the
 * frame, and which way to face. Dashed white while setting up, solid green once the setup check passes.
 */
export function SetupGhost({
  width,
  height,
  view,
  facing,
  ok,
}: {
  width: number;
  height: number;
  view: 'full' | 'upper';
  facing: Facing;
  ok: boolean;
}) {
  if (!width || !height) return null;
  const color = ok ? C.live : '#FFFFFF';
  const stroke = {
    stroke: color,
    strokeWidth: 4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
    strokeDasharray: ok ? undefined : '10 9',
    opacity: ok ? 0.85 : 0.55,
  };
  const cx = width / 2;

  if (view === 'upper') {
    // Head and shoulders, as at a desk or for upper-body moves.
    const headY = height * 0.36;
    const r = Math.min(width, height) * 0.12;
    const shY = headY + r * 2.1;
    const sw = facing === 'side' ? r * 2.2 : r * 3.2;
    return (
      <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
        <G {...stroke}>
          <Circle cx={cx} cy={headY} r={r} />
          <Path d={`M${cx - sw} ${height * 0.8} Q${cx - sw} ${shY} ${cx} ${shY} Q${cx + sw} ${shY} ${cx + sw} ${height * 0.8}`} />
        </G>
      </Svg>
    );
  }

  // Whole body, about 64% of the frame height: you don't have to fill the screen, the tracker zooms in.
  const top = height * 0.2;
  const H = height * 0.64;
  const r = H * 0.065;
  const headY = top + r;
  const neckY = headY + r * 1.3;
  const hipY = top + H * 0.52;
  const footY = top + H;
  // Side-view moves only need a half turn (a diagonal), so you can still see the screen.
  const sw = facing === 'side' ? r * 1.2 : r * 1.9; // half shoulder width
  const hw = facing === 'side' ? r * 0.75 : r * 1.15; // half hip width
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <G {...stroke}>
        <Circle cx={cx} cy={headY} r={r} />
        {/* torso */}
        <Path d={`M${cx - sw} ${neckY + r * 0.4} L${cx + sw} ${neckY + r * 0.4} L${cx + hw} ${hipY} L${cx - hw} ${hipY} Z`} />
        {/* arms */}
        <Path d={`M${cx - sw} ${neckY + r * 0.5} L${cx - sw - r * 0.5} ${hipY + r * 0.6}`} />
        <Path d={`M${cx + sw} ${neckY + r * 0.5} L${cx + sw + r * 0.5} ${hipY + r * 0.6}`} />
        {/* legs */}
        <Path d={`M${cx - hw * 0.6} ${hipY} L${cx - hw * 0.8} ${footY}`} />
        <Path d={`M${cx + hw * 0.6} ${hipY} L${cx + hw * 0.8} ${footY}`} />
        {/* half turn: a nose arrow shows which way to face */}
        {facing === 'side' && <Path d={`M${cx + r * 1.3} ${headY} l${r * 0.6} 0 m${-r * 0.3} ${-r * 0.3} l${r * 0.3} ${r * 0.3} l${-r * 0.3} ${r * 0.3}`} />}
      </G>
    </Svg>
  );
}
