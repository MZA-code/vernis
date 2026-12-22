import { displayable } from 'culori';
import { describe, expect, it } from 'vitest';
import type { ThemeNode } from '../../src/parser/ast.js';
import { parse } from '../../src/parser/parser.js';
import { SIZE } from '../../src/schema/scales.js';
import { color, contrast, css } from '../../src/theme/color.js';
import { contrastMatrix, generateTheme, SURFACES, SURFACE_ROLES, matrixFailures } from '../../src/theme/generate.js';
import { DEFAULT_THEME, themeParams, type Mood, type ThemeParams } from '../../src/theme/params.js';

const HUES = Array.from({ length: 12 }, (_, i) => i * 30);
const MOODS: Mood[] = ['neutral', 'warm', 'cool', 'vivid', 'muted'];
const LEVELS = ['AA', 'AAA'] as const;

const params = (overrides: Partial<ThemeParams>): ThemeParams => ({ ...DEFAULT_THEME, ...overrides });

describe('contrast matrix (docs/06 J2: 12 hues × 5 moods × 2 schemes × AA/AAA)', () => {
  const cases = HUES.flatMap((hue) => MOODS.flatMap((mood) => LEVELS.map((contrast) => [hue, mood, contrast] as const)));

  it('covers 120 parameter sets, i.e. 240 themes with both schemes', () => {
    expect(cases).toHaveLength(120);
  });

  it.each(cases)('hue %i, %s, %s: every role reaches the target on every surface, light and dark', (hue, mood, level) => {
    const { theme, diagnostics } = generateTheme(params({ hue, mood, contrast: level }));
    expect(diagnostics).toEqual([]);
    expect(matrixFailures(theme)).toEqual([]);
    expect(contrastMatrix(theme)).toHaveLength(2 * 12 * 7);
  });
});

