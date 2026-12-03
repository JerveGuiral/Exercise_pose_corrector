import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_MESSAGE, MAX_QUEUE, type Report, cleanReport, crashReport, enqueue } from '../src/core/feedback';

const DEVICE = { os: 'android', osVersion: '33', model: 'X670', brand: 'Infinix' };
const fb = (message: string): Report => ({ kind: 'bug', message, app_version: '1.1.0', context: DEVICE, at: '2026-12-03T00:00:00.000Z' });

describe('feedback reports', () => {
  it('trims and clips messages and ignores bad ratings', () => {
    assert.equal(cleanReport(fb('  hi  ')).message, 'hi');
    assert.equal(cleanReport(fb('x'.repeat(MAX_MESSAGE + 50))).message.length, MAX_MESSAGE);
    assert.equal(cleanReport(fb('   ')).message, '(no message)');
    assert.equal(cleanReport({ ...fb('ok'), rating: 9 }).rating, undefined);
    assert.equal(cleanReport({ ...fb('ok'), rating: 4 }).rating, 4);
  });

  it('turns any thrown value into a readable crash report', () => {
    const r = crashReport(new TypeError('x is undefined'), true, '1.1.0', DEVICE, 'home');
    assert.equal(r.kind, 'crash');
    assert.equal(r.message, 'TypeError: x is undefined');
    assert.equal(r.context.fatal, true);
    assert.equal(r.context.where, 'home');
    assert.match(String(r.context.stack), /x is undefined/);
    assert.equal(crashReport('boom', false, '1.1.0', DEVICE).message, 'Error: boom');
  });

  it('queues reports, skips repeated crashes and caps the queue', () => {
    const c = crashReport(new Error('same'), false, '1.1.0', DEVICE);
    let q = enqueue([], c);
    q = enqueue(q, c);
    assert.equal(q.length, 1, 'the same crash is queued once');
    q = enqueue(q, fb('a'));
    q = enqueue(q, fb('a'));
    assert.equal(q.length, 3, 'feedback is never deduplicated');
    for (let i = 0; i < 30; i++) q = enqueue(q, fb(`n${i}`));
    assert.equal(q.length, MAX_QUEUE);
    assert.equal(q[q.length - 1].message, 'n29', 'oldest are dropped');
  });
});
