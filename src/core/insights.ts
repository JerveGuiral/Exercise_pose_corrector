/**
 * Helpful, exercise-linked information for the Today screen: a tip of the day and how evenly
 * you've trained your body this week. Pure TypeScript, unit tested.
 */
import { EXERCISES, type Stress } from './exercises';
import type { SessionRecord } from './models';

export type Tip = { id: string; icon: string; title: string; text: string; exerciseId: string };

/** Short, practical and tied to a move you can try right away. */
export const TIPS: Tip[] = [
  { id: 'head-weight', icon: 'head-alert-outline', title: 'Your head is heavy', text: 'Every inch your head drifts forward adds load on your neck. Chin tucks train it back over your shoulders.', exerciseId: 'chintuck' },
  { id: '20-20-20', icon: 'eye-outline', title: 'The 20-20-20 rule', text: 'Every 20 minutes, look at something 20 feet away for 20 seconds. Pair it with a shoulder roll to reset your posture.', exerciseId: 'shrug' },
  { id: 'screen-height', icon: 'monitor', title: 'Raise your screen', text: 'The top of your screen should be at eye level. A laptop on a stack of books does wonders for your neck.', exerciseId: 'posture' },
  { id: 'glutes', icon: 'seat-outline', title: 'Sitting switches off your glutes', text: 'Hours of sitting make your glutes lazy, and your lower back picks up the slack. Bridges wake them up.', exerciseId: 'bridge' },
  { id: 'move-30', icon: 'timer-sand', title: 'Move every 30 minutes', text: 'Short breaks beat one long workout for undoing desk stiffness. Even 1 minute of movement helps.', exerciseId: 'sidebend' },
  { id: 'squat-heels', icon: 'shoe-print', title: 'Squat through your heels', text: 'Keep your weight on your heels and your chest proud. If your heels lift, don’t go as deep for now.', exerciseId: 'squat' },
  { id: 'form-first', icon: 'shield-check-outline', title: 'Form before reps', text: '8 clean reps build more strength than 15 sloppy ones, and they’re much kinder to your joints.', exerciseId: 'kneepushup' },
  { id: 'breathe-plank', icon: 'weather-windy', title: 'Breathe in your plank', text: 'Holding your breath makes holds harder. Breathe slowly through your nose and keep your belly tight.', exerciseId: 'plank' },
  { id: 'upper-back', icon: 'human-handsup', title: 'Strong upper back, better posture', text: 'Rounded shoulders come from a tight chest and a weak upper back. Y raises fix the weak part.', exerciseId: 'yraise' },
  { id: 'phone-neck', icon: 'cellphone', title: 'Text neck', text: 'Looking down at your phone bends your neck forward. Lift the phone to eye level when you can.', exerciseId: 'neckstretch' },
  { id: 'warmup', icon: 'fire', title: 'Warm up first', text: 'A minute of jumping jacks or high knees raises your heart rate and gets your joints ready to move.', exerciseId: 'jack' },
  { id: 'knees-out', icon: 'arrow-expand-horizontal', title: 'Knees out, not in', text: 'In squats and lunges, keep your knees in line with your toes. Caving knees are a common cause of pain.', exerciseId: 'sumosquat' },
  { id: 'consistency', icon: 'calendar-check', title: 'Consistency wins', text: 'Three short sessions a week beat one long one. Your streak is your best friend.', exerciseId: 'squat' },
  { id: 'side-core', icon: 'shield-half-full', title: 'Don’t forget your sides', text: 'Your obliques keep your spine steady when you twist and carry things. Side planks train them.', exerciseId: 'sideplank' },
  { id: 'sleep', icon: 'weather-night', title: 'Recovery is training', text: 'Muscles get stronger while you rest. Sleep 7 to 9 hours and take a day off when you’re sore.', exerciseId: 'neckstretch' },
  { id: 'hydrate', icon: 'cup-water', title: 'Drink some water', text: 'Even mild dehydration makes you feel tired and stiff. Keep a bottle at your desk.', exerciseId: 'highknees' },
  { id: 'wall-sit', icon: 'wall', title: 'Strong legs, happy knees', text: 'Strong thighs support your knees. Wall sits build them without any jumping.', exerciseId: 'wallsit' },
  { id: 'camera-angle', icon: 'camera-outline', title: 'Camera at a slight angle', text: 'For side-on moves, turn about 30° toward the camera. I can see both sides of your body better.', exerciseId: 'squat' },
  { id: 'slow-down', icon: 'tortoise', title: 'Slow the way down', text: 'Lowering slowly (2 to 3 seconds) makes every rep count double and protects your joints.', exerciseId: 'dip' },
  { id: 'cardio-brain', icon: 'brain', title: 'Cardio boosts focus', text: 'A few minutes of cardio improves attention for the next hour. Try it before studying.', exerciseId: 'climber' },
  { id: 'shoulders-down', icon: 'arrow-down-bold-circle-outline', title: 'Shoulders away from ears', text: 'Stress makes us shrug without noticing. Lift your shoulders up, then let them drop all the way.', exerciseId: 'shrug' },
];

