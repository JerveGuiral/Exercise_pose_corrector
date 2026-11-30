import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_REMINDERS, POSTURE_INTERVALS, planRecurring, planStreakSaver, postureSlots } from '../src/core/reminderPlan';

const at = (h: number, m = 0) => new Date(2026, 10, 18, h, m).getTime();

describe('reminder planning', () => {
  it('schedules nothing recurring by default', () => {
    assert.deepEqual(planRecurring(DEFAULT_REMINDERS), []);
  });

  it('plans hourly posture nudges inside work hours on weekdays only', () => {
    const slots = postureSlots({ ...DEFAULT_REMINDERS, posture: true });
    assert.deepEqual(slots, [600, 660, 720, 780, 840, 900, 960]); // 10:00 … 16:00
    const plan = planRecurring({ ...DEFAULT_REMINDERS, posture: true });
    assert.equal(plan.length, slots.length * 5);
    assert.ok(plan.every((p) => p.trigger.kind === 'weekly' && p.trigger.weekday >= 2 && p.trigger.weekday <= 6));
    assert.equal(new Set(plan.map((p) => p.id)).size, plan.length);
  });

  it('stays under the iOS 64 pending-notification limit for every interval', () => {
    for (const every of POSTURE_INTERVALS) {
      const plan = planRecurring({ ...DEFAULT_REMINDERS, daily: true, posture: true, postureEveryMin: every, postureStartHour: 7, postureEndHour: 19 });
      assert.ok(plan.length + 1 <= 64, `${every} min → ${plan.length}`);
    }
  });

  it('plans the daily reminder at the chosen time', () => {
    const [d] = planRecurring({ ...DEFAULT_REMINDERS, daily: true, dailyHour: 7, dailyMinute: 30 });
    assert.deepEqual(d.trigger, { kind: 'daily', hour: 7, minute: 30 });
  });
});

describe('streak saver', () => {
  it('is skipped with no streak', () => {
    assert.equal(planStreakSaver(DEFAULT_REMINDERS, 0, false, at(10)), null);
  });

  it('fires tonight when today is not done yet', () => {
    const n = planStreakSaver(DEFAULT_REMINDERS, 4, false, at(10));
    assert.deepEqual(n?.trigger, { kind: 'date', at: at(20) });
    assert.match(n!.title, /4-day/);
  });

  it('moves to tomorrow evening once today is done', () => {
    const n = planStreakSaver(DEFAULT_REMINDERS, 4, true, at(10));
    assert.deepEqual(n?.trigger, { kind: 'date', at: new Date(2026, 10, 19, 20).getTime() });
    assert.match(n!.title, /5-day/);
  });

  it('moves to tomorrow when it is already past 8 pm', () => {
    const n = planStreakSaver(DEFAULT_REMINDERS, 2, false, at(21));
    assert.deepEqual(n?.trigger, { kind: 'date', at: new Date(2026, 10, 19, 20).getTime() });
  });
});
