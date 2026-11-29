import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/**
 * Clean vector silhouettes depicting each exercise's actual movement or pose,
 * so every exercise tile and session row shows an unmistakable visual cue.
 */
export function ExerciseIcon({ id, size = 24, color = '#0D9488' }: { id: string; size?: number; color?: string }) {
  const s = 2.3;
  const common = { stroke: color, strokeWidth: s, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

  switch (id) {
    case 'squat':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="12" cy="5.5" r="2.3" fill={color} />
          <Path d="M12 8.5 L9.5 15 L16 15.5 L15 22.5" {...common} />
          <Path d="M11 10 L18.5 11.5" {...common} />
          <Line x1="6" y1="24" x2="22" y2="24" stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.4} />
        </Svg>
      );

    case 'pushup':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="21.5" cy="9.5" r="2.1" fill={color} />
          <Path d="M5 19.5 L19 11.5" {...common} />
          <Path d="M18.5 12.5 L20 20.5" {...common} />
          <Line x1="3.5" y1="21.5" x2="24.5" y2="21.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" opacity={0.45} />
        </Svg>
      );

    case 'lunge':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="13.5" cy="5" r="2.2" fill={color} />
          <Path d="M13.5 8 L13.5 14.5" {...common} />
          <Path d="M13.5 14.5 L19 15 L19 22.5" {...common} />
          <Path d="M13.5 14.5 L8.5 20.5 L5.5 22.5" {...common} />
          <Path d="M13.5 10.5 L17.5 12" {...common} />
          <Line x1="4" y1="24" x2="24" y2="24" stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.4} />
        </Svg>
      );

    case 'curl':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="10.5" cy="5.5" r="2.2" fill={color} />
          <Path d="M10.5 8.5 L10.5 22" {...common} />
          <Path d="M10.5 10.5 L11.5 16.5 L17.5 11.5" {...common} />
          <Line x1="15.8" y1="9.2" x2="19.8" y2="13.2" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Circle cx="15.6" cy="9" r="1.7" fill={color} />
          <Circle cx="20" cy="13.4" r="1.7" fill={color} />
        </Svg>
      );

    case 'press':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="14" cy="11" r="2.1" fill={color} />
          <Path d="M14 14 L14 23" {...common} />
          <Path d="M9.5 7 L9.5 12.5 L14 14.5 L18.5 12.5 L18.5 7" {...common} />
          <Line x1="5.5" y1="6.5" x2="22.5" y2="6.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          <Rect x="4.5" y="4.5" width="2.2" height="4" rx="1" fill={color} />
          <Rect x="21.3" y="4.5" width="2.2" height="4" rx="1" fill={color} />
        </Svg>
      );

    case 'jack':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="14" cy="5.5" r="2.2" fill={color} />
          <Path d="M14 8.5 L14 16.5" {...common} />
          <Path d="M8 6.5 L14 10.5 L20 6.5" {...common} />
          <Path d="M9 23.5 L14 16.5 L19 23.5" {...common} />
        </Svg>
      );

    case 'plank':
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="22" cy="13.5" r="2.1" fill={color} />
          <Path d="M5 18.5 L19.5 15" {...common} />
          <Path d="M19 15.5 L18.5 19.5 L21.5 19.5" {...common} />
          <Line x1="3.5" y1="21.2" x2="24.5" y2="21.2" stroke={color} strokeWidth={1.7} strokeLinecap="round" opacity={0.45} />
        </Svg>
      );

    case 'posture':
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Circle cx="14" cy="5.5" r="2.2" fill={color} />
          <Path d="M14 8.5 L14 17.5 L19.5 17.5 L19.5 23" {...common} />
          <Path d="M14 11 L18 14" {...common} />
          <Path d="M9.5 13 L9.5 20.5 L16 20.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.45} />
          <Line x1="7.5" y1="5" x2="7.5" y2="10" stroke={color} strokeWidth={1.5} strokeLinecap="round" opacity={0.4} />
        </Svg>
      );
  }
}
