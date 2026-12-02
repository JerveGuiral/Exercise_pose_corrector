import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { exerciseById } from '../src/core/exercises';
import { DEFAULT_PREFS, type Prefs, forYouIds, planFor, profileGoal, rankExercises, rankSessions, reasons, targetsFor } from '../src/core/personalize';
import { PLAN_TEMPLATES, nextSession, startPlan } from '../src/core/plans';
import { SESSIONS, matchesQuery, sessionMinutes } from '../src/core/sessions';

const P = (o: Partial<Prefs>): Prefs => ({ ...DEFAULT_PREFS, ...o });

describe('personalization', () => {
  it('maps quiz goals to the app goal', () => {
    assert.equal(profileGoal(P({ goals: ['posture'] })), 'posture');
    assert.equal(profileGoal(P({ goals: ['pain', 'strength'] })), 'active');
    assert.equal(profileGoal(P({ goals: ['strength'] })), 'strength');
    assert.equal(profileGoal(P({ goals: ['mobility'] })), 'flexibility');
  });

  it('puts goal moves first and drops moves that load joints to avoid', () => {
    const neck = forYouIds(P({ goals: ['pain'] }), 3);
    assert.ok(neck.includes('neckstretch') && neck.includes('chintuck'), neck.join());
    const strong = forYouIds(P({ goals: ['strength'], level: 2 }), 3);
    assert.ok(strong.every((id) => exerciseById(id).muscles), strong.join());
    const knees = rankExercises(P({ goals: ['cardio'], avoid: ['knees'] })).map((e) => e.id);
    for (const id of ['jack', 'highknees', 'lunge', 'squat', 'wallsit']) assert.ok(!knees.includes(id), id);
  });

  it('keeps hard moves out of a beginner’s top picks', () => {
    const top = forYouIds(P({ goals: ['core'], level: 1 }), 2);
    assert.ok(top.every((id) => (exerciseById(id).level ?? 1) <= 2), top.join());
  });

  it('picks a plan that matches the main goal and joints', () => {
    assert.equal(planFor(P({ goals: ['pain'] })), 'neck');
    assert.equal(planFor(P({ goals: ['posture'] })), 'desk');
    assert.equal(planFor(P({ goals: ['posture', 'strength'] })), 'balanced');
    assert.equal(planFor(P({ goals: ['strength'], avoid: ['knees'] })), 'gentle');
    assert.equal(planFor(P({ goals: ['cardio'] })), 'cardio');
    assert.equal(planFor(P({ goals: ['core'] })), 'core');
    for (const g of ['posture', 'pain', 'strength', 'core', 'cardio', 'mobility'] as const) {
      assert.ok(PLAN_TEMPLATES.some((t) => t.id === planFor(P({ goals: [g] }))));
    }
  });

  it('scales targets with level and time', () => {
    assert.deepEqual(targetsFor(P({ level: 1, minutes: 5 })), { targetReps: 8, holdSeconds: 20, sets: 1, restSeconds: 45 });
    assert.equal(targetsFor(P({ level: 3, minutes: 20 })).sets, 3);
  });

  it('ranks safe, relevant sessions first', () => {
    const r = rankSessions(P({ goals: ['pain'], sitting: 'high' }));
    assert.ok(['s-neck', 's-desk'].includes(r[0].id), r[0].id);
    const knees = rankSessions(P({ goals: ['cardio'], avoid: ['knees'] }));
    assert.notEqual(knees[0].id, 's-cardio');
  });

  it('explains the plan in plain words', () => {
    const lines = reasons(P({ goals: ['pain'], sitting: 'high', avoid: ['knees', 'wrists'] })).map((x) => x.text);
    assert.ok(lines.some((l) => l.includes('Neck & Shoulder Relief')));
    assert.ok(lines.some((l) => l.includes('knees and wrists')));
  });
});

describe('sessions and plans', () => {
  it('every session uses real exercises and takes a sensible time', () => {
    for (const x of SESSIONS) {
      for (const st of x.steps) assert.equal(exerciseById(st.exerciseId).id, st.exerciseId, `${x.id}: ${st.exerciseId}`);
      const m = sessionMinutes(x);
      assert.ok(m >= 1 && m <= 15, `${x.id} ${m} min`);
    }
  });

  it('search finds sessions by name, goal or exercise', () => {
    assert.ok(matchesQuery(SESSIONS.find((x) => x.id === 's-neck')!, 'neck'));
    assert.ok(matchesQuery(SESSIONS.find((x) => x.id === 's-core')!, 'plank'));
    assert.ok(!matchesQuery(SESSIONS.find((x) => x.id === 's-cardio')!, 'neck stretch'));
  });

  it('every plan template uses real exercises', () => {
    for (const t of PLAN_TEMPLATES) for (const s of t.sessions) for (const st of s.steps) assert.equal(exerciseById(st.exerciseId).id, st.exerciseId, t.id);
  });

  it('plan sets carry into each session step', () => {
    assert.equal(nextSession(startPlan('core', new Date(), 2))!.steps[0].sets, 2);
    assert.equal(nextSession(startPlan('core'))!.steps[0].sets, undefined);
  });
});