describe('generated colors', () => {
  const { theme } = generateTheme(params({ hue: 28, mood: 'warm' }));

  it('are rounded as emitted and inside the sRGB gamut', () => {
    for (const scheme of [theme.light, theme.dark]) {
      const all = [...scheme.gray, ...SURFACES.flatMap((s) => SURFACE_ROLES.map((r) => scheme.surfaces[s][r]))];
      for (const c of all) {
        expect(Number(c.l.toFixed(3))).toBe(c.l);
        expect(Number(c.c.toFixed(3))).toBe(c.c);
        expect(Number.isInteger(c.h)).toBe(true);
        expect(displayable({ mode: 'oklch', ...c })).toBe(true);
      }
    }
  });

  it('follow the surface lightness of docs/04 §2.2', () => {
    expect(theme.light.surfaces.base.bg.l).toBe(0.985);
    expect(theme.light.surfaces.raised.bg.l).toBe(1);
    expect(theme.dark.surfaces.base.bg.l).toBe(0.18);
    expect(theme.dark.surfaces.inverse.bg.l).toBe(0.95);
  });

  it('tint grays with the mood (warm grays lean to hue 60)', () => {
    // Mid-ramp grays keep the mood chroma; very light ones lose some to stay in the sRGB gamut.
    expect(theme.light.gray[5]).toMatchObject({ c: 0.015, h: 60 });
    expect(theme.light.surfaces.base.bg.h).toBe(60);
    expect(theme.light.surfaces.base.bg.c).toBeLessThan(0.015);
    expect(generateTheme(params({ mood: 'cool', hue: 28 })).theme.light.surfaces.base.bg.h).toBe(250);
  });

  it('keep a 12-step gray ramp, inverted in dark mode', () => {
    expect(theme.light.gray).toHaveLength(12);
    expect(theme.light.gray[0]!.l).toBe(0.99);
    expect(theme.light.gray[11]!.l).toBe(0.15);
    expect(theme.dark.gray[0]!.l).toBe(0.15);
  });

  it('make muted text as light as the target allows, but no lighter', () => {
    const { muted, bg } = theme.light.surfaces.base;
    const ratio = contrast(muted, bg);
    expect(ratio).toBeGreaterThanOrEqual(4.5 + 0.5);
    expect(ratio).toBeLessThan(4.5 + 0.5 + 0.2);
  });

  it('put readable text on the accent surface', () => {
    const accent = theme.light.surfaces.accent;
    expect(contrast(accent.fg, accent.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(HUES)('prefer white text on the accent fill, except for yellows (hue %i, D-043)', (hue) => {
    for (const level of LEVELS) {
      for (const scheme of ['light', 'dark'] as const) {
        const { fg, bg } = generateTheme(params({ hue, contrast: level })).theme[scheme].surfaces.accent;
        const yellow = hue >= 80 && hue <= 120;
        expect(css(fg)).toBe(yellow ? 'oklch(0.15 0 0)' : 'oklch(1 0 0)');
        // The fill stays recognizable: not darker than L 0.4 with white text.
        if (!yellow) expect(bg.l).toBeGreaterThanOrEqual(0.4);
      }
    }
  });

  it('are deterministic', () => {
    expect(JSON.stringify(generateTheme(params({ hue: 28, mood: 'warm' })).theme)).toBe(JSON.stringify(theme));
  });
});

describe('color()', () => {
  it('reduces chroma until the color is displayable, and drops the hue of grays', () => {
    const vivid = color(0.6, 0.4, 145);
    expect(vivid.c).toBeLessThan(0.4);
    expect(displayable({ mode: 'oklch', ...vivid })).toBe(true);
    expect(color(1, 0, 250)).toEqual({ l: 1, c: 0, h: 0 });
    expect(css(color(0.5, 0.1, 361))).toBe('oklch(0.5 0.1 1)');
  });
});

/** A length of the theme at a window width, in px: fixed, or `clamp(MIN, BASE + SLOPE, MAX)`. */
function at(length: string, width: number): number {
  const fluid = /^clamp\((.+)rem, (.+)rem \+ (.+)vw, (.+)rem\)$/.exec(length);
  if (!fluid) return parseFloat(length) * 16;
  const [, min, base, slope, max] = fluid.map(Number);
  return Math.min(Math.max(min! * 16, base! * 16 + (slope! * width) / 100), max! * 16);
}

describe('scale tokens (docs/04 §2.1)', () => {
  it('never goes below 12px, and keeps its order, whatever scale and base (A-008)', () => {
    for (const scale of [1.1, 1.25, 1.5]) {
      for (const basePx of [12, 16, 32]) {
        const { text } = generateTheme({ ...DEFAULT_THEME, scale, basePx }).theme.tokens;
        for (const width of [320, 800, 1920]) {
          const px = SIZE.map((step) => at(text[step]!, width));
          expect(Math.min(...px), `${scale} ${basePx} ${width}`).toBeGreaterThanOrEqual(12);
          expect([...px].sort((a, b) => a - b), `${scale} ${basePx} ${width}`).toEqual(px);
        }
      }
    }
  });

  it('uses the defaults: comfy spacing, 1.25 type scale, soft radius', () => {
    const { tokens } = generateTheme(DEFAULT_THEME).theme;
    expect(tokens.space).toMatchObject({ '0': '0', '3xs': '0.125rem', s: '0.75rem', m: '1rem', l: '1.5rem', '3xl': 'clamp(4rem, 2.9641rem + 4.4199vw, 6.5rem)' });
    expect(tokens.text).toMatchObject({ xs: '0.75rem', s: '0.8rem', m: '1rem', xl: '1.5625rem', '4xl': 'clamp(2.3875rem, 1.831rem + 2.3743vw, 3.7305rem)' });
    expect(tokens.radius).toEqual({ s: '4px', m: '8px', l: '12px', full: '9999px' });
    expect(tokens.font.body).toBe('system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
    expect(tokens.font.display).toBe(tokens.font.body);
  });

  it('makes the three largest spaces grow with the window, in proportion to the density (D-091)', () => {
    for (const [density, unit] of [['compact', 0.75], ['comfy', 1], ['airy', 1.25]] as const) {
      const { space } = generateTheme(params({ density })).theme.tokens;
      for (const [step, narrow, wide] of [['xl', 32, 40], ['2xl', 48, 72], ['3xl', 64, 104]] as const) {
        for (const width of [320, 375]) expect(at(space[step]!, width), `${density} ${step} ${width}`).toBeCloseTo(narrow * unit, 1);
        for (const width of [1280, 1920]) expect(at(space[step]!, width), `${density} ${step} ${width}`).toBeCloseTo(wide * unit, 1);
        expect(at(space[step]!, 800)).toBeGreaterThan(narrow * unit);
      }
      // The scale keeps its order at both ends.
      expect(at(space['xl']!, 320)).toBeGreaterThan(parseFloat(space['l']!) * 16);
      expect(Object.values(space).filter((v) => v.startsWith('clamp'))).toHaveLength(3);
    }
  });

  it('makes the title sizes grow with the window, never by more than 2.5 times (D-092)', () => {
    for (const scale of [1.1, 1.2, 1.25, 1.5]) {
      const { text } = generateTheme(params({ scale })).theme.tokens;
      expect(Object.keys(text).filter((step) => text[step]!.startsWith('clamp'))).toEqual(['2xl', '3xl', '4xl']);
      // Past this ratio, zooming the page may no longer double the text (WCAG 1.4.4).
      for (const step of ['2xl', '3xl', '4xl']) expect(at(text[step]!, 1920) / at(text[step]!, 320)).toBeLessThan(2.5);
    }
    const { text } = generateTheme(DEFAULT_THEME).theme.tokens;
    expect([320, 375, 1280, 1920].map((width) => Math.round(at(text['4xl']!, width)))).toEqual([38, 38, 60, 60]);
  });

  it('accepts the serif of the device for body and display (D-092)', () => {
    const { font } = generateTheme(params({ fonts: { body: { system: true }, display: { serif: true } } })).theme.tokens;
    expect(font.display).toBe('ui-serif, Georgia, Cambria, "Times New Roman", serif');
    expect(font.body).toMatch(/^system-ui/);
    // `display` follows `body`.
    expect(generateTheme(params({ fonts: { body: { serif: true } } })).theme.tokens.font.display).toMatch(/^ui-serif/);
  });

  it('follows density, base, scale, radius and fonts', () => {
    const { tokens } = generateTheme(params({ density: 'airy', basePx: 18, scale: 1.2, radius: 'sharp', fonts: { body: { system: true }, display: { name: 'Fraunces' } } })).theme;
    expect(tokens.space.m).toBe('1.25rem');
    expect(tokens.text.m).toBe('1.125rem');
    expect(tokens.text.l).toBe('1.35rem');
    expect(tokens.radius.s).toBe('0');
    expect(tokens.font.display).toBe('"Fraunces", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
  });

  it('doubles shadow opacity in dark mode', () => {
    const { theme } = generateTheme(DEFAULT_THEME);
    expect(theme.light.shadows[1]).toBe('0 1px 2px oklch(0 0 0 / 0.06), 0 1px 3px oklch(0 0 0 / 0.1)');
    expect(theme.dark.shadows[1]).toBe('0 1px 2px oklch(0 0 0 / 0.12), 0 1px 3px oklch(0 0 0 / 0.2)');
  });
});

describe('themeParams()', () => {
  const read = (src: string) => themeParams(parse(src, 'a.vrn').ast.nodes[0] as ThemeNode);

  it('reads every parameter of the docs/02 §10 example', () => {
    expect(read('theme {\n  hue 210\n  mood vivid\n  contrast AA\n  scale 1.25\n  density airy\n  radius round\n  fonts { body system; display "Fraunces" }\n  scheme auto\n}')).toEqual({
      ...DEFAULT_THEME,
      hue: 210,
      mood: 'vivid',
      density: 'airy',
      radius: 'round',
      fonts: { body: { system: true }, display: { name: 'Fraunces' } },
    });
  });

  it('reads `serif` as a keyword, and "serif" as a font name', () => {
    expect(read('theme { fonts { body serif; display "serif" } }').fonts).toEqual({ body: { serif: true }, display: { name: 'serif' } });
  });

  it('applies defaults, and converts base to px', () => {
    expect(themeParams(undefined)).toEqual(DEFAULT_THEME);
    expect(read('theme { base 1.125rem }').basePx).toBe(18);
  });
});
