import type { TextStyle, ViewStyle } from 'react-native';

/**
 * "Berry & mint" palettes. Every text colour meets WCAG AA (4.5:1+) on the backgrounds it is
 * used on, in both light and dark (checked with a contrast script during development).
 */
const LIGHT = {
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
  /** Violet for text and icons on surfaces (buttons use accent + accentInk). */
  link: '#6044EA',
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
  /** XP / levels: gold fill, xpOn = text on gold, xpInk = text on the soft gold tint. */
  xp: '#FFB020',
  xpOn: '#4A2E00',
  xpInk: '#6B4200',
  xpSoft: '#FFF5DB',
  /** Today's Pip card gradient. */
  pipFrom: '#ECE5FF',
  pipTo: '#FFE1EF',
};

export type Palette = { [K in keyof typeof LIGHT]: string };

const DARK: Palette = {
  bg: '#13111D',
  panel: '#1D1A2C',
  panel2: '#27233B',
  panel3: '#38334F',
  line: '#322D47',
  text: '#F2EFFF',
  muted: '#B4AFD1',
  accent: '#6F57F2',
  accentDeep: '#4B32C9',
  accentSoft: '#2B2550',
  accentInk: '#FFFFFF',
  link: '#A897FF',
  coral: '#FF8A8A',
  coralSoft: '#3A2026',
  good: '#4ADE80',
  goodSoft: '#173626',
  bad: '#FF6B81',
  badSoft: '#3D1A24',
  warn: '#FBBF24',
  warnSoft: '#3A2E12',
  sky: '#7DB8FF',
  gold: '#F59E0B',
  silver: '#94A3B8',
  bronze: '#D9893A',
  scrim: 'rgba(0,0,0,0.62)',
  backdrop: 'rgba(0,0,0,0.6)',
  badInk: '#FFB3C0',
  ink: '#0B0A12',
  live: '#4ADE80',
  liveWarn: '#FBBF24',
  liveAccent: '#2DD4BF',
  liveAccentSoft: '#5EEAD4',
  onDark: '#F8FAFC',
  onDarkMuted: 'rgba(255,255,255,0.82)',
  glassLine: 'rgba(255,255,255,0.16)',
  mint: '#143A32',
  mintInk: '#6EE7C8',
  peach: '#3A2418',
  peachInk: '#FFB48A',
  lilac: '#2B2550',
  lilacInk: '#C9BBFF',
  lemon: '#3A3110',
  lemonInk: '#FDE68A',
  skySoft: '#162A45',
  skyInk: '#93C5FD',
  pink: '#3A1A2B',
  pinkInk: '#F9A8D4',
  xp: '#FFB020',
  xpOn: '#3A2400',
  xpInk: '#FFD27A',
  xpSoft: '#3A2E12',
  pipFrom: '#2A2448',
  pipTo: '#3A2038',
};

/** The live palette. Read it at render time (or inside `themed`) so a theme switch takes effect. */
export const C: Palette = { ...LIGHT };

export const PALETTES = { light: LIGHT, dark: DARK };

/**
 * Colour means something: one colour per exercise category, used the same way everywhere
 * (solid = icon badge, bg = soft tint, ink = readable text on the tint, AA contrast).
 */
export type Category = 'strength' | 'cardio' | 'core' | 'posture';
/** grad = the two stops of the tile gradient (white text and icons sit on it, AA at 18px bold). */
type CategoryStyle = { label: string; solid: string; bg: string; ink: string; icon: string; grad: [string, string]; glow: string };

