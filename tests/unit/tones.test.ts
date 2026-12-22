/** Tones on surfaces and borders (D-089): `surface danger`, `border danger`, and the same for `warning` and `success`. */
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { contrast, type Color } from '../../src/theme/color.js';
import { generateTheme, PLAIN_SURFACES, SURFACE_ROLES } from '../../src/theme/generate.js';
import { mixOklab } from '../../src/theme/import.js';
import { DEFAULT_THEME, type Mood } from '../../src/theme/params.js';
import { SAME_COLOR } from '../../src/guarantees/values.js';
import { TONE } from '../../src/schema/scales.js';

const create = (source: string) => build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? source : undefined) });
const tokens = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ color: { $type: 'color', white: { $value: '#ffffff' }, ink: { $value: '#1b1f24' }, brand: { $value: '#0b5cad' }, error: { $value: '#b42318' }, ...extra } });
const integrate = (source: string, maps = '', json = tokens()) =>
  build(
    { ...DEFAULT_CONFIG, entry: 'main.vrn', mode: 'integrate' },
    { readFile: (path) => ({ 'main.vrn': `theme from "t.json" format dtcg {\n  map color.white -> bg\n  map color.ink -> fg\n  map color.brand -> accent\n${maps}}\n${source}`, 't.json': json })[path] },
  );
const codes = (result: { diagnostics: { code: string }[] }) => result.diagnostics.map((d) => d.code);

describe('tone surfaces of a generated theme', () => {
  const moods: Mood[] = ['neutral', 'warm', 'cool', 'vivid', 'muted'];

  it('have a red, amber or green background and borders, whatever the mood', () => {
    for (const mood of moods) {
      const { theme } = generateTheme({ ...DEFAULT_THEME, mood });
      for (const scheme of ['light', 'dark'] as const) {
        for (const [tone, hue] of [['success', 145], ['warning', 75], ['danger', 25]] as const) {
          const s = theme[scheme].surfaces[tone];
          for (const role of ['bg', 'border-subtle', 'border-strong'] as const) expect(s[role].h, `${mood} ${scheme} ${tone} ${role}`).toBe(hue);
          expect(s['border-strong'].c).toBeGreaterThan(0.09);
          expect(contrast(s['border-strong'], s.bg)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('are never the same color to the eye as a plain surface', () => {
    for (const hue of [0, 25, 75, 145, 250]) {
      for (const mood of moods) {
        const { theme } = generateTheme({ ...DEFAULT_THEME, hue, mood });
        for (const scheme of ['light', 'dark'] as const) {
          for (const tone of TONE) {
            for (const plain of PLAIN_SURFACES) {
              const { surfaces } = theme[scheme];
              expect(contrast(surfaces[tone].bg, surfaces[plain].bg), `${hue} ${mood} ${scheme} ${tone}/${plain}`).toBeGreaterThan(SAME_COLOR);
            }
          }
        }
      }
    }
  });
});

describe('compiled CSS', () => {
  it('paints a tone surface with its own roles, and a border in the tone of the surface around it', () => {
    const { css, diagnostics } = create('alert { surface danger; border strong }\nfield { border danger; variant ok { border success bottom } }');
    expect(diagnostics).toEqual([]);
    expect(css).toContain('background: var(--v-surface-danger-bg);');
    for (const role of SURFACE_ROLES) expect(css).toContain(`--v-${role}: var(--v-surface-danger-${role});`);
    expect(css).toContain('border: 1px solid var(--v-danger);');
    expect(css).toContain('border-block-end: 1px solid var(--v-success);');
  });

  it('emits a tone surface only when the source uses it, raw CSS included', () => {
    const none = create('field { border danger }').css!;
    expect(none).not.toMatch(/--v-surface-(success|warning|danger)-/);
    const one = create('alert { surface danger }').css!;
    expect(one).toContain('--v-surface-danger-bg: ');
    expect(one).not.toMatch(/--v-surface-(success|warning)-/);
    // Light, dark by preference, dark by attribute.
    expect(one.match(/--v-surface-danger-bg: oklch/g)).toHaveLength(3);
    expect(create('x { raw { background: var(--v-surface-warning-bg); } }').css).toContain('--v-surface-warning-bg: oklch');
    for (const source of ['card { variant bad { surface danger } }', 'card { part x { surface danger } }', 'card { state hover { surface danger } }', 'target ".x" { surface danger }', 'page { surface danger }']) {
      expect(create(source).css, source).toContain('--v-surface-danger-bg: oklch');
    }
  });
});

describe('policy', () => {
  it('covers a border with the `color` rules, and offers the gray border', () => {
    const only = create('policy { color only fg muted accent }\nfield { border danger }');
    expect(codes(only)).toEqual(['VRN600']);
    expect(only.diagnostics[0]!.fix[0]!.edits[0]!.newText).toBe('strong');
    expect(codes(create('policy { color danger only in alert }\nfield { border danger }\nalert { border danger }'))).toEqual(['VRN601']);
    expect(codes(create('policy { color only fg }\nfield { border strong }'))).toEqual([]);
  });

  it('covers a surface with the `surface` rules, and never offers a tone, nor replaces one', () => {
    const tone = create('policy { surface only base raised accent }\nalert { surface danger }');
    expect(codes(tone)).toEqual(['VRN600']);
    expect(tone.diagnostics[0]!.fix).toEqual([]);
    const plain = create('policy { surface only base danger }\nalert { surface inverse }');
    expect(plain.diagnostics[0]!.fix[0]!.edits[0]!.newText).toBe('base');
  });
});

describe('imported design system', () => {
  it('derives a tone surface from the mapped role, with the text colors of the design system', () => {
    const { css, diagnostics } = integrate('alert { surface danger; border strong }', '  map color.error -> danger\n');
    expect(diagnostics).toEqual([]);
    expect(css).toContain('--v-surface-danger-bg: color-mix(in oklab, var(--v-surface-base-danger) 12%, var(--v-surface-base-bg));');
    expect(css).toContain('--v-surface-danger-fg: var(--v-surface-base-fg);');
    expect(css).toContain('--v-surface-danger-danger: var(--v-surface-base-danger);');
    expect(css).toContain('--v-surface-danger-border-strong: var(--v-surface-base-danger);');
  });

  it('asks for the role when a surface or a border uses it, and emits nothing for an unused tone', () => {
    expect(codes(integrate('alert { surface danger }'))).toEqual(['VRN303']);
    const border = integrate('field { border danger }');
    expect(codes(border)).toEqual(['VRN303']);
    expect(border.diagnostics[0]!.fix[0]!.edits[0]!.newText).toContain('map color.error -> danger');
    expect(integrate('field { border danger }', '  map color.error -> danger\n').css).not.toContain('--v-surface-danger-');
  });

  it('falls back to a gray border when the tone is too pale for one', () => {
    const { css } = integrate('alert { surface danger; border strong }', '  map color.error -> danger\n', tokens({ error: { $value: '#ff9d94' } }));
    expect(css).toMatch(/--v-surface-danger-border-strong: (color-mix\(in oklch|var\(--v-surface-danger-fg\))/);
  });

  it('keeps the hue of the tone on a tinted background', () => {
    const red: Color = { l: 0.5, c: 0.16, h: 28 };
    expect(mixOklab(red, { l: 0.98, c: 0.006, h: 250 }, 0.12).h).toBeGreaterThan(5);
    expect(mixOklab(red, { l: 0.98, c: 0.006, h: 250 }, 0.12).h).toBeLessThan(50);
  });
});
