/** Theme scales (docs/02 §5). */

export const SPACE = ['0', '3xs', '2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl'] as const;
export const SIZE = ['xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl'] as const;
export const RADIUS = ['none', 's', 'm', 'l', 'full'] as const;
export const ROLE = ['fg', 'muted', 'accent', 'success', 'warning', 'danger'] as const;
/** Tones: a tinted surface, a colored border and a text role each (D-089). */
export const TONE = ['success', 'warning', 'danger'] as const;
export const SURFACE = ['base', 'raised', 'sunken', 'accent', 'inverse', ...TONE, 'none'] as const;

export const isTone = (value: unknown): value is (typeof TONE)[number] => (TONE as readonly unknown[]).includes(value);

export type ScaleName = 'SPACE' | 'SIZE' | 'RADIUS' | 'ROLE' | 'SURFACE';

export const SCALES: Record<ScaleName, readonly string[]> = { SPACE, SIZE, RADIUS, ROLE, SURFACE };

/** Scale names usable in policy rules (docs/03 §5). */
export const POLICY_SCALES: Record<string, ScaleName> = {
  space: 'SPACE',
  text: 'SIZE',
  radius: 'RADIUS',
  surface: 'SURFACE',
  color: 'ROLE',
};

/** Identifiers that start with a digit and are valid scale steps; any other such word is an unknown unit. */
export const DIGIT_STEPS: ReadonlySet<string> = new Set(
  [...SPACE, ...SIZE].filter((step) => /^[0-9]/.test(step) && step !== '0'),
);

/** Length units accepted by the lexer (docs/02 §3). */
export const LENGTH_UNITS = ['px', 'rem', 'em', 'ch', 'vw', 'vh', 'svh', 'dvh', '%'] as const;
