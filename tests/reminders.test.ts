import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_REMINDERS, POSTURE_INTERVALS, daysLabel, planRecurring, planStreakSaver, postureDays, postureSlots } from '../src/core/reminderPlan';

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

  it('can nudge on any days, including weekends, and opens a spot-check', () => {
    const plan = planRecurring({ ...DEFAULT_REMINDERS, posture: true, postureDays: [1, 7] });
    assert.ok(plan.length > 0);
    assert.deepEqual([...new Set(plan.map((p) => (p.trigger as { weekday: number }).weekday))], [1, 7]);
    assert.ok(plan.every((p) => p.spot === true && p.exerciseId === 'posture'));
  });

  it('stays under the iOS limit even every day of the week from early to late', () => {
    for (const every of POSTURE_INTERVALS) {
      const plan = planRecurring({ ...DEFAULT_REMINDERS, daily: true, posture: true, postureEveryMin: every, postureStartHour: 6, postureEndHour: 23, postureDays: [1, 2, 3, 4, 5, 6, 7] });
      assert.ok(plan.length + 1 <= 64, `${every} min → ${plan.length}`);
    }
  });

  it('cleans up the chosen days and names them', () => {
    assert.deepEqual(postureDays(DEFAULT_REMINDERS), [2, 3, 4, 5, 6]);
    assert.deepEqual(postureDays({ ...DEFAULT_REMINDERS, postureDays: [7, 7, 9, 1] }), [1, 7]);
    assert.deepEqual(postureDays({ ...DEFAULT_REMINDERS, postureDays: [] }), [2, 3, 4, 5, 6]);
    assert.equal(daysLabel([1, 2, 3, 4, 5, 6, 7]), 'Every day');
    assert.equal(daysLabel([6, 2, 3, 4, 5]), 'Weekdays');
    assert.equal(daysLabel([7, 1]), 'Weekends');
    assert.equal(daysLabel([1, 4, 2]), 'Mon, Wed, Sun');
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
