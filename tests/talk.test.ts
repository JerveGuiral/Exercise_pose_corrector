import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WorkoutEngine } from '../src/core/engine';
import { squat } from '../src/core/exercises';
import { KEYPOINT_COUNT, type Pt } from '../src/core/landmarks';
import { DEFAULT_SETTINGS } from '../src/core/models';
import { type TalkLevel, TalkPolicy } from '../src/core/talk';

describe('talk policy', () => {
  it('always allows counts, set milestones and replies', () => {
    const t = new TalkPolicy('quiet');
    assert.ok(t.allow('count', '1', 0));
    assert.ok(t.allow('set', 'Set 1 done', 1));
    assert.ok(t.allow('command', 'Paused', 2));
    assert.equal(t.allow('fault', 'Push your knees out', 3), false);
    assert.equal(t.allow('setup', 'Step back', 4), false);
  });

  it('spaces out tips and does not repeat the same line', () => {
    const t = new TalkPolicy('normal');
    assert.ok(t.allow('fault', 'Chest up', 0));
    assert.equal(t.allow('fault', 'Knees out', 3000), false, 'too soon after the last tip');
    assert.ok(t.allow('fault', 'Knees out', 6000));
    assert.equal(t.allow('fault', 'Chest up', 12000), false, 'same line within 30 s');
    assert.ok(t.allow('fault', 'Chest up', 31000));
  });

  it('spaces setup hints even more', () => {
    const t = new TalkPolicy('normal');
    assert.ok(t.allow('setup', 'Step back', 0));
    assert.equal(t.allow('setup', 'Come closer', 6000), false);
    assert.ok(t.allow('setup', 'Come closer', 8000));
  });

  it('chatty talks more often', () => {
    const t = new TalkPolicy('chatty');
    assert.ok(t.allow('fault', 'A', 0));
    assert.ok(t.allow('fault', 'B', 3000));
    assert.equal(t.faultReps, 1);
    assert.equal(new TalkPolicy('normal').faultReps, 2);
  });
});

// ---------------------------------------------------------------- engine coaching

const rad = (d: number) => (d * Math.PI) / 180;
/** Side-on squat pose (see engine.test.ts), leaning `lean` degrees forward. */
function pose(knee: number, lean = 0): Pt[] {
  const p: Pt[] = Array.from({ length: KEYPOINT_COUNT }, () => ({ x: 0, y: 0, v: 0.05 }));
  const k = { x: 300, y: 400, v: 0.9 };
  const a = rad(180 - knee);
  const hip = { x: k.x - 100 * Math.sin(a), y: k.y - 100 * Math.cos(a), v: 0.9 };
  p[15] = { x: 300, y: 500, v: 0.9 };
  p[13] = k;
  p[11] = hip;
  p[5] = { x: hip.x + 150 * Math.sin(rad(lean)), y: hip.y - 150 * Math.cos(rad(lean)), v: 0.9 };
  return p;
}

function coached(level: TalkLevel) {
  const said: string[] = [];
  const e = new WorkoutEngine(squat, { ...DEFAULT_SETTINGS, voice: false, targetReps: 20, coachTalk: level });
  e.onSpeak = (m) => said.push(m);
  e.start();
  /** One rep of about 2 s. */
  const rep = (lean = 0) => {
    for (const [knee, l] of [[175, 0], [85, lean], [175, 0]] as const) for (let i = 0; i < 20; i++) e.process(pose(knee, l), 33);
  };
  return { e, said, rep };
}

describe('Pip coaching during reps', () => {
  it('says only the count for a one-off mistake', () => {
    const { said, rep } = coached('normal');
    rep(60);
    assert.deepEqual(said, ['1']);
  });

  it('corrects a repeating mistake once, then lets it rest', () => {
    const { said, rep } = coached('normal');
    rep(60);
    rep(60);
    rep(60);
    assert.deepEqual(said, ['1', '2. Keep your chest up', '3']);
  });

  it('never talks mid-rep', () => {
    const { e, said } = coached('chatty');
    for (let i = 0; i < 20; i++) e.process(pose(175), 33);
    for (let i = 0; i < 200; i++) e.process(pose(85, 60), 33);
    assert.deepEqual(said, []);
  });

  it('praises a fixed mistake once', () => {
    const { said, rep } = coached('normal');
    rep(60);
    rep(60);
    rep();
    rep();
    rep();
    assert.equal(said[4], '5. Better! No more leaning too far forward.');
    rep();
    rep();
    rep();
    assert.ok(said.slice(5).every((s) => /^\d+$/.test(s)), said.join(' | '));
  });

  it('quiet mode only counts', () => {
    const { said, rep } = coached('quiet');
    for (let i = 0; i < 4; i++) rep(60);
    assert.deepEqual(said, ['1', '2', '3', '4']);
  });

  it('shows what Pip said in the bubble, not every cue', () => {
    const { e, rep } = coached('normal');
    rep(60);
    assert.equal(e.pip, null);
    rep(60);
    const pip = e.pip as { text: string; tone: string } | null;
    assert.equal(pip?.text, 'Keep your chest up');
    assert.equal(pip?.tone, 'bad');
  });
});
