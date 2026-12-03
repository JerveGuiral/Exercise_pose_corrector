/**
 * Short reads for the Learn feed: practical, 1–3 minute articles written into the app (they work
 * offline). Each one ends with a "Try it" that starts a matching exercise or session, so reading
 * turns into doing. General wellness advice, not medical advice. Pure TypeScript, unit tested.
 */
import type { Focus } from './sessions';

export type Topic = 'posture' | 'desk' | 'training' | 'recovery' | 'habits';

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'tip'; text: string };

export type TryIt = { kind: 'exercise' | 'session'; id: string; label: string };

export type Article = {
  id: string;
  title: string;
  topic: Topic;
  minutes: number;
  /** MaterialCommunityIcons name. */
  icon: string;
  summary: string;
  body: Block[];
  tryIt: TryIt;
  /** Quiz goals this article helps with, to rank the feed. */
  goals: Focus[];
};

/** Topic labels and which colour family (theme CATEGORY key) to draw them in. */
export const TOPICS: ReadonlyArray<{ id: Topic; label: string; icon: string; tint: 'strength' | 'cardio' | 'core' | 'posture' }> = [
  { id: 'posture', label: 'Posture', icon: 'human-male-height', tint: 'posture' },
  { id: 'desk', label: 'Desk life', icon: 'laptop', tint: 'core' },
  { id: 'training', label: 'Training', icon: 'arm-flex-outline', tint: 'strength' },
  { id: 'recovery', label: 'Recovery', icon: 'sleep', tint: 'cardio' },
  { id: 'habits', label: 'Habits', icon: 'calendar-check-outline', tint: 'core' },
];

export const topicOf = (t: Topic) => TOPICS.find((x) => x.id === t) ?? TOPICS[0];

const p = (text: string): Block => ({ kind: 'p', text });
const h = (text: string): Block => ({ kind: 'h', text });
const list = (...items: string[]): Block => ({ kind: 'list', items });
const tip = (text: string): Block => ({ kind: 'tip', text });
const ex = (id: string, label: string): TryIt => ({ kind: 'exercise', id, label });
const ses = (id: string, label: string): TryIt => ({ kind: 'session', id, label });

