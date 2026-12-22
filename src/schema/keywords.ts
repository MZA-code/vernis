/**
 * Keyword schema, by context (docs/02 §4, docs/08 §3). Single source of truth for signatures:
 * the validator, the documentation and the agent skill derive from it.
 */
import { EXTRA_ACCENT, POLICY_SCALES, SCALES, TONE, type ScaleName } from './scales.js';

export type Context =
  | 'theme'
  | 'fonts'
  | 'theme-from'
  | 'policy'
  | 'defaults'
  | 'ensures'
  | 'page'
  | 'component'
  | 'part'
  | 'variant'
  | 'state'
  | 'target';

export type ValueType =
  /** A scale step; a literal LENGTH (or HEX for ROLE) is accepted too and flagged by `only-theme-values`. */
  | { t: 'scale'; scale: ScaleName }
  | { t: 'enum'; values: readonly string[] }
  /** `px` bounds apply to px and rem (16px per rem), R-008. */
  | { t: 'length'; units?: readonly string[]; minPx?: number; maxPx?: number }
  /** A HEX color (the brand color of the theme). */
  | { t: 'color' }
  | { t: 'number'; min?: number; max?: number; integer?: boolean }
  | { t: 'ratio' }
  | { t: 'range' }
  | { t: 'string' }
  | { t: 'bytes' }
  | { t: 'block'; context: Context }
  /** Any identifier (component names, rule names checked elsewhere). */
  | { t: 'ident' }
  /** A token path or a string (`map` sources). */
  | { t: 'source' }
  | { t: 'union'; of: readonly ValueType[] };

export type Slot =
  /** Positional value, matched by type, in any order. */
  | { kind: 'value'; name: string; type: ValueType; required?: boolean }
  /** `key value` pair, in any order. */
  | { kind: 'key'; key: string; type: ValueType; required?: boolean }
  /** Bare word, in any order. */
  | { kind: 'flag'; key: string }
  /** Fixed word or comparator, only in `sequence` forms. */
  | { kind: 'literal'; text: string }
  /** Remaining arguments, only last in `sequence` forms. */
  | { kind: 'rest'; name: string; type: ValueType; min: number };

export interface Form {
  /** `free`: values, keys and flags in any order. `sequence`: slots in order. */
  mode: 'free' | 'sequence';
  slots: readonly Slot[];
  /** Selects this form among several (first match wins); defaults to always. */
  match?: (argTexts: readonly string[]) => boolean;
  /** Extra constraint on the matched slots; returns an error message, or undefined if valid. */
  check?: (matched: ReadonlyMap<string, unknown>) => string | undefined;
  /** Signature as shown to users and agents. */
  usage: string;
}

export interface KeywordSpec {
  name: string;
  contexts: readonly Context[];
  forms: readonly Form[];
  summary: string;
  example: string;
  /** 1 = described for design but not available in v0 (`VRN105`). */
  since: 0 | 1;
  /** Diagnostic code used when a required argument is missing (default VRN202). */
  missingCode?: 'VRN210';
}

// ---------------------------------------------------------------- helpers

const scale = (name: ScaleName): ValueType => ({ t: 'scale', scale: name });
const oneOf = (...values: string[]): ValueType => ({ t: 'enum', values });
const LENGTH: ValueType = { t: 'length' };
const SPACE = scale('SPACE');
const ALIGN = oneOf('start', 'center', 'end', 'stretch');

const STYLE: readonly Context[] = ['component', 'part', 'variant', 'state', 'target'];
const GUARANTEE: readonly Context[] = ['ensures', 'defaults', 'policy'];
const PROJECT: readonly Context[] = ['defaults', 'policy'];

const firstIs = (text: string) => (args: readonly string[]) => args[0] === text;
const secondIs = (text: string) => (args: readonly string[]) => args[1] === text;

function free(usage: string, slots: Slot[], check?: Form['check']): Form {
  return check ? { mode: 'free', slots, usage, check } : { mode: 'free', slots, usage };
}

function sequence(usage: string, slots: Slot[], match?: Form['match']): Form {
  return match ? { mode: 'sequence', slots, usage, match } : { mode: 'sequence', slots, usage };
}

