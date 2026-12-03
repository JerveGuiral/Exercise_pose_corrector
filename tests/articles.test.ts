import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ARTICLES, TOPICS, articleById, articlesFor, featuredArticle } from '../src/core/articles';
import { EXERCISES } from '../src/core/exercises';
import { SESSIONS } from '../src/core/sessions';

describe('Learn articles', () => {
  it('have unique ids, a known topic and real content', () => {
    const ids = new Set(ARTICLES.map((a) => a.id));
    assert.equal(ids.size, ARTICLES.length);
    assert.ok(ARTICLES.length >= 15);
    for (const a of ARTICLES) {
      assert.ok(TOPICS.some((t) => t.id === a.topic), a.id);
      assert.ok(a.body.length >= 2, a.id);
      assert.ok(a.minutes >= 1 && a.minutes <= 5, a.id);
      assert.ok(a.goals.length > 0, a.id);
    }
    for (const t of TOPICS) assert.ok(ARTICLES.some((a) => a.topic === t.id), `topic ${t.id} has articles`);
  });

  it('every "Try it" points at a real exercise or session', () => {
    for (const a of ARTICLES) {
      const ok = a.tryIt.kind === 'exercise' ? EXERCISES.some((e) => e.id === a.tryIt.id) : SESSIONS.some((s) => s.id === a.tryIt.id);
      assert.ok(ok, `${a.id} → ${a.tryIt.id}`);
    }
  });

  it('features a different article on different days, matching your goals', () => {
    const d1 = featuredArticle(new Date(2026, 0, 1));
    const d2 = featuredArticle(new Date(2026, 0, 2));
    assert.notEqual(d1.id, d2.id);
    assert.equal(featuredArticle(new Date(2026, 0, 1)).id, d1.id, 'stable within a day');
    for (let d = 1; d < 20; d++) assert.ok(featuredArticle(new Date(2026, 0, d), ['core']).goals.includes('core'));
  });

  it('puts unread, goal-matching articles first and read ones last', () => {
    const feed = articlesFor(['strength'], ['squat-depth']);
    assert.equal(feed.length, ARTICLES.length);
    assert.ok(feed[0].goals.includes('strength'));
    assert.equal(feed[feed.length - 1].id, 'squat-depth');
    assert.equal(articlesFor([], [], 'tech-neck').some((a) => a.id === 'tech-neck'), false);
    assert.equal(articleById('nope'), undefined);
  });
});
