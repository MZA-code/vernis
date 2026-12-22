/** Guarantee values and their order of strictness (docs/03 §1). */
import { isLiteral, type ArgValue } from '../resolve/validate.js';
import type { Span } from '../schema/diagnostics.js';
import type { RELAXABLE_RULES } from '../schema/keywords.js';
import type { Theme } from '../theme/generate.js';

export type RuleName = (typeof RELAXABLE_RULES)[number];

export interface ContrastValue {
  ratio: number;
  /** Set for `contrast AA|AAA`: axe-core uses `color-contrast-enhanced` for AAA. */
  level?: 'AA' | 'AAA';
}

export interface RuleValues {
  contrast: ContrastValue;
  fits: { min: number; max: number };
  /** In px. */
  tap: number;
  /** In px. */
  text: number;
  /** Contrast ratio between an interactive element and what surrounds it. */
  distinct: number;
  'only-theme-values': true;
  'reduced-motion': true;
}

/** A rule's value, with the text that declared it (`contrast AA`, `text >= xs`) and where. */
export interface Setting<R extends RuleName = RuleName> {
  value: RuleValues[R];
  label: string;
  span?: Span;
}

export type GuaranteeSet = { [R in RuleName]?: Setting<R> };

export const LEVEL_RATIO = { AA: 4.5, AAA: 7 } as const;
/** What a level asks of large text (WCAG); a numeric ratio asks the same of every text. */
export const LEVEL_LARGE_RATIO = { AA: 3, AAA: 4.5 } as const;

/**
 * `distinct` alone: below this contrast, two backgrounds are the same color to the eye. The surfaces of
 * every generated theme are further apart (at least 1.04 between `base` and `raised`, D-073).
 */
export const SAME_COLOR = 1.02;

/** Ratio a contrast value asks of large text. */
export const largeRatio = (value: ContrastValue): number => (value.level ? LEVEL_LARGE_RATIO[value.level] : value.ratio);

/** Root font size assumed for rem and em (the reset does not change it). */
export const ROOT_PX = 16;

/** Converts a CSS length to px; undefined for relative units (`vw`, `%`, `ch`). */
export function lengthToPx(length: string): number | undefined {
  const match = /^(-?[0-9.]+)(px|rem|em)$/.exec(length);
  if (!match) return undefined;
  const value = Number(match[1]);
  return match[2] === 'px' ? value : value * ROOT_PX;
}

/** A theme step (`m`, `xs`), in px. A step that grows with the window counts for its smallest size, the only one it always has. */
export function stepToPx(theme: Theme, scale: 'space' | 'text' | 'radius', step: string): number | undefined {
  const token = (theme.tokens[scale] as Record<string, string>)[step];
  if (token === undefined) return step === '0' || step === 'none' ? 0 : undefined;
  return token === '0' ? 0 : lengthToPx(bounds(token)[0]);
}

/** Smallest and largest lengths of `clamp(MIN, …, MAX)` (D-091); a fixed length is both. */
function bounds(token: string): [string, string] {
  const match = /^clamp\(([^,]+),.*,\s*([^,]+)\)$/.exec(token);
  return match ? [match[1]!, match[2]!] : [token, token];
}

/** What a step is worth, for messages: `m = 16px`, `2xl = 48px to 72px`. */
export function stepText(theme: Theme, scale: 'space' | 'text' | 'radius', step: string): string {
  const px = (length: string) => `${Math.round((lengthToPx(length) ?? 0) * 100) / 100}px`;
  const [min, max] = bounds((theme.tokens[scale] as Record<string, string>)[step] ?? '0px');
  return `${step} = ${min === max ? px(min) : `${px(min)} to ${px(max)}`}`;
}

/**
 * Is `a` weaker than `b` anywhere? For `contrast`, on normal text or on large text: `contrast AA`
 * asks 3 of large text, so it is weaker than `contrast >= 4.5` (R-020, D-067).
 */