function kw(
  name: string,
  contexts: readonly Context[],
  forms: Form[],
  summary: string,
  example: string,
  extra: Partial<Pick<KeywordSpec, 'since' | 'missingCode'>> = {},
): KeywordSpec {
  return { name, contexts, forms, summary, example, since: extra.since ?? 0, ...(extra.missingCode ? { missingCode: extra.missingCode } : {}) };
}

const atLeastOne = (what: string) => (m: ReadonlyMap<string, unknown>) => (m.size === 0 ? `\`${what}\` needs at least one argument.` : undefined);

/** Rule names that `relax` accepts: the guarantee keywords as written in `ensures`. */
export const RELAXABLE_RULES = ['contrast', 'fits', 'tap', 'text', 'distinct', 'only-theme-values', 'reduced-motion'] as const;

/** Token formats of `theme from` (docs/05 §2); the v1 formats produce `VRN105`. */
export const TOKEN_FORMATS = ['dtcg', 'css-vars'] as const;
export const TOKEN_FORMATS_V1 = ['tailwind', 'style-dictionary'] as const;

/** Targets of `map` (docs/05 §2.1). */
export const MAP_ROLES = ['bg', 'fg', 'muted', 'accent', 'success', 'warning', 'danger', ...EXTRA_ACCENT];
export const MAP_SCALES: Record<string, readonly string[]> = {
  space: SCALES.SPACE,
  text: SCALES.SIZE,
  radius: SCALES.RADIUS,
  font: ['body', 'display', 'mono'],
};

/** A whole scale (`space`) needs a wildcard source (`spacing.*`), and a wildcard needs a whole scale (docs/05 §2.1). */
function checkMapTarget(m: ReadonlyMap<string, unknown>): string | undefined {
  const target = m.get('target');
  const source = m.get('source');
  if (typeof target !== 'string' || typeof source !== 'string') return undefined;
  const wildcard = source.endsWith('*');
  if (source.indexOf('*') !== source.length - 1 && source.includes('*')) return `Invalid map source \`${source}\`: the wildcard \`*\` is only allowed as the last segment (\`spacing.*\`, \`"--space-*"\`).`;
  if (target in MAP_SCALES && target !== 'font') {
    return wildcard ? undefined : `\`map ${source} -> ${target}\` maps a single token to a whole scale: use a wildcard (\`map spacing.* -> ${target}\`) or a step (\`map ${source} -> ${target}.m\`).`;
  }
  const [family, step, ...rest] = target.split('.');
  const valid = MAP_ROLES.includes(target) || (family !== undefined && step !== undefined && rest.length === 0 && MAP_SCALES[family]?.includes(step));
  if (!valid) return `Invalid map target \`${target}\`: use a role (${MAP_ROLES.join(', ')}), a scale (space, text, radius) or a step (space.m, text.xl, radius.s, font.body).`;
  return wildcard ? `The wildcard \`${source}\` maps several tokens: its target must be a whole scale (space, text or radius), not \`${target}\`.` : undefined;
}

function policyScaleForms(keyword: string): Form[] {
  const values = scale(POLICY_SCALES[keyword]!);
  return [
    sequence(`${keyword} only <values…>`, [{ kind: 'literal', text: 'only' }, { kind: 'rest', name: 'values', type: values, min: 1 }], firstIs('only')),
    sequence(
      `${keyword} <value> only in <components…>`,
      [
        { kind: 'value', name: 'value', type: values, required: true },
        { kind: 'literal', text: 'only' },
        { kind: 'literal', text: 'in' },
        { kind: 'rest', name: 'components', type: { t: 'ident' }, min: 1 },
      ],
      secondIs('only'),
    ),
  ];
}

// ---------------------------------------------------------------- keywords

