/**
 * Theme generator of creation mode (docs/04 §2). Pure and deterministic: the same parameters
 * always give the same values, rounded as they will be emitted.
 */
import { diagnostic, type Diagnostic } from '../schema/diagnostics.js';
import { EXTRA_ACCENT, SIZE, SPACE, TONE } from '../schema/scales.js';
import { color, contrast, searchLightness, WHITE, type Color } from './color.js';
import type { FontChoice, Mood, ThemeParams } from './params.js';

/** Surfaces without a meaning of their own: the only ones a fix may suggest. */
export const PLAIN_SURFACES = ['base', 'raised', 'sunken', 'accent', 'inverse'] as const;
/** Surfaces emitted only when the source uses them. */
export const OPTIONAL_SURFACES = [...EXTRA_ACCENT, ...TONE] as const;
export const SURFACES = [...PLAIN_SURFACES, ...OPTIONAL_SURFACES] as const;
export type SurfaceName = (typeof SURFACES)[number];

/** Text roles of the contrast matrix (docs/04 §2.3). */
export const TEXT_ROLES = ['fg', 'muted', 'accent', 'success', 'warning', 'danger'] as const;
export type TextRole = (typeof TEXT_ROLES)[number];

export const SURFACE_ROLES = ['bg', ...TEXT_ROLES, 'border-subtle', 'border-strong'] as const;
export type SurfaceRole = (typeof SURFACE_ROLES)[number];

export type Scheme = 'light' | 'dark';

export interface SchemeColors {
  /** `--v-gray-1` … `--v-gray-12`. */
  gray: Color[];
  surfaces: Record<SurfaceName, Record<SurfaceRole, Color>>;
  shadows: { 1: string; 2: string; 3: string };
}

export interface ThemeTokens {
  space: Record<string, string>;
  text: Record<string, string>;
  leading: { normal: string; tight: string };
  /** Letter spacing of the title sizes; an imported design system has none (D-092). */
  tracking?: { tight: string } | undefined;
  weight: { regular: string; medium: string; strong: string };
  font: { body: string; display: string; mono: string };
  /** `s`, `m`, `l`, `full` (an imported theme may lack some steps, docs/05 §2.1). */
  radius: Record<string, string>;
  duration: string;
  ease: string;
  measure: string;
}

export interface Theme {
  /** Creation parameters; for an imported theme, the defaults with `scheme light` (docs/05 §2.2). */
  params: ThemeParams;
  /** Contrast target T of the matrix. */
  target: number;
  tokens: ThemeTokens;
  light: SchemeColors;
  dark: SchemeColors;
  /** Set for a theme imported with `theme from` (docs/05 §2): what the theme layer emits instead. */
  imported?: ImportedTheme;
}

export interface ImportedTheme {
  /** Custom properties of `:root` in `@layer vernis.theme`, in emission order. */
  props: (readonly [string, string])[];
  /** Text roles the design system provides (mapped or derived); the others are placeholders. */
  roles: ReadonlySet<TextRole>;
}

export interface ThemeResult {
  theme: Theme;
  diagnostics: Diagnostic[];
}

// ------------------------------------------------------------ initial values (D-012, D-013)

const MOODS: Record<Mood, { accentChroma: number; grayChroma: number; grayHue?: number }> = {
  neutral: { accentChroma: 0.12, grayChroma: 0.005 },
  muted: { accentChroma: 0.08, grayChroma: 0.004 },
  vivid: { accentChroma: 0.18, grayChroma: 0.01 },
  warm: { accentChroma: 0.13, grayChroma: 0.015, grayHue: 60 },
  cool: { accentChroma: 0.12, grayChroma: 0.015, grayHue: 250 },
};

const SEMANTIC_HUES = { success: 145, warning: 75, danger: 25 } as const;
const SEMANTIC_CHROMA = 0.14;

/** Hue of each extra accent, in degrees from that of the accent: the first ones are the furthest apart (D-090). */
const EXTRA_TURNS: Record<(typeof EXTRA_ACCENT)[number], number> = { accent2: 45, accent3: 180, accent4: 90, accent5: 270 };
/** Below this chroma, a brand color is a gray: its hue means nothing. */
const GRAY_CHROMA = 0.02;

const SURFACE_LIGHTNESS: Record<Exclude<(typeof PLAIN_SURFACES)[number], 'accent'>, Record<Scheme, number>> = {
  base: { light: 0.985, dark: 0.18 },
  raised: { light: 1, dark: 0.23 },
  sunken: { light: 0.955, dark: 0.15 },
  inverse: { light: 0.25, dark: 0.95 },
};