/** Same tip all day, a new one tomorrow. */
export function tipOfDay(now: Date = new Date()): Tip {
  const day = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 864e5);
  return TIPS[((day % TIPS.length) + TIPS.length) % TIPS.length];
}

// ---------------------------------------------------------------- body balance

export type Group = 'legs' | 'core' | 'upper' | 'back' | 'neck' | 'heart';

export const GROUPS: ReadonlyArray<{ id: Group; label: string; icon: string }> = [
  { id: 'legs', label: 'Legs & glutes', icon: 'human-handsdown' },
  { id: 'core', label: 'Core', icon: 'shield-half-full' },
  { id: 'upper', label: 'Chest & arms', icon: 'arm-flex' },
  { id: 'back', label: 'Upper back', icon: 'human-handsup' },
  { id: 'neck', label: 'Neck', icon: 'head-outline' },
  { id: 'heart', label: 'Cardio', icon: 'heart-pulse' },
];

/** Which areas each exercise trains. */
export const EXERCISE_GROUPS: Record<string, Group[]> = {
  squat: ['legs'],
  sumosquat: ['legs'],
  lunge: ['legs'],
  sidelunge: ['legs'],
  wallsit: ['legs'],
  bridge: ['legs', 'core'],
  pushup: ['upper', 'core'],
  kneepushup: ['upper'],
  curl: ['upper'],
  press: ['upper', 'back'],
  dip: ['upper'],
  plank: ['core'],
  sideplank: ['core'],
  climber: ['heart', 'core'],
  jack: ['heart', 'legs'],
  highknees: ['heart', 'legs'],
  yraise: ['back'],
  shrug: ['back', 'neck'],
  sidebend: ['core', 'back'],
  posture: ['neck', 'back'],
  chintuck: ['neck'],
  neckstretch: ['neck'],
};

const startOfWeek = (now: Date) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.getTime();
};

/** Sessions per body area since Monday. */
export function weekBalance(history: SessionRecord[], now: Date = new Date()): Record<Group, number> {
  const from = startOfWeek(now);
  const out = { legs: 0, core: 0, upper: 0, back: 0, neck: 0, heart: 0 } as Record<Group, number>;
  for (const r of history) {
    if (new Date(r.date).getTime() < from) continue;
    for (const g of EXERCISE_GROUPS[r.exerciseId] ?? []) out[g]++;
  }
  return out;
}

/**
 * The area that needs attention most (among the ones that matter to this person) and a move
 * for it that is safe for their joints and not too hard.
 */
export function nextFocus(
  balance: Record<Group, number>,
  opts: { groups?: Group[]; avoid?: Stress[]; level?: number } = {},
): { group: Group; exerciseId: string } {
  const order = opts.groups?.length ? opts.groups : GROUPS.map((g) => g.id);
  const group = [...order].sort((a, b) => balance[a] - balance[b] || order.indexOf(a) - order.indexOf(b))[0];
  const avoid = opts.avoid ?? [];
  const level = opts.level ?? 2;
  const pick =
    EXERCISES.find(
      (e) => (EXERCISE_GROUPS[e.id] ?? []).includes(group) && !(e.stress ?? []).some((s) => avoid.includes(s)) && (e.level ?? 1) <= level && e.kind !== 'monitor',
    ) ?? EXERCISES.find((e) => (EXERCISE_GROUPS[e.id] ?? []).includes(group))!;
  return { group, exerciseId: pick.id };
}

/** Body areas that matter for each quiz goal. */
export const GOAL_GROUPS: Record<string, Group[]> = {
  posture: ['back', 'neck', 'core'],
  pain: ['neck', 'back'],
  strength: ['legs', 'upper', 'core'],
  core: ['core', 'legs'],
  cardio: ['heart', 'legs'],
  mobility: ['back', 'core', 'legs'],
};
