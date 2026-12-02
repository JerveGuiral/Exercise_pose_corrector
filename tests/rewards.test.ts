import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BASE_COLORS, GIFTS, bestOutfit, currentTitle, giftForColor, pendingGifts, unlockedColors } from '../src/core/rewards';
import { ACCESSORIES } from '../src/core/xp';

describe('milestone gifts', () => {
  it('has unique ids and a gift for every outfit level', () => {
    assert.equal(new Set(GIFTS.map((g) => g.id)).size, GIFTS.length);
    for (const a of ACCESSORIES.filter((x) => x.id !== 'band')) {
      assert.ok(GIFTS.some((g) => g.reward.kind === 'outfit' && g.reward.value === a.id), a.id);
    }
  });

  it('offers gifts reached but not yet claimed, smallest milestone first', () => {
    assert.deepEqual(pendingGifts(1, 0, []), []);
    assert.deepEqual(pendingGifts(3, 3, []).map((g) => g.id), ['lv2', 'lv3', 'st3']);
    assert.deepEqual(pendingGifts(3, 3, ['lv2', 'st3']).map((g) => g.id), ['lv3']);
  });

  it('unlocks colours, outfits and titles only once claimed', () => {
    assert.deepEqual(unlockedColors([]), BASE_COLORS);
    assert.ok(unlockedColors(['lv2']).includes('grape'));
    assert.equal(bestOutfit([]), 'band');
    assert.equal(bestOutfit(['lv3', 'lv5']), 'shades');
    assert.equal(currentTitle([]), null);
    assert.equal(currentTitle(['st3', 'lv7', 'lv4']), 'Form Master');
    assert.equal(giftForColor('teal'), null);
    assert.equal(giftForColor('gold')?.id, 'lv10');
  });
});
