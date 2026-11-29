import type { TextStyle, ViewStyle } from 'react-native';

export const C = {
  bg: '#EFF4F8',
  panel: '#FFFFFF',
  panel2: '#E9F0F6',
  panel3: '#DCE5EE',
  line: '#D6E0EA',
  text: '#13222F',
  muted: '#5D7285',
  accent: '#0D9488',
  accentSoft: '#E2F6F3',
  accentInk: '#FFFFFF',
  coral: '#FF7A59',
  coralSoft: '#FFF0EB',
  good: '#16A34A',
  goodSoft: '#DCFCE7',
  bad: '#E11D48',
  badSoft: '#FFE4E6',
  warn: '#D97706',
  warnSoft: '#FEF3C7',
  scrim: 'rgba(15,23,42,0.78)',
} as const;

export const SHADOW: Record<'sm' | 'md' | 'lg' | 'accent', ViewStyle> = {
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 5,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  accent: {
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
};

export const scoreColor = (s: number | null | undefined): string =>
  s == null ? C.muted : s >= 85 ? C.good : s >= 70 ? C.warn : C.bad;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
