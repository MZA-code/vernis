import { converter, displayable, formatHex, wcagContrast, type Oklch } from 'culori';

/**
 * A color as emitted in the CSS: OKLCH rounded (L, C to 3 decimals, H to an integer) and inside
 * the sRGB gamut. Contrasts are always computed on these values (docs/04 §2).
 */
export interface Color {
  l: number;
  c: number;
  h: number;
}

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const toCulori = (color: Color): Oklch => ({ mode: 'oklch', l: color.l, c: color.c, h: color.h });

/**
 * Builds an emitted color: clamps L, reduces chroma until the color is in sRGB (deterministic
 * dichotomy, then 0.001 steps after rounding), rounds, and drops the hue when chroma is zero.
 */
export function color(l: number, c: number, h: number): Color {
  const lightness = round(Math.min(1, Math.max(0, l)), 3);
  const hue = ((Math.round(h) % 360) + 360) % 360;
  let chroma = Math.max(0, c);
  if (!displayable(toCulori({ l: lightness, c: chroma, h: hue }))) {
    let lo = 0;
    let hi = chroma;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (displayable(toCulori({ l: lightness, c: mid, h: hue }))) lo = mid;
      else hi = mid;
    }
    chroma = lo;
  }
  chroma = Math.floor(chroma * 1000) / 1000;
  while (chroma > 0 && !displayable(toCulori({ l: lightness, c: chroma, h: hue }))) chroma = round(chroma - 0.001, 3);
  return chroma === 0 ? { l: lightness, c: 0, h: 0 } : { l: lightness, c: chroma, h: hue };
}

/** A HEX color, precise enough to come back to the same HEX (the brand color of the theme). */
export function hexColor(hex: string): Color {
  const { l, c, h } = converter('oklch')(hex)!;
  return c < 0.0005 ? { l: round(l, 4), c: 0, h: 0 } : { l: round(l, 4), c: round(c, 4), h: round(h ?? 0, 2) };
}

/** `#rrggbb` of an emitted color. */
export const hexOf = (value: Color): string => formatHex(toCulori(value));

/** WCAG 2 contrast ratio between two emitted colors. */
export function contrast(a: Color, b: Color): number {
  return wcagContrast(toCulori(a), toCulori(b));
}

/** CSS text of an emitted color: `oklch(0.985 0.005 250)`. */
export function css(color: Color): string {
  return `oklch(${color.l} ${color.c} ${color.h})`;
}

export const WHITE: Color = { l: 1, c: 0, h: 0 };

/**
 * Moves lightness from `from` toward `to` and returns the color closest to `from` whose contrast
 * with `against` reaches `target`, or undefined if even `to` does not. Contrast must grow
 * monotonically along the way, which holds when `against` is on the other side of `from`.
 */
export function searchLightness(
  from: number,
  to: number,
  make: (l: number) => Color,
  against: Color,
  target: number,
): Color | undefined {
  const start = make(from);
  if (contrast(start, against) >= target) return start;
  const end = make(to);
  if (contrast(end, against) < target) return undefined;
  let fail = from;
  let pass = to;
  for (let i = 0; i < 20; i++) {
    const mid = (fail + pass) / 2;
    if (contrast(make(mid), against) >= target) pass = mid;
    else fail = mid;
  }
  // Rounding can move the candidate back below the target: step toward `to` until it passes.
  const step = to > from ? 0.001 : -0.001;
  let candidate = make(pass);
  for (let l = pass; contrast(candidate, against) < target; l += step) {
    if ((step > 0 && l > to) || (step < 0 && l < to)) return end;
    candidate = make(l);
  }
  return candidate;
}