export const KEYWORDS: readonly KeywordSpec[] = [
  // Layout
  kw('stack', STYLE, [free('stack [gap SPACE] [align start|center|end|stretch]', [{ kind: 'key', key: 'gap', type: SPACE }, { kind: 'key', key: 'align', type: ALIGN }])], 'Vertical stack.', 'stack gap m'),
  kw(
    'row',
    STYLE,
    [
      free('row [gap SPACE] [align start|center|end|stretch] [justify start|center|end|between] [wrap]', [
        { kind: 'key', key: 'gap', type: SPACE },
        { kind: 'key', key: 'align', type: ALIGN },
        { kind: 'key', key: 'justify', type: oneOf('start', 'center', 'end', 'between') },
        { kind: 'flag', key: 'wrap' },
      ]),
    ],
    'Horizontal row.',
    'row gap s justify between wrap',
  ),
  kw('grid', STYLE, [free('grid [min LENGTH] [gap SPACE]', [{ kind: 'key', key: 'min', type: LENGTH }, { kind: 'key', key: 'gap', type: SPACE }])], 'Fluid grid: columns of at least `min` (default 16rem).', 'grid min 16rem gap l'),
  kw('switch', STYLE, [free('switch at LENGTH [gap SPACE]', [{ kind: 'key', key: 'at', type: LENGTH, required: true }, { kind: 'key', key: 'gap', type: SPACE }])], 'Row, or column when its container is narrower than `at`.', 'switch at 48rem gap xl'),
  kw('center', STYLE, [free('center [max LENGTH] [pad SPACE]', [{ kind: 'key', key: 'max', type: LENGTH }, { kind: 'key', key: 'pad', type: SPACE }])], 'Centered content.', 'center max 72rem pad m'),

  // Box
  kw(
    'pad',
    STYLE,
    [
      free('pad SPACE | pad [x SPACE] [y SPACE]', [{ kind: 'value', name: 'all', type: SPACE }, { kind: 'key', key: 'x', type: SPACE }, { kind: 'key', key: 'y', type: SPACE }], (m) => {
        if (m.size === 0) return '`pad` needs a space value, or `x` and/or `y`.';
        if (m.has('all') && (m.has('x') || m.has('y'))) return 'Use either `pad SPACE` or `pad x SPACE y SPACE`, not both.';
        return undefined;
      }),
    ],
    'Inner spacing.',
    'pad x l y s',
  ),
  kw('surface', [...STYLE, 'page'], [free('surface base|raised|sunken|accent|accent2|accent3|accent4|accent5|inverse|success|warning|danger|none', [{ kind: 'value', name: 'surface', type: scale('SURFACE'), required: true }])], 'Background, shadow, text and local roles; accent2 to accent5: other hues (covers, avatars); tones: pale tints.', 'surface raised'),
  kw('radius', STYLE, [free('radius none|s|m|l|full', [{ kind: 'value', name: 'radius', type: scale('RADIUS'), required: true }])], 'Corner radius.', 'radius m'),
  kw(
    'border',
    STYLE,
    [
      free('border none|subtle|strong|success|warning|danger [top|bottom|start|end]', [
        { kind: 'value', name: 'border', type: oneOf('none', 'subtle', 'strong', ...TONE), required: true },
        { kind: 'value', name: 'side', type: oneOf('top', 'bottom', 'start', 'end') },
      ]),
    ],
    '1px border, gray or in a tone, on every side or one.',
    'border subtle bottom',
  ),
  kw('width', STYLE, [free('width fill|fit|LENGTH', [{ kind: 'value', name: 'width', type: { t: 'union', of: [oneOf('fill', 'fit'), LENGTH] }, required: true }])], 'Width.', 'width 3rem'),
  kw('min', STYLE, [free('min LENGTH', [{ kind: 'value', name: 'min', type: LENGTH, required: true }])], 'Minimum width.', 'min 12rem'),
  kw('max', STYLE, [free('max LENGTH', [{ kind: 'value', name: 'max', type: LENGTH, required: true }])], 'Maximum width.', 'max 40rem'),
  kw('ratio', STYLE, [free('ratio N/N', [{ kind: 'value', name: 'ratio', type: { t: 'ratio' }, required: true }])], 'Fixed aspect ratio.', 'ratio 16/9'),
  kw('scroll', STYLE, [free('scroll x', [{ kind: 'value', name: 'axis', type: oneOf('x'), required: true }])], 'Wide content (a table) scrolls inside; `fits` accepts it.', 'scroll x'),
  kw('bullets', STYLE, [free('bullets none', [{ kind: 'value', name: 'bullets', type: oneOf('none'), required: true }])], 'No markers nor indent.', 'bullets none'),

  // Text
  kw(
    'text',
    [...STYLE, 'page'],
    [
      free(
        'text [SIZE] [strong|medium|regular] [ROLE] [font body|display|mono] [align start|center|end]',
        [
          { kind: 'value', name: 'size', type: scale('SIZE') },
          { kind: 'value', name: 'weight', type: oneOf('strong', 'medium', 'regular') },
          { kind: 'value', name: 'role', type: scale('ROLE') },
          { kind: 'key', key: 'font', type: oneOf('body', 'display', 'mono') },
          { kind: 'key', key: 'align', type: oneOf('start', 'center', 'end') },
          // `wrap anywhere` on its own is the documented form; here for the sources that predate it (D-083).
          { kind: 'key', key: 'wrap', type: oneOf('anywhere') },
        ],
        atLeastOne('text'),
      ),
    ],
    'Text style.',
    'text xl strong',
  ),
  kw('wrap', STYLE, [free('wrap anywhere', [{ kind: 'value', name: 'wrap', type: oneOf('anywhere'), required: true }])], 'Breaks long words and URLs.', 'wrap anywhere'),
  kw('measure', STYLE, [free('measure [LENGTH]', [{ kind: 'value', name: 'measure', type: LENGTH }])], 'Maximum line length (default 65ch).', 'measure 40ch'),
  kw('truncate', STYLE, [free('truncate [lines N]', [{ kind: 'key', key: 'lines', type: { t: 'number', min: 1, integer: true } }])], 'Ellipsis after N lines (default 1).', 'truncate lines 2'),

  // Interaction
  kw('interactive', STYLE, [free('interactive', [])], 'Pointer, focus ring; `tap` size where centered.', 'interactive'),
  kw('lift', STYLE, [free('lift', [])], 'Shadow one level higher (max 3).', 'state hover { lift }'),

  // Theme (creation mode)
  kw('hue', ['theme'], [free('hue 0..360', [{ kind: 'value', name: 'hue', type: { t: 'number', min: 0, max: 360 }, required: true }])], 'Main hue.', 'hue 210'),
  kw('accent', ['theme'], [free('accent HEX', [{ kind: 'value', name: 'accent', type: { t: 'color' }, required: true }])], 'Brand color; also gives the default `hue`.', 'accent #0b6e4f'),
  kw('mood', ['theme'], [free('mood neutral|warm|cool|vivid|muted', [{ kind: 'value', name: 'mood', type: oneOf('neutral', 'warm', 'cool', 'vivid', 'muted'), required: true }])], 'Accent saturation and gray tint.', 'mood vivid'),
  kw('contrast', ['theme'], [free('contrast AA|AAA', [{ kind: 'value', name: 'level', type: oneOf('AA', 'AAA'), required: true }])], 'Contrast level guaranteed by construction.', 'contrast AA'),
  kw('scale', ['theme'], [free('scale 1.1..1.5', [{ kind: 'value', name: 'scale', type: { t: 'number', min: 1.1, max: 1.5 }, required: true }])], 'Type scale ratio.', 'scale 1.25'),
  kw('base', ['theme'], [free('base LENGTH (px or rem)', [{ kind: 'value', name: 'base', type: { t: 'length', units: ['px', 'rem'], minPx: 12, maxPx: 32 }, required: true }])], 'Size of text `m` (12 to 32px).', 'base 16px'),
  kw('density', ['theme'], [free('density compact|comfy|airy', [{ kind: 'value', name: 'density', type: oneOf('compact', 'comfy', 'airy'), required: true }])], 'Spacing scale.', 'density comfy'),
  kw('radius', ['theme'], [free('radius sharp|soft|round', [{ kind: 'value', name: 'radius', type: oneOf('sharp', 'soft', 'round'), required: true }])], 'Radius scale.', 'radius soft'),
  kw('fonts', ['theme'], [free('fonts { body …; display …; mono … }', [{ kind: 'value', name: 'fonts', type: { t: 'block', context: 'fonts' }, required: true }])], 'Font families.', 'fonts { body system; display "Fraunces" }'),
  kw('scheme', ['theme'], [free('scheme light|dark|auto', [{ kind: 'value', name: 'scheme', type: oneOf('light', 'dark', 'auto'), required: true }])], 'Light and dark modes.', 'scheme auto'),
  kw('explore', ['theme'], [free('explore <parameter> <values…>', [])], 'Generate and verify theme variants (v1).', 'explore hue 0..330 step 30', { since: 1 }),
  ...(['body', 'display'] as const).map((role) =>
    kw(role, ['fonts'], [free(`${role} system|serif|"<name>"`, [{ kind: 'value', name: 'family', type: { t: 'union', of: [oneOf('system', 'serif'), { t: 'string' }] }, required: true }])], `Font family for ${role} text.`, `${role} serif`),
  ),
  kw('mono', ['fonts'], [free('mono system|"<name>"', [{ kind: 'value', name: 'family', type: { t: 'union', of: [oneOf('system'), { t: 'string' }] }, required: true }])], 'Font family for mono text.', 'mono system'),

  // Token import (integration mode)
  kw(
    'map',
    ['theme-from'],
    [
      {
        mode: 'sequence',
        slots: [
          { kind: 'value', name: 'source', type: { t: 'source' }, required: true },
          { kind: 'literal', text: '->' },
          { kind: 'value', name: 'target', type: { t: 'union', of: [{ t: 'ident' }, { t: 'source' }] }, required: true },
        ],
        usage: 'map <token path or "--css-var"> -> <role|scale|scale.step>',
        check: checkMapTarget,
      },
    ],
    'Map design system tokens to Vernis roles and scales.',
    'map color.brand.600 -> accent',
  ),

  // Guarantees
  kw(
    'contrast',
    GUARANTEE,
    [
      sequence('contrast >= N', [{ kind: 'literal', text: '>=' }, { kind: 'value', name: 'ratio', type: { t: 'number', min: 1, max: 21 }, required: true }], firstIs('>=')),
      free('contrast AA|AAA', [{ kind: 'value', name: 'level', type: oneOf('AA', 'AAA'), required: true }]),
    ],
    'Measured text contrast.',
    'contrast AA',
  ),
  kw('fits', GUARANTEE, [free('fits MIN..MAX', [{ kind: 'value', name: 'range', type: { t: 'range' }, required: true }])], 'No horizontal overflow across the viewport range.', 'fits 320..1920'),
  kw('tap', GUARANTEE, [sequence('tap >= LENGTH', [{ kind: 'literal', text: '>=' }, { kind: 'value', name: 'min', type: LENGTH, required: true }])], 'Minimum tap target size.', 'tap >= 44px'),
  kw(
    'text',
    ['ensures', 'defaults'],
    [sequence('text >= SIZE|LENGTH', [{ kind: 'literal', text: '>=' }, { kind: 'value', name: 'min', type: { t: 'union', of: [scale('SIZE'), LENGTH] }, required: true }])],
    'Minimum text size.',
    'text >= xs',
  ),
  kw(
    'text',
    ['policy'],
    [
      sequence('text >= SIZE|LENGTH', [{ kind: 'literal', text: '>=' }, { kind: 'value', name: 'min', type: { t: 'union', of: [scale('SIZE'), LENGTH] }, required: true }], firstIs('>=')),
      ...policyScaleForms('text'),
    ],
    'Minimum text size, or allowed text sizes.',
    'text >= s',
  ),
  kw(
    'distinct',
    GUARANTEE,
    [
      sequence('distinct >= N', [{ kind: 'literal', text: '>=' }, { kind: 'value', name: 'ratio', type: { t: 'number', min: 1, max: 21 }, required: true }], firstIs('>=')),
      free('distinct', []),
    ],
    'An interactive element that paints a surface stands out from what surrounds it.',
    'distinct >= 3',
  ),
  kw('only-theme-values', GUARANTEE, [free('only-theme-values', [])], 'No literal color, spacing or size.', 'only-theme-values'),
  kw('reduced-motion', GUARANTEE, [free('reduced-motion', [])], 'Generated motion is neutralized under prefers-reduced-motion.', 'reduced-motion'),
  kw('css-budget', PROJECT, [free('css-budget BYTES', [{ kind: 'value', name: 'budget', type: { t: 'bytes' }, required: true }])], 'Maximum gzip size of the minified CSS.', 'css-budget 30kb'),
  kw('known-classes', PROJECT, [free('known-classes', [])], 'Every prefixed class in the pages exists.', 'known-classes'),
  kw('focus-visible', PROJECT, [free('focus-visible', [])], 'Interactive elements show a focus ring.', 'focus-visible'),
  kw(
    'relax',
    ['ensures', 'defaults'],
    [sequence('relax <rule> "<reason>"', [{ kind: 'value', name: 'rule', type: oneOf(...RELAXABLE_RULES), required: true }, { kind: 'value', name: 'reason', type: { t: 'string' }, required: true }])],
    'Remove or weaken a default guarantee, with a mandatory reason.',
    'relax fits "intentional horizontal scroll"',
    { missingCode: 'VRN210' },
  ),

  // Policy rules
  ...([
    ['space', 's m l'],
    ['radius', 's m'],
    ['surface', 'base raised'],
    ['color', 'fg muted accent'],
  ] as const).map(([name, values]) => kw(name, ['policy'], policyScaleForms(name), `Restrict or reserve values of the ${name} scale.`, `${name} only ${values}`)),
  kw('raw', ['policy'], [sequence('raw max N', [{ kind: 'literal', text: 'max' }, { kind: 'value', name: 'max', type: { t: 'number', min: 0, integer: true }, required: true }])], 'Maximum raw CSS lines per component.', 'raw max 0'),
];

