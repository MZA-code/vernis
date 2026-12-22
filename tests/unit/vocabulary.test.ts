/** Keywords added after the audit of 2026-12-21 (A-023, D-073). */
import { parse, wcagContrast } from 'culori';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { applyEdits } from '../../src/fix/apply.js';
import { css, hexColor, hexOf } from '../../src/theme/color.js';
import { generateTheme, matrixFailures } from '../../src/theme/generate.js';
import { DEFAULT_THEME } from '../../src/theme/params.js';

const run = (source: string) => build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => source });
const ruleOf = (source: string, selector = '.v-box'): string => {
  const result = run(source);
  expect(result.diagnostics.map((d) => d.message)).toEqual([]);
  return new RegExp(`^ *${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'm').exec(result.css!)![1]!.replace(/\s+/g, ' ').trim();
};

describe('vocabulary of A-023', () => {
  it.each([
    ['scroll x', 'overflow-x: auto;'],
    ['bullets none', 'list-style: none; padding-inline-start: 0;'],
    ['text wrap anywhere', 'overflow-wrap: anywhere;'],
    ['border subtle bottom', 'border-block-end: 1px solid var(--v-border-subtle);'],
    ['border none start', 'border-inline-start: none;'],
    // `pad` gives the inline padding, wherever it stands.
    ['pad m; bullets none', 'padding: var(--v-space-m); list-style: none;'],
    ['bullets none; pad x s', 'list-style: none; padding-inline: var(--v-space-s);'],
    ['pad y s; bullets none', 'padding-block: var(--v-space-s); list-style: none; padding-inline-start: 0;'],
  ])('compiles `%s`', (source, expected) => expect(ruleOf(`box { ${source} }`)).toBe(expected));

  it.each([
    ['text s; wrap anywhere', 'text wrap anywhere', 'text s; text wrap anywhere'],
    ['muted', 'text muted', 'text muted'],
    ['anchored x', undefined, undefined],
  ])('finds the keyword that takes `%s` as arguments (D-080)', (body, suggestion, fixed) => {
    const [d, ...rest] = run(`box { ${body} }`).diagnostics;
    expect([d!.code, rest.length]).toEqual(['VRN200', 0]);
    if (suggestion === undefined) return expect(d!.message).not.toContain('argument');
    expect(d!.message).toContain(`\`${suggestion}\``);
    expect(applyEdits(`box { ${body} }`, d!.fix[0]!.edits)).toBe(`box { ${fixed} }`);
    expect(run(`box { ${fixed} }`).diagnostics).toEqual([]);
  });

  it('names every keyword when several take these arguments, without choosing (D-080)', () => {
    const [d] = run('box { gap m }').diagnostics;
    expect(d!.message).toContain('`stack gap m`');
    expect(d!.message).toContain('`row gap m`');
    expect(d!.fix).toEqual([]);
  });

  it.each(['theme { accent red }', 'theme { accent #12345678 }'])('refuses `%s`', (source) => {
    expect(run(`${source}\nbox { pad m }`).diagnostics.map((d) => d.code)).toEqual(['VRN300']);
  });
});

describe('brand color (`accent` in `theme`)', () => {
  const theme = (hex: string, contrast: 'AA' | 'AAA' = 'AA') => generateTheme({ ...DEFAULT_THEME, accent: hexColor(hex), contrast }).theme;

  it('keeps the color of the brand on `surface accent`, in both schemes', () => {
    for (const hex of ['#0b6e4f', '#e11d48', '#3b82f6', '#ffd400', '#111111', '#f5f5f5', '#7c3aed']) {
      expect(hexOf(theme(hex).light.surfaces.accent.bg), hex).toBe(hex);
      expect(hexOf(theme(hex).dark.surfaces.accent.bg), hex).toBe(hex);
    }
  });

  it('holds the whole contrast matrix for any brand color, AA and AAA', () => {
    const failures: string[] = [];
    for (let r = 0; r <= 255; r += 51) {
      for (let g = 0; g <= 255; g += 51) {
        for (let b = 0; b <= 255; b += 51) {
          const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          for (const level of ['AA', 'AAA'] as const) {
            failures.push(...matrixFailures(theme(hex, level)).map((f) => `${hex} ${level} ${f.scheme} ${f.surface}/${f.role} ${f.ratio.toFixed(2)}`));
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 30_000);

  it('moves the fill just enough when no text is readable on it', () => {
    const { bg, fg } = theme('#767676', 'AAA').light.surfaces.accent;
    expect(hexOf(bg)).not.toBe('#767676');
    expect(wcagContrast(parse(css(bg))!, parse(css(fg))!)).toBeGreaterThanOrEqual(7);
  });

  it('gives its hue to the grays, unless `hue` is set', () => {
    const hue = (source: string) => run(`${source}\nbox { pad m }`).theme!.params.hue;
    expect(hue('theme { accent #0b6e4f }')).toBe(Math.round(hexColor('#0b6e4f').h));
    expect(hue('theme { accent #0b6e4f; hue 30 }')).toBe(30);
    expect(hue('theme { hue 30; accent #0b6e4f }')).toBe(30);
    expect(hue('theme { accent #777777 }')).toBe(DEFAULT_THEME.hue);
  });
});
