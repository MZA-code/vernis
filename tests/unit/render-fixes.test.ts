import { describe, expect, it } from 'vitest';
import { wcagContrast } from 'culori';
import { contrastFixes, tapFixes, type ElementSource } from '../../src/check/fixes.js';
import { elements } from '../../src/guarantees/walk.js';
import { checkSource } from '../../src/resolve/load.js';
import { css } from '../../src/theme/color.js';
import { generateTheme } from '../../src/theme/generate.js';
import { DEFAULT_THEME } from '../../src/theme/params.js';

const theme = generateTheme(DEFAULT_THEME).theme;

/** The element of `component` (and `part`) in a one-file source. */
function element(source: string, component: string, part?: string): ElementSource {
  const program = checkSource(source);
  expect(program.diagnostics).toEqual([]);
  const found = [...elements(program.nodes)].find((e) => e.owner.component?.name === component && e.part === part && !e.variant && !e.state);
  return { body: found!.body, context: found!.context };
}

describe('contrast fixes', () => {
  it('announces the contrast of the fg the element really gets, a parent surface included (R-017)', () => {
    const body = element('card { surface accent; part body { text s muted } }', 'card', 'body');
    const bg = '#336699';
    // On a parent `surface accent`, `var(--v-fg)` is the text of the accent surface, not that of base.
    const fg = css(theme.light.surfaces.accent.fg);
    const [fix] = contrastFixes(body, theme, [{ scheme: 'light', background: bg, fg }], 1);
    expect(fix!.fix.label).toBe('Use role fg instead of muted');
    expect(fix!.fix.result).toBe(`contrast ${Math.round(wcagContrast(fg, bg) * 100) / 100}`);
  });

  it('falls back on the theme when the fg was not measured', () => {
    const body = element('card { part body { text s muted } }', 'card', 'body');
    const [fix] = contrastFixes(body, theme, [{ scheme: 'light', background: '#ffffff' }], 1);
    const expected = wcagContrast(css(theme.light.surfaces.base.fg), '#ffffff');
    expect(fix!.fix.result).toBe(`contrast ${Math.round(expected * 100) / 100}`);
  });

  it('never proposes `surface raised`, whose shadow is more than a color change (R-010)', () => {
    const body = element('hint { text s }', 'hint');
    const raisedBg = css(theme.light.surfaces.raised.bg);
    const labels = contrastFixes(body, theme, [{ scheme: 'light', background: raisedBg }], 4.5).map((f) => f.fix.label);
    expect(labels.some((l) => l.includes('raised'))).toBe(false);
    expect(labels.some((l) => l.startsWith('Add `surface'))).toBe(true);
  });

  it('proposes no surface when told the colors come from an ancestor raw block (R-010)', () => {
    const body = element('card { part title { text l } }', 'card', 'title');
    expect(contrastFixes(body, theme, [{ scheme: 'light', background: '#ffffff' }], 4.5, { surface: false })).toEqual([]);
  });
});

describe('tap fixes', () => {
  it('announces the size the chosen steps give, not the threshold (R-018)', () => {
    const body = element('button { pad x xs y 2xs; interactive }', 'button');
    const [fix] = tapFixes(body, theme, { width: 40, height: 20, padding: [2, 4, 2, 4] }, 44);
    expect(fix!.fix.label).toBe('Replace `pad x xs y 2xs` with `pad x xs y m`');
    // xs = 8px, m = 16px: 40 - 8 + 16 = 48 wide, 20 - 4 + 32 = 48 high (the threshold would say 44×44).
    expect(fix!.fix.result).toBe('48×48px');
  });

  it('changes a fixed width, which the padding does not grow (R-018)', () => {
    const body = element('button { pad x xs y 2xs; width 30px; interactive }', 'button');
    const [fix] = tapFixes(body, theme, { width: 30, height: 20, padding: [2, 4, 2, 4] }, 44);
    expect(fix!.fix.label).toBe('Replace `pad x xs y 2xs` with `pad x xs y m` and `width 44px`');
    expect(fix!.fix.edits.map((e) => e.newText)).toEqual(['pad x xs y m', '44px']);
    expect(fix!.fix.result).toBe('44×48px');
  });
});
