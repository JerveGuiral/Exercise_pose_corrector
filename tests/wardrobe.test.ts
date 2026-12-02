import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { defaultLook, headUnlocked, lookFromAccessory, sanitizeLook } from '../src/core/wardrobe';

describe('Pip wardrobe', () => {
  it('wears everything unlocked by default', () => {
    assert.deepEqual(defaultLook([]), { head: 'band', shades: false, cape: false });
    assert.deepEqual(defaultLook(['lv3', 'lv5', 'lv8']), { head: 'star', shades: true, cape: true });
    assert.equal(defaultLook(['lv3', 'lv12']).head, 'crown');
  });

  it('only allows unlocked items', () => {
    assert.ok(headUnlocked('none', []) && headUnlocked('band', []));
    assert.ok(!headUnlocked('crown', ['lv3']));
    assert.deepEqual(sanitizeLook({ head: 'crown', shades: true, cape: true }, ['lv5']), { head: 'band', shades: true, cape: false });
    assert.deepEqual(sanitizeLook({ head: 'none', shades: false, cape: false }, []), { head: 'none', shades: false, cape: false });
  });

  it('maps old single outfits to a look', () => {
    assert.deepEqual(lookFromAccessory('shades'), { head: 'star', shades: true, cape: false });
    assert.equal(lookFromAccessory('crown').head, 'crown');
  });
});