/** Background of the tone surfaces (D-089): a pale tint, whose lightness no plain surface has. */
const TONE_FILL: Record<Scheme, { l: number; c: number }> = { light: { l: 0.94, c: 0.035 }, dark: { l: 0.27, c: 0.05 } };
/** Chroma of the text of a tone surface: gray, slightly in its hue. */
const TONE_GRAY_CHROMA = 0.02;

const ACCENT_FILL_LIGHTNESS: Record<Scheme, number> = { light: 0.6, dark: 0.65 };
/** No generated text size goes below 12px, whatever `scale`: the vocabulary itself stays readable (A-008, D-070). */
export const MIN_TEXT_REM = 0.75;

/** Hues where a darkened fill would turn mustard or olive: keep the fill bright, with near-black text (D-043). */
const DARK_TEXT_HUES = { from: 80, to: 120 } as const;
const NEAR_BLACK_L = 0.15;
const LIGHT_FG_L = 0.97;
/** A background at or above this lightness is "light" (docs/04 §2.3). */
const LIGHT_BG = 0.6;

const MUTED_MARGIN = 0.5;
const COLOR_MARGIN = 0.2;
/**
 * Margin of the accent fill (D-046): axe-core measures colors rounded to 8-bit sRGB, so a fill at
 * exactly T is measured just below it (4.49 for 4.5).
 */
const FILL_MARGIN = 0.05;
const BORDER_SUBTLE = 1.3;
const BORDER_STRONG = 3;

const SPACE_UNIT_REM = { compact: 0.75, comfy: 1, airy: 1.25 } as const;
const SPACE_MULTIPLIERS: Record<string, number> = { '3xs': 0.125, '2xs': 0.25, xs: 0.5, s: 0.75, m: 1, l: 1.5, xl: 2, '2xl': 3, '3xl': 4 };
/** The largest spaces grow with the window, from the multiplier above to this one (D-091). */
const SPACE_WIDE: Record<string, number> = { xl: 2.5, '2xl': 4.5, '3xl': 6.5 };
/** Window widths between which a fluid value grows, in rem: 375px and 1280px. */
const FLUID = { from: 375 / 16, to: 1280 / 16 } as const;
const SIZE_EXPONENTS: Record<string, number> = { xs: -2, s: -1, m: 0, l: 1, xl: 2 };
/** The title sizes grow with the window: exponents up to 375px and from 1280px (D-092). */
const SIZE_FLUID: Record<string, readonly [number, number]> = { '2xl': [2.6, 3.4], '3xl': [3.2, 4.4], '4xl': [3.9, 5.9] };
const RADII = { sharp: [0, 2, 4], soft: [4, 8, 12], round: [8, 16, 24] } as const;

const SYSTEM_FONTS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF_FONTS = 'ui-serif, Georgia, Cambria, "Times New Roman", serif';
const MONO_FONTS = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const SHADOW_GEOMETRY = [
  ['0 1px 2px', 0.06, '0 1px 3px', 0.1],
  ['0 2px 4px', 0.06, '0 4px 8px', 0.1],
  ['0 4px 8px', 0.08, '0 12px 24px', 0.12],
] as const;

// ------------------------------------------------------------ generator

export function generateTheme(params: ThemeParams): ThemeResult {
  const target = params.contrast === 'AAA' ? 7 : 4.5;
  const theme: Theme = {
    params,
    target,
    tokens: tokens(params),
    light: schemeColors(params, 'light', target),
    dark: schemeColors(params, 'dark', target),
  };
  const diagnostics = matrixFailures(theme).map((f) =>
    diagnostic('VRN301', `Theme cannot reach contrast ${target} for role \`${f.role}\` on surface \`${f.surface}\` in ${f.scheme} mode (got ${f.ratio.toFixed(2)}). Try another hue or mood.`),
  );
  return { theme, diagnostics };
}

