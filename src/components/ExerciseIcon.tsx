import React from 'react';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

/**
 * One consistent pictogram family for every exercise: same 48×48 grid, same stroke weight,
 * solid round head, rounded joints, a ground line where the body touches the floor, and a
 * faint motion cue so each icon shows what you actually do.
 */
export function ExerciseIcon({ id, size = 24, color = '#6044EA' }: { id: string; size?: number; color?: string }) {
  const body = { stroke: color, strokeWidth: 4.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const cue = { stroke: color, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none', opacity: 0.45 };
  const ground = (y: number, x1 = 7, x2 = 41) => <Line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={2.6} strokeLinecap="round" opacity={0.35} />;
  const head = (cx: number, cy: number, r = 4.6) => <Circle cx={cx} cy={cy} r={r} fill={color} />;

  const art = (() => {
    switch (id) {
      case 'squat':
        return (
          <G>
            {head(21, 9)}
            <Path d="M21 15 L16 27 L29 28 L28 39" {...body} />
            <Path d="M20 18 L33 20" {...body} />
            <Path d="M39 13 L39 25 M36 22 L39 25 L42 22" {...cue} />
            {ground(42)}
          </G>
        );
      case 'pushup':
        return (
          <G>
            {head(37, 15)}
            <Path d="M33 20 L9 30" {...body} />
            <Path d="M31 22 L29 28 L33 34" {...body} />
            <Path d="M41 22 L41 28 M38 25 L41 28 L44 25" {...cue} />
            {ground(36, 5, 43)}
          </G>
        );
      case 'lunge':
        return (
          <G>
            {head(23, 7)}
            <Path d="M23 13 L23 25" {...body} />
            <Path d="M23 25 L32 30 L33 40" {...body} />
            <Path d="M23 25 L15 33 L9 37" {...body} />
            <Path d="M23 16 L29 22" {...body} />
            {ground(42)}
          </G>
        );
      case 'curl':
        return (
          <G>
            {head(17, 8)}
            <Path d="M17 14 L17 30 M17 30 L13 42 M17 30 L21 42" {...body} />
            <Path d="M17 17 L20 27 L28 19" {...body} />
            {/* dumbbell held across the hand */}
            <Line x1={24.5} y1={15.5} x2={31.5} y2={22.5} stroke={color} strokeWidth={3} strokeLinecap="round" />
            <Circle cx={24} cy={15} r={3.6} fill={color} />
            <Circle cx={32} cy={23} r={3.6} fill={color} />
            <Path d="M39 30 Q44 22 39 13" {...cue} />
          </G>
        );
      case 'press':
        return (
          <G>
            {head(24, 15)}
            <Path d="M24 20 L24 33 M24 33 L19 43 M24 33 L29 43" {...body} />
            <Path d="M24 22 L15 17 L15 8 M24 22 L33 17 L33 8" {...body} />
            <Line x1={10} y1={7} x2={38} y2={7} stroke={color} strokeWidth={3.4} strokeLinecap="round" />
            <Rect x={7} y={3} width={4} height={8} rx={1.5} fill={color} />
            <Rect x={37} y={3} width={4} height={8} rx={1.5} fill={color} />
          </G>
        );
      case 'jack':
        return (
          <G>
            {head(24, 9)}
            <Path d="M24 15 L24 28" {...body} />
            <Path d="M24 18 L13 8 M24 18 L35 8" {...body} />
            <Path d="M24 28 L14 41 M24 28 L34 41" {...body} />
            <Path d="M8 15 L5 13 M40 15 L43 13 M9 22 L5 22 M39 22 L43 22" {...cue} />
          </G>
        );
      case 'plank':
        return (
          <G>
            {head(38, 18)}
            <Path d="M34 22 L8 30" {...body} />
            <Path d="M32 24 L32 31 L40 31" {...body} />
            <Path d="M12 14 L36 8" {...cue} strokeDasharray="1 5" />
            {ground(34, 5, 43)}
          </G>
        );
      case 'posture':
        return (
          <G>
            {head(19, 9)}
            <Line x1={19} y1={4} x2={19} y2={30} {...cue} strokeDasharray="2 4" />
            <Path d="M19 15 L19 29 L30 29 L30 40" {...body} />
            <Path d="M19 18 L27 22" {...body} />
            <Path d="M12 14 L12 40 M12 31 L23 31" stroke={color} strokeWidth={3} strokeLinecap="round" opacity={0.55} fill="none" />
            <Path d="M33 20 L44 20 M37 20 L37 14 L43 14" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.55} />
          </G>
        );
      case 'chintuck':
        return (
          <G>
            <Circle cx={20} cy={17} r={8} fill={color} />
            <Path d="M20 25 L20 35 M10 38 Q20 33 30 38" {...body} />
            <Path d="M42 17 L32 17 M36 13 L32 17 L36 21" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </G>
        );
      case 'yraise':
        return (
          <G>
            {head(24, 15)}
            <Path d="M24 20 L24 33 M24 33 L20 43 M24 33 L28 43" {...body} />
            <Path d="M24 22 L13 7 M24 22 L35 7" {...body} />
            <Path d="M9 12 Q7 8 9 4 M39 12 Q41 8 39 4" {...cue} />
          </G>
        );
      default:
        return head(24, 24, 8);
    }
  })();

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {art}
    </Svg>
  );
}
