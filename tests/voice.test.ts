import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseCommand } from '../src/core/voice';

describe('voice commands', () => {
  it('understands the basic commands', () => {
    assert.equal(parseCommand('Start'), 'start');
    assert.equal(parseCommand("let's go"), 'start');
    assert.equal(parseCommand('Pause'), 'pause');
    assert.equal(parseCommand('stop'), 'pause');
    assert.equal(parseCommand('resume'), 'resume');
    assert.equal(parseCommand('keep going'), 'resume');
    assert.equal(parseCommand('finish'), 'finish');
    assert.equal(parseCommand("I'm done"), 'finish');
    assert.equal(parseCommand('calibrate'), 'calibrate');
    assert.equal(parseCommand('show me'), 'demo');
  });

  it('prefers the more specific phrase', () => {
    assert.equal(parseCommand('how am I doing?'), 'status');
    assert.equal(parseCommand('Pip, how am I doing'), 'status');
    assert.equal(parseCommand('end the workout'), 'finish');
  });

  it('ignores normal conversation and noise', () => {
    assert.equal(parseCommand(''), null);
    assert.equal(parseCommand('hello there'), null);
    assert.equal(parseCommand('yeah so I was going to the store yesterday and then we started talking'), null);
  });
});