function schemeColors(params: ThemeParams, scheme: Scheme, target: number): SchemeColors {
  const mood = MOODS[params.mood];
  const grayHue = mood.grayHue ?? params.hue;
  const gray = (l: number) => color(l, mood.grayChroma, grayHue);

  const ramp = Array.from({ length: 12 }, (_, i) => gray(0.99 - (i * (0.99 - 0.15)) / 11));
  if (scheme === 'dark') ramp.reverse();

  const accentFill = accentFillColor(params, scheme, target);
  const surfaces = {} as SchemeColors['surfaces'];
  for (const surface of PLAIN_SURFACES) {
    const bg = surface === 'accent' ? accentFill.bg : gray(SURFACE_LIGHTNESS[surface][scheme]);
    const fg = surface === 'accent' ? accentFill.fg : gray(bg.l >= LIGHT_BG ? NEAR_BLACK_L : LIGHT_FG_L);
    surfaces[surface] = surfaceRoles(params, bg, fg, gray, target);
  }
  const accentHue = params.accent && params.accent.c >= GRAY_CHROMA ? params.accent.h : params.hue;
  for (const extra of EXTRA_ACCENT) {
    const { bg, fg } = hueFill((accentHue + EXTRA_TURNS[extra]) % 360, mood.accentChroma, scheme, target);
    surfaces[extra] = surfaceRoles(params, bg, fg, gray, target);
  }
  for (const tone of TONE) {
    const hue = SEMANTIC_HUES[tone];
    const tinted = (l: number) => color(l, TONE_GRAY_CHROMA, hue);
    const { l, c } = TONE_FILL[scheme];
    surfaces[tone] = surfaceRoles(params, color(l, c, hue), tinted(l >= LIGHT_BG ? NEAR_BLACK_L : LIGHT_FG_L), tinted, target, (line) => color(line, SEMANTIC_CHROMA, hue));
  }
  return { gray: ramp, surfaces, shadows: shadows(scheme) };
}

/**
 * Accent surface (D-043): white text, the fill being darkened until the target is met; except for
 * yellow hues, which keep a bright fill with near-black text, the fill being lightened if needed.
 */
function accentFillColor(params: ThemeParams, scheme: Scheme, target: number): { bg: Color; fg: Color } {
  if (params.accent) return brandFill(params.accent, target);
  return hueFill(params.hue, MOODS[params.mood].accentChroma, scheme, target);
}

function hueFill(hue: number, chroma: number, scheme: Scheme, target: number): { bg: Color; fg: Color } {
  const fill = (l: number) => color(l, chroma, hue);
  const start = ACCENT_FILL_LIGHTNESS[scheme];
  const yellow = hue >= DARK_TEXT_HUES.from && hue <= DARK_TEXT_HUES.to;
  if (!yellow) {
    const bg = searchLightness(start, 0, fill, WHITE, target + FILL_MARGIN);
    if (bg) return { bg, fg: WHITE };
  }
  const nearBlack = color(NEAR_BLACK_L, 0, 0);
  return { bg: searchLightness(start, 1, fill, nearBlack, target + FILL_MARGIN) ?? fill(start), fg: nearBlack };
}

/**
 * Accent surface of a brand color: the color itself, with white text if it is readable, else with
 * near-black text. When neither is (a narrow band in AA, a wider one in AAA), the fill moves by the
 * smallest lightness that makes one of them readable (D-073).
 */
function brandFill(brand: Color, target: number): { bg: Color; fg: Color } {
  const required = target + FILL_MARGIN;
  const nearBlack = color(NEAR_BLACK_L, 0, 0);
  for (const fg of [WHITE, nearBlack]) if (contrast(brand, fg) >= required) return { bg: brand, fg };
  const fill = (l: number) => color(l, brand.c, brand.h);
  const darker = searchLightness(brand.l, 0, fill, WHITE, required)!;
  const lighter = searchLightness(brand.l, 1, fill, nearBlack, required)!;
  return brand.l - darker.l <= lighter.l - brand.l ? { bg: darker, fg: WHITE } : { bg: lighter, fg: nearBlack };
}

function surfaceRoles(
  params: ThemeParams,
  bg: Color,
  fg: Color,
  gray: (l: number) => Color,
  target: number,
  /** Color of the borders at a lightness: gray, or the hue of a tone surface. */
  line: (l: number) => Color = gray,
): Record<SurfaceRole, Color> {
  const light = fg.l < bg.l;
  const away = light ? 0 : 1;
  const brand = params.accent;

  // Lowest contrast still >= T + margin, searched from the background toward the text color.
  const muted = searchLightness(bg.l, fg.l, gray, bg, target + MUTED_MARGIN) ?? fg;

  const colored = (hue: number, c: number, from = light ? 0.5 : 0.75): Color =>
    searchLightness(from, away, (l) => color(l, c, hue), bg, target + COLOR_MARGIN) ?? fg;

  return {
    bg,
    fg,
    muted,
    // The brand color itself where it is readable, else the closest lightness that is.
    accent: brand ? (contrast(brand, bg) >= target + COLOR_MARGIN ? brand : colored(brand.h, brand.c, brand.l)) : colored(params.hue, MOODS[params.mood].accentChroma),
    success: colored(SEMANTIC_HUES.success, SEMANTIC_CHROMA),
    warning: colored(SEMANTIC_HUES.warning, SEMANTIC_CHROMA),
    danger: colored(SEMANTIC_HUES.danger, SEMANTIC_CHROMA),
    'border-subtle': searchLightness(bg.l, away, line, bg, BORDER_SUBTLE) ?? fg,
    'border-strong': searchLightness(bg.l, away, line, bg, BORDER_STRONG) ?? fg,
  };
}