export const ARTICLES: Article[] = [
  // ---------------------------------------------------------------- posture
  {
    id: 'tech-neck',
    title: 'Your head is heavier than you think',
    topic: 'posture',
    minutes: 2,
    icon: 'head-alert-outline',
    summary: 'Why looking down at a phone tires your neck, and a 30-second fix.',
    goals: ['posture', 'pain'],
    body: [
      p('An adult head weighs about as much as a bowling ball. When it sits right above your shoulders, your neck carries it easily. When it drifts forward, toward a phone or laptop, the muscles at the back of your neck have to work much harder to hold it up.'),
      p('Do that for hours a day and many people feel it as stiffness, tight shoulders or tension headaches. It is not dangerous, but it is uncomfortable, and it is one of the easiest things to improve.'),
      h('The fix: chin tucks'),
      list('Sit or stand tall and look straight ahead.', 'Gently glide your chin straight back, like making a double chin.', 'Hold for 2–3 seconds, then relax.', 'Repeat 8–10 times, a few times a day.'),
      tip('Raise your phone to eye level instead of dropping your head to it. Your neck will notice the difference by the end of the day.'),
    ],
    tryIt: ex('chintuck', 'Try chin tucks with Pip'),
  },
  {
    id: 'best-posture',
    title: 'There is no single perfect posture',
    topic: 'posture',
    minutes: 2,
    icon: 'human-male-height',
    summary: 'The best posture is your next posture. Here is what that means.',
    goals: ['posture', 'pain', 'mobility'],
    body: [
      p('You have probably been told to "sit up straight" your whole life. But holding any position for hours, even a "perfect" one, makes muscles tired and stiff. Bodies are built to move.'),
      p('Researchers and physiotherapists increasingly agree: what matters most is not finding one ideal position, but changing position often.'),
      h('What good posture looks like in practice'),
      list('Ears roughly over your shoulders, shoulders over your hips.', 'Feet flat, weight shared between both sides.', 'Relaxed shoulders, not pulled up toward your ears.', 'And most importantly: shift, stretch or stand up every 30–60 minutes.'),
      tip("Use Pip's posture check to learn what your own upright position feels like, then let your body move around it."),
    ],
    tryIt: ex('posture', 'Start a posture check'),
  },
  {
    id: 'rounded-shoulders',
    title: 'Rounded shoulders? Strengthen your back',
    topic: 'posture',
    minutes: 3,
    icon: 'human-handsup',
    summary: 'Stretching your chest helps, but strengthening your upper back helps more.',
    goals: ['posture', 'pain', 'strength'],
    body: [
      p('Typing, scrolling and driving all happen in front of you. Over time the muscles at the front of your chest get used to being short, and the muscles between your shoulder blades get less work. The result: shoulders that roll forward.'),
      p('Stretching the chest feels nice, but the change sticks better when you also strengthen the upper back muscles that pull your shoulders back and down.'),
      h('Three moves that help'),
      list('Y-raises: lift your arms into a Y overhead, thumbs up, squeezing your shoulder blades.', 'Shoulder shrugs and rolls to loosen the upper traps.', 'Push-ups or knee push-ups, done with good form, for balanced strength.'),
      tip('Two or three short sessions a week is enough to start feeling a difference within a few weeks.'),
    ],
    tryIt: ex('yraise', 'Try Y-raises'),
  },
  // ---------------------------------------------------------------- desk life
  {
    id: 'desk-setup',
    title: 'Set up your desk in 5 minutes',
    topic: 'desk',
    minutes: 3,
    icon: 'monitor',
    summary: 'Screen, chair and keyboard tweaks that take the strain off your neck and back.',
    goals: ['posture', 'pain'],
    body: [
      p('You do not need an expensive chair. A few quick adjustments make most desks far more comfortable.'),
      h('Quick checklist'),
      list(
        'Screen: top edge at or slightly below eye level, about an arm’s length away. On a laptop, raise it on books and use a separate keyboard if you can.',
        'Chair: feet flat on the floor (or on a box), knees about level with your hips.',
        'Back: sit all the way back so the chair supports you. A rolled towel behind your lower back works fine.',
        'Arms: elbows close to your sides, bent about 90°, wrists straight while typing.',
      ),
      tip('Even with a perfect setup, the biggest win is still getting up regularly. Try the 3-minute desk break session.'),
    ],
    tryIt: ses('s-desk', 'Start the desk break'),
  },
  {
    id: 'sitting-breaks',
    title: 'Sitting all day? Short breaks beat one long workout',
    topic: 'desk',
    minutes: 2,
    icon: 'seat-outline',
    summary: 'Why a few minutes of movement every hour matters, even if you exercise.',
    goals: ['posture', 'cardio', 'mobility'],
    body: [
      p('Studies link long, unbroken stretches of sitting with stiffness, lower energy and worse health markers, even in people who work out regularly. One gym session does not fully cancel out eight hours in a chair.'),
      p('The good news: breaking up sitting is easy. Standing up and moving for 2–3 minutes every 30–60 minutes helps your circulation, your back and your focus.'),
      h('Easy ideas'),
      list('Stand up for every phone call.', 'Refill your water glass (more water means more trips, too).', 'Do 10 squats or a short stretch between tasks.', "Use Pip's focus timer: it reminds you with built-in posture breaks."),
    ],
    tryIt: ses('s-study', 'Try a study break session'),
  },
  {
    id: 'phone-eye-level',
    title: 'The phone habit that saves your neck',
    topic: 'desk',
    minutes: 1,
    icon: 'cellphone',
    summary: 'One tiny change to how you hold your phone.',
    goals: ['posture', 'pain'],
    body: [
      p('Most of us look down at our phones for hours a day. Bending your head forward that much keeps your neck muscles working the whole time.'),
      list('Lift the phone toward eye level instead of lowering your head.', 'Rest your elbow on your other arm or on a table so it is not tiring.', 'Every few minutes, look up and far away for a few seconds to rest your eyes too.'),
      tip('Feeling tight already? A gentle neck stretch takes less than a minute.'),
    ],
    tryIt: ex('neckstretch', 'Do a neck stretch'),
  },
  {
    id: 'study-rhythm',
    title: 'Studying for hours? Use a rhythm',
    topic: 'desk',
    minutes: 2,
    icon: 'book-open-variant',
    summary: 'Work in focused blocks with movement breaks: better for your back and your brain.',
    goals: ['posture', 'cardio'],
    body: [
      p('Attention naturally drifts after a while. Instead of fighting it, many students work in blocks: 25 to 50 minutes of focus, then a 5 to 10 minute break.'),
      p('Make the break physical. Getting your blood moving clears your head better than scrolling, and it gives your back a rest from sitting.'),
      h('A good break'),
      list('Stand up and stretch your arms overhead.', 'A few squats or shoulder rolls.', 'Drink some water.', 'Then back to work, fresh.'),
    ],
    tryIt: ses('s-study', 'Start a study break'),
  },
  // ---------------------------------------------------------------- training
  {
    id: 'squat-depth',
    title: 'How deep should you squat?',
    topic: 'training',
    minutes: 2,
    icon: 'human-handsdown',
    summary: 'Thighs parallel is a great target, but your own comfortable range matters most.',
    goals: ['strength'],
    body: [
      p('Squatting to about "thighs parallel to the floor" works your legs and glutes through a big range of motion, which is why Pip uses it as the target.'),
      p('But everyone is built a little differently. Go as low as you can while keeping your heels down, your chest up and your knees in line with your toes.'),
      h('If you cannot get low yet'),
      list('Hold onto a door frame or table for balance.', 'Squat down to a chair and stand back up.', 'Turn your toes out slightly and widen your stance.', 'Depth usually improves within a few weeks of regular practice.'),
      tip('Knees going past your toes is normal and fine for most people. Knees caving inward is the thing to watch.'),
    ],
    tryIt: ex('squat', 'Do squats with Pip'),
  },
  {
    id: 'pushup-ladder',
    title: "Can't do a push-up yet? Climb the ladder",
    topic: 'training',
    minutes: 2,
    icon: 'stairs-up',
    summary: 'Start easier and work your way to full push-ups in a few weeks.',
    goals: ['strength', 'core'],
    body: [
      p('A full push-up lifts a lot of your body weight. If you cannot do one yet, that is completely normal. Start with an easier version you can do with good form.'),
      h('The ladder'),
      list('Wall push-ups: hands on a wall, body at an angle.', 'Table or bench push-ups: hands on something sturdy at hip height.', 'Knee push-ups: on the floor, knees down, body straight from head to knees.', 'Full push-ups.'),
      p('When you can do 3 sets of 10–12 clean reps of one step, move to the next one.'),
      tip('Keep your body in one straight line on every step. A sagging middle means the step is still too hard.'),
    ],
    tryIt: ex('kneepushup', 'Try knee push-ups'),
  },
  {
    id: 'form-first',
    title: 'Form first, then reps',
    topic: 'training',
    minutes: 2,
    icon: 'shield-check-outline',
    summary: 'Ten clean reps do more for you than twenty sloppy ones.',
    goals: ['strength', 'core', 'cardio'],
    body: [
      p('It is tempting to chase bigger numbers. But reps done with poor form mostly train the bad habit, and they shift the work to the wrong places, like your lower back instead of your legs.'),
      h('How to use Pip for this'),
      list('Watch your form score, not just your rep count.', 'If Pip flags the same mistake twice, slow down for the next few reps.', 'Only raise your targets when most reps are clean.'),
      tip("Pip's plan raises your targets automatically when your form is good, and holds them when it isn't."),
    ],
    tryIt: ses('s-full', 'Start a full-body session'),
  },
  {
    id: 'core-basics',
    title: 'A strong core is more than abs',
    topic: 'training',
    minutes: 2,
    icon: 'shield-half-full',
    summary: 'Your core keeps your spine steady. Planks train that better than crunches.',
    goals: ['core', 'posture'],
    body: [
      p('Your core is the whole ring of muscles around your middle: the front, the sides and the back. Its main job is to keep your spine steady while your arms and legs move.'),
      p('That is why exercises where you resist movement, like planks and side planks, are so useful. They train the core to do what it does all day.'),
      h('Plank tips'),
      list('Elbows under your shoulders.', 'Squeeze your glutes and brace like someone is about to poke your belly.', 'Straight line from head to heels, no sagging or piking.', 'Start with 20–30 seconds and build up.'),
    ],
    tryIt: ex('plank', 'Hold a plank'),
  },
  {
    id: 'warm-up',
    title: 'A 3-minute warm-up that actually helps',
    topic: 'training',
    minutes: 1,
    icon: 'fire',
    summary: 'Get warm, get moving, feel better in your first set.',
    goals: ['strength', 'cardio', 'mobility'],
    body: [
      p('A short warm-up raises your body temperature and loosens your joints, so your first reps feel smoother.'),
      list('1 minute of light cardio: marching, jumping jacks or high knees.', '1 minute of big movements: arm circles, hip circles, side bends.', '1 minute of easy versions of your workout: a few slow squats or wall push-ups.'),
      tip('Save long, still stretches for after your workout or for a separate session.'),
    ],
    tryIt: ses('s-wake', 'Start the wake-up session'),
  },
  // ---------------------------------------------------------------- recovery
  {
    id: 'soreness',
    title: 'Sore after training? What is normal',
    topic: 'recovery',
    minutes: 2,
    icon: 'bandage',
    summary: 'Muscle soreness a day or two later is common. Here is how to tell it from pain.',
    goals: ['strength', 'pain'],
    body: [
      p('Feeling sore 1 to 3 days after a new or harder workout is common. It usually peaks around day two and fades by itself. It does not mean you were injured, and it is not required for progress either.'),
      h('What helps'),
      list('Gentle movement: a walk or an easy session often feels better than resting completely.', 'Sleep and enough protein and water.', 'Building up slowly: soreness gets milder as your body adapts.'),
      h('When to get it checked'),
      p('Sharp or stabbing pain, swelling, pain in a joint rather than a muscle, or pain that lasts more than a week is worth checking with a doctor or physiotherapist.'),
    ],
    tryIt: ses('s-gentle', 'Try a gentle session'),
  },
  {
    id: 'sleep',
    title: 'Sleep: the free performance booster',
    topic: 'recovery',
    minutes: 2,
    icon: 'sleep',
    summary: 'Your body gets stronger while you rest. Here is how to sleep a little better.',
    goals: ['strength', 'cardio', 'pain'],
    body: [
      p('Training is the signal; rest is when your body actually adapts. Most adults need about 7 to 9 hours of sleep a night.'),
      h('Small things that help'),
      list('Keep a similar bedtime and wake time, even on weekends.', 'Dim screens and bright lights in the last hour before bed.', 'A few minutes of gentle stretching can help you wind down.', 'Avoid hard workouts right before bed if they keep you awake.'),
    ],
    tryIt: ses('s-evening', 'Do the evening wind-down'),
  },
  {
    id: 'stretching',
    title: 'Stretching: when and how',
    topic: 'recovery',
    minutes: 2,
    icon: 'yoga',
    summary: 'Moving stretches before, longer holds after. And never force it.',
    goals: ['mobility', 'pain'],
    body: [
      p('Stretching helps you feel loose and can improve your range of motion over time. Timing matters a little.'),
      list('Before training: moving stretches like arm circles, leg swings and side bends.', 'After training or in the evening: slower holds of 20–30 seconds.', 'Breathe out as you ease into a stretch.', 'Mild pulling is fine. Sharp pain means back off.'),
      tip('Consistency beats intensity: a few minutes most days does more than one long session a week.'),
    ],
    tryIt: ex('sidebend', 'Try side bends'),
  },
  // ---------------------------------------------------------------- habits
  {
    id: 'tiny-habits',
    title: "Start so small you can't say no",
    topic: 'habits',
    minutes: 2,
    icon: 'sprout-outline',
    summary: 'Two minutes a day builds the habit. You can grow it later.',
    goals: ['posture', 'strength', 'core', 'cardio', 'mobility', 'pain'],
    body: [
      p('Big plans often fail because they need a lot of willpower on a busy day. Tiny habits are different: they are so easy that you do them even on a bad day.'),
      h('How to start'),
      list('Pick one short session, like the neck & shoulder relief routine.', 'Attach it to something you already do: after brushing your teeth, after lunch, or before opening social media.', 'Celebrate doing it, even if it was small.'),
      p('Once it feels automatic, add a little more. The habit matters more than the size.'),
    ],
    tryIt: ses('s-neck', 'Start neck & shoulder relief'),
  },
  {
    id: 'never-miss-twice',
    title: "Missed a day? Just don't miss twice",
    topic: 'habits',
    minutes: 1,
    icon: 'calendar-refresh-outline',
    summary: 'One missed day is normal. Two in a row is how habits fade.',
    goals: ['posture', 'strength', 'core', 'cardio', 'mobility', 'pain'],
    body: [
      p('Everyone misses a day sometimes: you get sick, travel or just run out of time. That is fine. What matters is getting back the next day.'),
      list('On a busy day, do the smallest version: one exercise, one set.', "Pip's streak freeze covers one missed day per week, so a single slip doesn't erase your progress.", 'Look at your week, not your day. Three or four active days is a great week.'),
    ],
    tryIt: ses('s-gentle', 'Do a quick, easy session'),
  },
  {
    id: 'progress-photos',
    title: 'Track progress beyond the mirror',
    topic: 'habits',
    minutes: 2,
    icon: 'chart-line',
    summary: 'Posture scores, clean reps and how you feel: progress you can actually see.',
    goals: ['posture', 'strength', 'core'],
    body: [
      p('Changes in posture and strength are slow and hard to notice day to day. Measuring them keeps you motivated.'),
      h('What to track'),
      list('Your posture scan score every week or two.', 'Clean reps and form score, not only total reps.', 'How you feel: less stiffness at the end of the day counts as progress too.'),
      tip('Try a posture scan now and again in two weeks, then compare them side by side.'),
    ],
    tryIt: ex('posture', 'Start a posture check'),
  },
];

export const articleById = (id: string): Article | undefined => ARTICLES.find((a) => a.id === id);

/** Today's featured read: rotates daily, preferring articles that match your goals. */
export function featuredArticle(now: Date = new Date(), goals: Focus[] = []): Article {
  const pool = goals.length ? ARTICLES.filter((a) => a.goals.some((g) => goals.includes(g))) : ARTICLES;
  const list = pool.length ? pool : ARTICLES;
  const day = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 864e5);
  return list[((day % list.length) + list.length) % list.length];
}

/**
 * The feed: unread first, then articles that match your main goals, keeping the original order
 * otherwise (it mixes topics). Read articles go to the end.
 */
export function articlesFor(goals: Focus[], read: string[], exclude?: string): Article[] {
  const score = (a: Article) => {
    const g = goals.findIndex((x) => a.goals.includes(x));
    return (read.includes(a.id) ? 100 : 0) + (g < 0 ? 10 : g);
  };
  return ARTICLES.filter((a) => a.id !== exclude)
    .map((a, i) => ({ a, i, s: score(a) }))
    .sort((x, y) => x.s - y.s || x.i - y.i)
    .map((x) => x.a);
}
