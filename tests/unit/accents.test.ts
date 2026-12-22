/** Extra accents (D-090): `surface accent2` … `accent5`, other hues for covers, avatars and categories. */
import { differenceEuclidean } from 'culori';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { EXTRA_ACCENT } from '../../src/schema/scales.js';
import { contrast, hexColor, type Color } from '../../src/theme/color.js';
import { generateTheme } from '../../src/theme/generate.js';
import { DEFAULT_THEME, type Mood } from '../../src/theme/params.js';

const FILLS = ['accent', ...EXTRA_ACCENT] as const;
const create = (source: string) => build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? source : undefined) });
const integrate = (source: string, maps = '') =>
  build(
    { ...DEFAULT_CONFIG, entry: 'main.vrn', mode: 'integrate' },
    {
      readFile: (path) =>
        ({
          'main.vrn': `theme from "t.json" format dtcg {\n  map color.white -> bg\n  map color.ink -> fg\n  map color.brand -> accent\n${maps}}\n${source}`,
          't.json': JSON.stringify({ color: { $type: 'color', white: { $value: '#ffffff' }, ink: { $value: '#1b1f24' }, brand: { $value: '#0b5cad' }, plum: { $value: '#7a2e6b' }, sun: { $value: '#ffd60a' }, mid: { $value: '#8a8a8a' } } }),
        })[path],
    },
  );
const codes = (result: { diagnostics: { code: string }[] }) => result.diagnostics.map((d) => d.code);

describe('extra accents of a generated theme', () => {
  const distance = differenceEuclidean('oklab');
  const apart = (a: Color, b: Color) => distance({ mode: 'oklch', ...a }, { mode: 'oklch', ...b });
  const closest = (colors: Color[]) => Math.min(...colors.flatMap((a, i) => colors.slice(i + 1).map((b) => apart(a, b))));

  it('are told apart from the accent and from each other, for every hue and mood', () => {
    for (let hue = 0; hue < 360; hue += 15) {
      for (const mood of ['neutral', 'warm', 'cool', 'vivid', 'muted'] as Mood[]) {
        const { theme } = generateTheme({ ...DEFAULT_THEME, hue, mood });
        for (const scheme of ['light', 'dark'] as const) {
          const fills = FILLS.map((name) => theme[scheme].surfaces[name]);
          expect(closest(fills.map((f) => f.bg)), `${hue} ${mood} ${scheme}`).toBeGreaterThan(0.04);
          for (const f of fills) expect(contrast(f.fg, f.bg)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('turn around the hue of the brand color, and around `hue` when the brand is a gray', () => {
    const brand = generateTheme({ ...DEFAULT_THEME, hue: 10, accent: hexColor('#0b6e4f') }).theme.light.surfaces;
    expect(brand.accent2.bg.h).toBe(Math.round(hexColor('#0b6e4f').h + 45) % 360);
    const gray = generateTheme({ ...DEFAULT_THEME, hue: 10, accent: hexColor('#333333') }).theme.light.surfaces;
    expect(gray.accent2.bg.h).toBe(55);
    expect(gray.accent2.bg.c).toBeGreaterThan(0.05);
  });
});

describe('compiled CSS and policy', () => {
  it('emits an extra accent only when the source uses it', () => {
    const { css, diagnostics } = create('cover { surface accent; variant b { surface accent2 } }');
    expect(diagnostics).toEqual([]);
    expect(css).toContain('background: var(--v-surface-accent2-bg);');
    expect(css).toContain('--v-surface-accent2-bg: oklch');
    expect(css).not.toMatch(/--v-surface-accent[345]-/);
    expect(create('cover { surface accent }').css).not.toMatch(/--v-surface-accent[2-5]-/);
  });

  it('can be reserved, and is only suggested in place of another extra accent', () => {
    const result = create('policy { surface only base raised accent2 }\ncard { surface sunken }\ncover { surface accent3 }');
    expect(codes(result)).toEqual(['VRN600', 'VRN600']);
    expect(result.diagnostics.map((d) => d.fix[0]!.edits[0]!.newText)).toEqual(['raised', 'accent2']);
    expect(codes(create('policy { surface accent2 only in cover }\ncta { surface accent2 }'))).toEqual(['VRN601']);
  });
});

describe('imported design system', () => {
  it('never invents an extra accent: the design system provides it, with the text that contrasts more', () => {
    expect(codes(integrate('cover { surface accent2 }'))).toEqual(['VRN303']);
    const { css, diagnostics } = integrate('cover { surface accent2; variant b { surface accent3 } }', '  map color.plum -> accent2\n  map color.sun -> accent3\n');
    expect(diagnostics).toEqual([]);
    expect(css).toContain('--v-surface-accent2-bg: #7a2e6b;');
    expect(css).toContain('--v-surface-accent2-fg: var(--v-surface-base-bg);');
    expect(css).toContain('--v-surface-accent3-fg: var(--v-surface-base-fg);');
  });

  it('emits nothing for an accent that is mapped but not used, and names the one whose text is hard to read', () => {
    const unused = integrate('cover { surface accent }', '  map color.plum -> accent2\n');
    expect(unused.css).not.toContain('accent2');
    const failing = integrate('policy { contrast AAA }\ncover { surface accent2 }', '  map color.mid -> accent2\n').diagnostics.filter((d) => d.message.includes('accent2'));
    expect(failing.map((d) => d.code)).toEqual(['VRN304']);
    expect(failing[0]!.message).toContain('text on `surface accent2` will fail');
  });
});
