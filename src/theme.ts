import type { TextStyle, ViewStyle } from 'react-native';

/**
 * "Berry & mint" palette. Text colours meet WCAG AA (4.5:1+) on their backgrounds:
 * text 15.8:1 and muted 5.4:1 on white; white on accent 5.6:1.
 */
export const C = {
  bg: '#F6F4FF',
  panel: '#FFFFFF',
  panel2: '#F1EEFC',
  panel3: '#E2DDF6',
  line: '#E8E4F7',
  text: '#1E1B3A',
  muted: '#625E85',
  accent: '#6044EA',
  accentDeep: '#4B32C9',
  accentSoft: '#EEE9FF',
  accentInk: '#FFFFFF',
  coral: '#FF6B6B',
  coralSoft: '#FFECEC',
  good: '#16A34A',
  goodSoft: '#DCFCE7',
  bad: '#E11D48',
  badSoft: '#FFE4E6',
  warn: '#D97706',
  warnSoft: '#FEF3C7',
  sky: '#60A5FA',
  gold: '#F59E0B',
  silver: '#94A3B8',
  bronze: '#B45309',
  scrim: 'rgba(15,23,42,0.78)',
  backdrop: 'rgba(15,23,42,0.48)',
  badInk: '#9F1239',
  /** Dark-camera palette (used on top of the live camera feed). */
  ink: '#0F172A',
  live: '#4ADE80',
  liveWarn: '#FBBF24',
  liveAccent: '#2DD4BF',
  liveAccentSoft: '#5EEAD4',
  onDark: '#F8FAFC',
  onDarkMuted: 'rgba(255,255,255,0.82)',
  glassLine: 'rgba(255,255,255,0.16)',
  /** Cute pastel set: soft fill + readable ink for text/icons on it. */
  mint: '#D8F6EE',
  mintInk: '#0F766E',
  peach: '#FFE6DA',
  peachInk: '#A8380A',
  lilac: '#ECE6FF',
  lilacInk: '#6D28D9',
  lemon: '#FFF3C4',
  lemonInk: '#855000',
  skySoft: '#DCEEFF',
  skyInk: '#1D4ED8',
  pink: '#FFE3EE',
  pinkInk: '#BE185D',
  /** XP / levels: gold, with dark ink for readable text on it. */
  xp: '#FFB020',
  xpInk: '#6B4200',
  xpSoft: '#FFF5DB',
} as const;

/**
 * Colour means something: one colour per exercise category, used the same way everywhere
 * (solid = icon badge, bg = soft tint, ink = readable text on the tint, AA contrast).
 */
export type Category = 'strength' | 'cardio' | 'core' | 'posture';

export const CATEGORY: Record<Category, { label: string; solid: string; bg: string; ink: string; icon: string }> = {
  strength: { label: 'Strength', solid: '#6044EA', bg: '#EEE9FF', ink: '#4B32C9', icon: 'arm-flex' },
  cardio: { label: 'Cardio', solid: '#E5484D', bg: '#FFE8E9', ink: '#A51D24', icon: 'heart-pulse' },
  core: { label: 'Core', solid: '#D97706', bg: '#FFF1D6', ink: '#7A4600', icon: 'shield-half-full' },
  posture: { label: 'Posture', solid: '#0E9F8A', bg: '#DBF6F0', ink: '#0A6457', icon: 'human-handsup' },
};

export const EXERCISE_CATEGORY: Record<string, Category> = {
  squat: 'strength',
  pushup: 'strength',
  lunge: 'strength',
  curl: 'strength',
  press: 'strength',
  jack: 'cardio',
  plank: 'core',
  posture: 'posture',
  chintuck: 'posture',
  yraise: 'posture',
};

export const categoryOf = (exerciseId: string): Category => EXERCISE_CATEGORY[exerciseId] ?? 'strength';
/** The category colours for an exercise. */
export const tintFor = (exerciseId: string) => CATEGORY[categoryOf(exerciseId)];

/** Nunito: rounded, friendly and very readable. Custom fonts need one family per weight on Android. */
export const FONT = {
  regular: 'Nunito_400Regular',
  medium: 'Nunito_500Medium',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extrabold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;

export function fontFor(weight: TextStyle['fontWeight'] | undefined): string {
  switch (String(weight ?? '400')) {
    case '900':
      return FONT.black;
    case '800':
    case 'bold':
      return weight === 'bold' ? FONT.bold : FONT.extrabold;
    case '700':
      return FONT.bold;
    case '600':
      return FONT.semibold;
    case '500':
      return FONT.medium;
    default:
      return FONT.regular;
  }
}

/** Spacing scale (4-pt grid). */
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

/** Corner radii. */
export const R = { sm: 10, md: 14, lg: 18, xl: 24, xxl: 30, pill: 999 } as const;

/** Type scale. */
export const T: Record<'display' | 'title' | 'headline' | 'body' | 'label' | 'caption', TextStyle> = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '900', color: '#1E1B3A', letterSpacing: -0.3 },
  title: { fontSize: 23, lineHeight: 30, fontWeight: '900', color: '#1E1B3A' },
  headline: { fontSize: 17, lineHeight: 23, fontWeight: '800', color: '#1E1B3A' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: '#1E1B3A' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#625E85' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: '#625E85', letterSpacing: 0.6 },
};

/** Minimum touch target (Android/iOS guidelines). */
export const TOUCH = 48;

export const SHADOW: Record<'sm' | 'md' | 'lg' | 'accent', ViewStyle> = {
  sm: {
    shadowColor: '#4B3F99',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  md: {
    shadowColor: '#4B3F99',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  accent: {
    shadowColor: '#6044EA',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
};

export const scoreColor = (s: number | null | undefined): string =>
  s == null ? C.muted : s >= 85 ? C.good : s >= 70 ? C.warn : C.bad;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