/**
 * Keywords of another context that authors write in a style block out of CSS habit, with the style
 * keyword that does the job there (`VRN209` hint and fix, docs/04 §5).
 */
export const STYLE_INSTEAD: Readonly<Record<string, { keyword: string; hint: string }>> = {
  color: { keyword: 'text', hint: 'A text color is a role of `text` (`text danger`); a background comes from `surface`.' },
};

/** Block-level item keywords (docs/02 §6, "Structure d'un composant"). */
export const ITEM_KEYWORDS = ['part', 'variant', 'state', 'when', 'ensures', 'raw'] as const;

/** Top-level block keywords (docs/02 §2). */
export const TOP_KEYWORDS = ['theme', 'policy', 'defaults', 'page', 'target', 'use'] as const;

/** States allowed in `state <name> { }`. */
export const STATES = ['hover', 'focus', 'active', 'disabled', 'selected', 'expanded'] as const;

/**
 * Keywords that are also an everyday component name (`wrap { center max 72rem }`) and a flag (`row
 * wrap`): not reserved, and read as a declaration only when an argument follows (D-083).
 */
export const FREE_KEYWORDS: ReadonlySet<string> = new Set(['wrap']);

/** Names a component cannot take (docs/02 §4). */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([...TOP_KEYWORDS, ...ITEM_KEYWORDS, ...KEYWORDS.map((k) => k.name).filter((name) => !FREE_KEYWORDS.has(name))]);

/** The keyword spec valid in `context`, if any. */
export function findKeyword(name: string, context: Context): KeywordSpec | undefined {
  return KEYWORDS.find((spec) => spec.name === name && spec.contexts.includes(context));
}

/** True if `name` is a keyword in some context. */
export function isKeyword(name: string): boolean {
  return KEYWORDS.some((spec) => spec.name === name);
}

/** Keyword names valid in `context`, in schema order, without duplicates. */
export function keywordsIn(context: Context): string[] {
  return [...new Set(KEYWORDS.filter((spec) => spec.contexts.includes(context)).map((spec) => spec.name))];
}