const CATEGORY_LIGHT: Record<Category, CategoryStyle> = {
  strength: { label: 'Strength', solid: '#6044EA', bg: '#EEE9FF', ink: '#4B32C9', icon: 'arm-flex', grad: ['#7C5CFF', '#5634E0'], glow: '#C9BBFF' },
  cardio: { label: 'Cardio', solid: '#E5484D', bg: '#FFE8E9', ink: '#A51D24', icon: 'heart-pulse', grad: ['#EE4A62', '#B8243F'], glow: '#FFC2C8' },
  core: { label: 'Core', solid: '#D97706', bg: '#FFF1D6', ink: '#7A4600', icon: 'shield-half-full', grad: ['#D07000', '#9E4A00'], glow: '#FFE0A3' },
  posture: { label: 'Posture', solid: '#0E9F8A', bg: '#DBF6F0', ink: '#0A6457', icon: 'human-handsup', grad: ['#0E9A82', '#08665A'], glow: '#B5F2E5' },
};
const CATEGORY_DARK: Record<Category, CategoryStyle> = {
  strength: { label: 'Strength', solid: '#6F57F2', bg: '#2B2550', ink: '#C9BBFF', icon: 'arm-flex', grad: ['#7A60F5', '#4527B8'], glow: '#9B87FF' },
  cardio: { label: 'Cardio', solid: '#E5484D', bg: '#3D1A1F', ink: '#FCA5A5', icon: 'heart-pulse', grad: ['#E8505E', '#A8203A'], glow: '#FF8A95' },
  core: { label: 'Core', solid: '#C26A06', bg: '#3A2A10', ink: '#FCD34D', icon: 'shield-half-full', grad: ['#C26A06', '#8A4200'], glow: '#FFC861' },
  posture: { label: 'Posture', solid: '#0E8C7A', bg: '#123A33', ink: '#5EEAD4', icon: 'human-handsup', grad: ['#0E9A82', '#075A50'], glow: '#5EEAD4' },
};

export const CATEGORY: Record<Category, CategoryStyle> = {
  strength: { ...CATEGORY_LIGHT.strength, grad: [...CATEGORY_LIGHT.strength.grad] },
  cardio: { ...CATEGORY_LIGHT.cardio, grad: [...CATEGORY_LIGHT.cardio.grad] },
  core: { ...CATEGORY_LIGHT.core, grad: [...CATEGORY_LIGHT.core.grad] },
  posture: { ...CATEGORY_LIGHT.posture, grad: [...CATEGORY_LIGHT.posture.grad] },
};

// ---------------------------------------------------------------- theme switching

export type ThemeMode = 'light' | 'dark';
let mode: ThemeMode = 'light';
let version = 0;

/** Switches the live palette. Re-render the app afterwards (the root keys on `themeVersion()`). */
export function applyTheme(next: ThemeMode): boolean {
  if (next === mode) return false;
  mode = next;
  version++;
  Object.assign(C, next === 'dark' ? DARK : LIGHT);
  const cats = next === 'dark' ? CATEGORY_DARK : CATEGORY_LIGHT;
  for (const k of Object.keys(cats) as Category[]) Object.assign(CATEGORY[k], cats[k]);
  return true;
}
export const themeMode = (): ThemeMode => mode;
export const themeVersion = (): number => version;

/**
 * Styles that follow the theme: `const s = themed(() => StyleSheet.create({...}))`.
 * Builds lazily and rebuilds after a theme switch; reading `s.card` always gets current colours.
 */
export function themed<T extends object>(factory: () => T): T {
  let built: T | null = null;
  let builtFor = -1;
  const current = () => {
    if (!built || builtFor !== version) {
      built = factory();
      builtFor = version;
    }
    return built;
  };
  return new Proxy({} as T, {
    get: (_t, prop) => (current() as Record<string | symbol, unknown>)[prop],
    has: (_t, prop) => prop in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_t, prop) => Object.getOwnPropertyDescriptor(current(), prop),
  });
}

// ---------------------------------------------------------------- reduced motion

let reducedMotion = false;
/** True when the user (or the phone's accessibility setting) asked for less motion. */
export const prefersReducedMotion = (): boolean => reducedMotion;
export function setReducedMotion(v: boolean): void {
  reducedMotion = v;
}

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
  sumosquat: 'strength',
  kneepushup: 'strength',
  sidelunge: 'strength',
  dip: 'strength',
  wallsit: 'strength',
  highknees: 'cardio',
  climber: 'cardio',
  sideplank: 'core',
  bridge: 'core',
  neckstretch: 'posture',
  shrug: 'posture',
  sidebend: 'posture',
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

/** Type scale (follows the theme). */
export const T: Record<'display' | 'title' | 'headline' | 'body' | 'label' | 'caption', TextStyle> = themed(() => ({
  display: { fontSize: 30, lineHeight: 38, fontWeight: '900', color: C.text, letterSpacing: -0.3 },
  title: { fontSize: 23, lineHeight: 30, fontWeight: '900', color: C.text },
  headline: { fontSize: 17, lineHeight: 23, fontWeight: '800', color: C.text },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: C.text },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: C.muted },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: C.muted, letterSpacing: 0.6 },
}));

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