export function weaker<R extends RuleName>(rule: R, a: RuleValues[R], b: RuleValues[R]): boolean {
  switch (rule) {
    case 'contrast': {
      const x = a as ContrastValue;
      const y = b as ContrastValue;
      return x.ratio < y.ratio || largeRatio(x) < largeRatio(y);
    }
    case 'fits': {
      const x = a as RuleValues['fits'];
      const y = b as RuleValues['fits'];
      return x.min > y.min || x.max < y.max;
    }
    case 'tap':
    case 'text':
    case 'distinct':
      return (a as number) < (b as number);
    default:
      return false;
  }
}

/** The stricter of two values. For `fits`, the union of both ranges. */
export function stricter<R extends RuleName>(rule: R, a: Setting<R>, b: Setting<R>): Setting<R> {
  if (rule === 'fits') {
    const x = a.value as RuleValues['fits'];
    const y = b.value as RuleValues['fits'];
    if (!weaker('fits', x, y)) return a;
    if (!weaker('fits', y, x)) return b;
    const min = Math.min(x.min, y.min);
    const max = Math.max(x.max, y.max);
    return { value: { min, max } as RuleValues[R], label: `fits ${min}..${max}`, ...(b.span ? { span: b.span } : {}) };
  }
  if (rule === 'contrast' && weaker(rule, a.value, b.value) && weaker(rule, b.value, a.value)) {
    // Each one stricter somewhere (`contrast AAA`: 7 and 4.5 for large text; `contrast >= 5`): the
    // higher ratio for every text holds both.
    const ratio = Math.max((a.value as ContrastValue).ratio, (b.value as ContrastValue).ratio);
    return { value: { ratio } as RuleValues[R], label: `contrast >= ${ratio}`, ...(b.span ? { span: b.span } : {}) };
  }
  return weaker(rule, a.value, b.value) ? b : a;
}

/** Reads the value of a guarantee declaration (`contrast AA`, `tap >= 44px`…). Undefined if not a relaxable rule. */
export function ruleValue(keyword: string, values: ReadonlyMap<string, ArgValue>, theme: Theme): { rule: RuleName; value: RuleValues[RuleName] } | undefined {
  switch (keyword) {
    case 'contrast': {
      const level = values.get('level') as 'AA' | 'AAA' | undefined;
      if (level) return { rule: 'contrast', value: { ratio: LEVEL_RATIO[level], level } };
      return { rule: 'contrast', value: { ratio: Number(values.get('ratio')) } };
    }
    case 'fits': {
      const [min, max] = values.get('range') as [number, number];
      return { rule: 'fits', value: { min, max } };
    }
    case 'tap': {
      const px = lengthToPx(String(values.get('min')));
      return px === undefined ? undefined : { rule: 'tap', value: px };
    }
    case 'text': {
      const min = values.get('min');
      if (min === undefined) return undefined;
      const px = isLiteral(min) ? lengthToPx(min.literal) : (stepToPx(theme, 'text', String(min)) ?? lengthToPx(String(min)));
      return px === undefined ? undefined : { rule: 'text', value: px };
    }
    case 'distinct':
      return { rule: 'distinct', value: values.has('ratio') ? Number(values.get('ratio')) : SAME_COLOR };
    case 'only-theme-values':
      return { rule: 'only-theme-values', value: true };
    case 'reduced-motion':
      return { rule: 'reduced-motion', value: true };
    default:
      return undefined;
  }
}

/** Built-in set of docs/03 §1.1. */
export function builtinSet(theme: Theme): GuaranteeSet {
  return {
    contrast: { value: { ratio: 4.5, level: 'AA' }, label: 'contrast AA' },
    fits: { value: { min: 320, max: 1920 }, label: 'fits 320..1920' },
    tap: { value: 44, label: 'tap >= 44px' },
    text: { value: stepToPx(theme, 'text', 'xs') ?? 10, label: 'text >= xs' },
    distinct: { value: SAME_COLOR, label: 'distinct' },
    'only-theme-values': { value: true, label: 'only-theme-values' },
    'reduced-motion': { value: true, label: 'reduced-motion' },
  };
}
