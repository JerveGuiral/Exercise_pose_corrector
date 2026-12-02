import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { C, CATEGORY, PALETTES, T, applyTheme, themeMode, themeVersion, themed, tintFor } from '../src/theme';

const L = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => {
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('theme switching', () => {
  it('switches the live palette, category colours and type scale', () => {
    applyTheme('light');
    const v = themeVersion();
    assert.equal(C.bg, PALETTES.light.bg);
    assert.equal(T.title.color, PALETTES.light.text);

    assert.equal(applyTheme('dark'), true);
    assert.equal(themeMode(), 'dark');
    assert.equal(themeVersion(), v + 1);
    assert.equal(C.bg, PALETTES.dark.bg);
    assert.equal(tintFor('squat').bg, CATEGORY.strength.bg);
    assert.notEqual(CATEGORY.strength.bg, '#EEE9FF');
    assert.equal(T.title.color, PALETTES.dark.text);

    assert.equal(applyTheme('dark'), false, 'no-op when unchanged');
    applyTheme('light');
  });

  it('themed styles rebuild after a switch', () => {
    applyTheme('light');
    let builds = 0;
    const s = themed(() => {
      builds++;
      return { card: { backgroundColor: C.panel } };
    });
    assert.equal(s.card.backgroundColor, PALETTES.light.panel);
    assert.equal(s.card.backgroundColor, PALETTES.light.panel);
    assert.equal(builds, 1, 'cached between reads');
    applyTheme('dark');
    assert.equal(s.card.backgroundColor, PALETTES.dark.panel);
    assert.equal(builds, 2);
    applyTheme('light');
  });
});

describe('accessible colours (WCAG AA)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const P = PALETTES[mode];
    it(`${mode}: text, muted and links are readable on every surface`, () => {
      for (const surface of [P.bg, P.panel, P.panel2]) {
        assert.ok(contrast(P.text, surface) >= 4.5, `${mode} text on ${surface}`);
        assert.ok(contrast(P.muted, surface) >= 4.5, `${mode} muted on ${surface}`);
        assert.ok(contrast(P.link, surface) >= 4.5, `${mode} link on ${surface}`);
      }
      assert.ok(contrast(P.link, P.accentSoft) >= 4.5, `${mode} link on accentSoft`);
      assert.ok(contrast(P.accentInk, P.accent) >= 4.5, `${mode} button label on accent`);
      assert.ok(contrast(P.xpOn, P.xp) >= 4.5, `${mode} text on gold`);
      assert.ok(contrast(P.xpInk, P.xpSoft) >= 4.5, `${mode} text on soft gold`);
    });
  }
});