export function shadows(scheme: Scheme): SchemeColors['shadows'] {
  const factor = scheme === 'dark' ? 2 : 1;
  const [one, two, three] = SHADOW_GEOMETRY.map(
    ([g1, a1, g2, a2]) => `${g1} oklch(0 0 0 / ${num(a1 * factor, 2)}), ${g2} oklch(0 0 0 / ${num(a2 * factor, 2)})`,
  );
  return { 1: one!, 2: two!, 3: three! };
}

/** Scale tokens of a generated theme (docs/04 §2.1). */
export function tokens(params: ThemeParams): ThemeTokens {
  const unit = SPACE_UNIT_REM[params.density];
  const space: Record<string, string> = {};
  for (const step of SPACE) space[step] = step === '0' ? '0' : fluid(unit * SPACE_MULTIPLIERS[step]!, unit * (SPACE_WIDE[step] ?? SPACE_MULTIPLIERS[step]!));

  const base = params.basePx / 16;
  const text: Record<string, string> = {};
  const sized = (exponent: number) => Math.max(MIN_TEXT_REM, base * params.scale ** exponent);
  for (const step of SIZE) {
    const [narrow, wide] = SIZE_FLUID[step] ?? [SIZE_EXPONENTS[step]!, SIZE_EXPONENTS[step]!];
    text[step] = fluid(sized(narrow), sized(wide));
  }

  const [s, m, l] = RADII[params.radius].map((px) => (px === 0 ? '0' : `${px}px`));
  const body = fontStack(params.fonts.body, SYSTEM_FONTS);
  return {
    space,
    text,
    leading: { normal: '1.5', tight: '1.2' },
    tracking: { tight: '-0.02em' },
    weight: { regular: '400', medium: '500', strong: '700' },
    font: {
      body,
      display: params.fonts.display ? fontStack(params.fonts.display, SYSTEM_FONTS) : body,
      mono: params.fonts.mono ? fontStack(params.fonts.mono, MONO_FONTS) : MONO_FONTS,
    },
    radius: { s: s!, m: m!, l: l!, full: '9999px' },
    duration: '150ms',
    ease: 'cubic-bezier(0.2, 0, 0, 1)',
    measure: '65ch',
  };
}

function fontStack(choice: FontChoice, fallback: string): string {
  // Backslash first, then quote: `"Evil\\"` must stay one closed CSS string (R-006).
  if ('serif' in choice) return SERIF_FONTS;
  return 'system' in choice ? fallback : `"${choice.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}", ${fallback}`;
}

/** A length in rem that grows with the window: `min` up to 375px, `max` from 1280px. The minimum comes first (`stepToPx`). */
function fluid(min: number, max: number): string {
  if (min === max) return `${num(min, 4)}rem`;
  const slope = (max - min) / (FLUID.to - FLUID.from);
  return `clamp(${num(min, 4)}rem, ${num(min - slope * FLUID.from, 4)}rem + ${num(slope * 100, 4)}vw, ${num(max, 4)}rem)`;
}

/** Number text without trailing zeros: 1.5625, 0.8, 1. */
function num(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)));
}

// ------------------------------------------------------------ contrast matrix (J2)

export interface MatrixEntry {
  scheme: Scheme;
  surface: SurfaceName;
  role: TextRole | 'border-strong';
  ratio: number;
  required: number;
}

/** Every pair of the guaranteed matrix (docs/04 §2.3), with its contrast. */
export function contrastMatrix(theme: Theme): MatrixEntry[] {
  const entries: MatrixEntry[] = [];
  for (const scheme of ['light', 'dark'] as const) {
    for (const surface of SURFACES) {
      const roles = theme[scheme].surfaces[surface];
      for (const role of TEXT_ROLES) {
        entries.push({ scheme, surface, role, ratio: contrast(roles[role], roles.bg), required: theme.target });
      }
      entries.push({ scheme, surface, role: 'border-strong', ratio: contrast(roles['border-strong'], roles.bg), required: BORDER_STRONG });
    }
  }
  return entries;
}

export function matrixFailures(theme: Theme): MatrixEntry[] {
  return contrastMatrix(theme).filter((entry) => entry.ratio < entry.required);
}
