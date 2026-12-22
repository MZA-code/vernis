/**
 * Static guarantees (docs/03 §3) and policy rules (docs/03 §5), checked on the source and on the
 * compiled CSS. Each diagnostic points at the faulty text and, when possible, carries a fix.
 */
import { gzipSync } from 'node:zlib';
import { differenceEuclidean, parse, type Color as CuloriColor } from 'culori';
import { countRawLines } from '../compile/rules.js';
import type { Declaration, RawBlock, TopNode } from '../parser/ast.js';
import { isLiteral, matchArgs, type MatchedArg } from '../resolve/validate.js';
import { diagnostic, replaceFix, type Diagnostic, type Fix, type Pos, type Span } from '../schema/diagnostics.js';
import { isExtraAccent, isTone, POLICY_SCALES, SCALES, type ScaleName } from '../schema/scales.js';
import { css as colorCss } from '../theme/color.js';
import { TEXT_ROLES, type Theme } from '../theme/generate.js';
import { rawDeclarations, type RawDeclaration } from './raw.js';
import type { Guarantees } from './resolve.js';
import type { GuaranteeSet } from './values.js';
import { lengthToPx, stepToPx } from './values.js';
import { compareText } from '../util/text.js';
import { declarations, elements, ownerFields, ownerName, rawBlocks, type Element } from './walk.js';

export interface StaticInput {
  nodes: readonly TopNode[];
  theme: Theme;
  guarantees: Guarantees;
  /** Minified CSS, for `css-budget`. */
  minified?: string;
  /** Printed size of each component's rules, to name the heaviest ones. */
  componentBytes?: Readonly<Record<string, number>>;
}

export function checkStatic(input: StaticInput): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const policy = readPolicy(input.nodes);
  const interactive = interactiveComponents(input.nodes);
  const raws: RawUse[] = [];

  for (const element of elements(input.nodes)) {
    const set = guaranteesOf(input.guarantees, element);
    for (const decl of declarations(element.body)) {
      const matched = matchArgs(decl, element.context);
      if (!matched) continue;
      for (const arg of matched.args) {
        if (isLiteral(arg.value)) {
          // A policy restriction applies to literals too: `relax only-theme-values` cannot loosen it (R-004, D-055).
          const restricted = policyLiteral(arg, decl, element, policy, input.theme);
          if (restricted) diagnostics.push(restricted);
          else if (set['only-theme-values']) diagnostics.push(literalValue(arg, decl, element, input.theme, policy));
          continue;
        }
        const scale = scaleOf(arg, decl);
        if (scale) diagnostics.push(...policyValue(arg, scale, element, policy, input.theme));
      }
    }
    for (const raw of rawBlocks(element.body)) {
      raws.push({ raw, element });
      if (set['reduced-motion']) diagnostics.push(...motion(raw, element));
      if (element.owner.component && interactive.has(element.owner.component.name)) diagnostics.push(...focusRemoved(raw, element));
    }
  }
  diagnostics.push(...rawUsage(raws));
  diagnostics.push(...rawMax(input.nodes, policy));
  const budget = cssBudget(input);
  if (budget) diagnostics.push(budget);
  return diagnostics;
}

function guaranteesOf(guarantees: Guarantees, element: Element): GuaranteeSet {
  if (element.owner.component) return guarantees.components.get(element.owner.component.name) ?? guarantees.base;
  if (element.owner.target) return guarantees.targets.get(element.owner.target) ?? guarantees.base;
  return guarantees.base;
}

// ------------------------------------------------------------ only-theme-values (VRN400)

function literalValue(arg: MatchedArg, decl: Declaration, element: Element, theme: Theme, policy: Policy): Diagnostic {
  const literal = (arg.value as { literal: string }).literal;
  // The fix never offers a step that the policy would refuse in turn.
  const nearest = nearestStep(arg, literal, theme, (scale, step) => usable(scale, step, policy, element.owner.component?.name));
  const fix: Fix[] = nearest ? [{ ...replaceFix(`Replace ${literal} with ${nearest.step}`, arg.span, nearest.step), result: nearest.result }] : [];
  const hint = nearest ? ` Nearest theme value: \`${nearest.step}\` (${nearest.result}).` : '';
  return diagnostic(
    'VRN400',
    `Literal value \`${literal}\` in \`${decl.keyword}\` (${ownerName(element)}): use a theme value.${hint} To keep it, add \`relax only-theme-values "<reason>"\` to the component's ensures.`,
    { span: arg.span, fix, ...ownerFields(element) },
  );
}

const SCALE_TOKENS: Partial<Record<ScaleName, 'space' | 'text' | 'radius'>> = { SPACE: 'space', SIZE: 'text', RADIUS: 'radius' };

type Allowed = (scale: ScaleName, step: string) => boolean;

function nearestStep(arg: MatchedArg, literal: string, theme: Theme, allowed: Allowed = () => true): { step: string; result: string } | undefined {
  const scale = arg.type.t === 'scale' ? arg.type.scale : undefined;
  if (!scale) return undefined;
  if (scale === 'ROLE') return nearestRole(literal, theme, (role) => allowed('ROLE', role));
  const tokens = SCALE_TOKENS[scale];
  const px = lengthToPx(literal);
  if (!tokens || px === undefined) return undefined;
  let best: { step: string; px: number } | undefined;
  for (const step of SCALES[scale]) {
    if (!allowed(scale, step)) continue;
    const value = stepToPx(theme, tokens, step);
    if (value === undefined) continue;
    if (!best || Math.abs(value - px) < Math.abs(best.px - px)) best = { step, px: value };
  }
  return best && { step: best.step, result: `${best.step} = ${round(best.px)}px` };
}

/** The text role whose light value (on `base`) is closest to the literal color, in OKLCH. */
export function nearestRole(literal: string, theme: Theme, allowed: (role: string) => boolean = () => true): { step: string; result: string } | undefined {
  const target = parse(literal);
  if (!target) return undefined;
  const distance = differenceEuclidean('oklch');
  let best: { role: string; d: number; value: string } | undefined;
  for (const role of TEXT_ROLES) {
    if (theme.imported && !theme.imported.roles.has(role)) continue;
    if (!allowed(role)) continue;
    const value = colorCss(theme.light.surfaces.base[role]);
    const d = distance(target, parse(value) as CuloriColor);
    if (!best || d < best.d) best = { role, d, value };
  }
  return best && { step: best.role, result: `${best.role} = ${best.value}` };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// ------------------------------------------------------------ raw blocks (VRN406, VRN401, VRN405, VRN408)

interface RawUse {
  raw: RawBlock;
  element: Element;
}

/** One warning per file, at its first raw block, with the position of each (D-086). */
function rawUsage(uses: readonly RawUse[]): Diagnostic[] {
  const files = new Map<string, RawUse[]>();
  for (const use of uses) files.set(use.raw.span.file, [...(files.get(use.raw.span.file) ?? []), use]);
  return [...files.values()].map((list) => {
    const { raw, element } = list[0]!;
    const lines = list.reduce((sum, use) => sum + countRawLines(use.raw.css), 0);
    const size = `${lines} line${lines === 1 ? '' : 's'}`;
    const where =
      list.length === 1
        ? `${ownerName(element)} (${size})`
        : `${list.length} blocks (${size}): ${list.map((use) => `${ownerName(use.element)} ${use.raw.span.start.line}:${use.raw.span.start.col}`).join(', ')}`;
    const effect = 'theme values and policy scales are not checked inside';
    return diagnostic('VRN406', `Raw CSS in ${where}${list.length === 1 ? `: ${effect} it` : `; ${effect} them`}. Prefer the vocabulary when it covers the need.`, {
      span: raw.span,
      ...(list.length === 1 ? ownerFields(element) : {}),
    });
  });
}

/** Longest duration (ms) that counts as no motion: `0.01ms` is a common way to neutralize it. */
const NO_MOTION_MS = 1;

const family = (d: RawDeclaration): 'transition' | 'animation' | undefined => {
  const name = /^(?:-webkit-|-moz-|-o-)?(transition|animation)(?:-|$)/.exec(d.property)?.[1];
  return name as 'transition' | 'animation' | undefined;
};

/** True when a `transition…` or `animation…` declaration moves nothing: `none`, or no duration above 1 ms. */
function still(d: RawDeclaration): boolean {
  if (d.value === 'none') return true;
  // `transition: color` has no duration, hence no motion; the other longhands are judged by `none` only.
  if (!/^(?:-\w+-)?(?:transition|animation)(?:-duration)?$/.test(d.property) || d.value.includes('var(')) return false;
  const times = [...d.value.matchAll(/(?<![\w.#-])(\d*\.?\d+)(ms|s)\b/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1));
  return times.every((ms) => ms <= NO_MOTION_MS);
}

/** `rest`, under reduced motion, wins over `moving` on the same elements: same rule, later or `!important`. */
function neutralizes(rest: RawDeclaration, moving: RawDeclaration): boolean {
  if (!rest.reduced || !still(rest) || family(rest) !== family(moving)) return false;
  if (!/^(?:-\w+-)?(?:transition|animation)(?:-duration|-name|-property)?$/.test(rest.property)) return false;
  if (rest.selectors.join('|') !== moving.selectors.join('|') || !rest.conditions.every((c) => moving.conditions.includes(c))) return false;
  return rest.important === moving.important ? rest.start > moving.start : rest.important;
}

function motion(raw: RawBlock, element: Element): Diagnostic[] {
  const all = rawDeclarations(raw);
  // An empty `@media (prefers-reduced-motion: reduce) { }`, or one for another property, neutralizes nothing (A-007).
  const moving = all.filter((d) => family(d) && !d.reduced && !d.noPreference && !still(d) && !all.some((rest) => neutralizes(rest, d)));
  const first = moving[0];
  if (!first) return [];
  const written = first.text.slice(0, first.text.indexOf(':')).trim();
  return [
    diagnostic('VRN401', `\`${written}\` in raw CSS of ${ownerName(element)} is not neutralized under prefers-reduced-motion.`, {
      span: rawSpan(raw, first.start, first.start + written.length),
      fix: [reducedMotionFix(raw, moving)],
      ...ownerFields(element),
    }),
  ];
}

/**
 * Inserts `@media (prefers-reduced-motion: reduce) { … }` (nested, lowered by Lightning CSS) at the
 * end of the raw block, with the nested rules that hold the motion.
 */
function reducedMotionFix(raw: RawBlock, moving: readonly RawDeclaration[]): Fix {
  const rules = new Map<string, { selectors: string[]; important: boolean }>();
  for (const d of moving) {
    const key = d.selectors.join('|');
    rules.set(key, { selectors: d.selectors, important: (rules.get(key)?.important ?? false) || d.important });
  }
  const bodies = [...rules.values()].map(({ selectors, important }) => {
    const flag = important ? ' !important' : '';
    return selectors.reduceRight((inner, selector) => `${selector} { ${inner} }`, `transition: none${flag}; animation: none${flag};`);
  });
  const rule = `@media (prefers-reduced-motion: reduce) { ${bodies.join(' ')} }`;
  const label = 'Neutralize motion under prefers-reduced-motion';
  const css = raw.css;
  const lastNewline = css.lastIndexOf('\n');
  // A last declaration without `;` would swallow the rule inserted after it.
  const open = /[^;{}\s]\s*$/.test(css) ? ';' : '';
  if (lastNewline < 0 || open) {
    const at = rawPos(raw, css.trimEnd().length);
    return { label, edits: [{ file: raw.span.file, range: { start: at, end: at }, newText: `${open} ${rule}` }] };
  }
  const indent = /^[ \t]*/.exec(css.split(/\r?\n/).find((line) => line.trim() !== '') ?? '')?.[0] ?? '  ';
  const at = rawPos(raw, lastNewline + 1);
  return { label, edits: [{ file: raw.span.file, range: { start: at, end: at }, newText: `${indent}${rule}\n` }] };
}

/** True when a normalized color value is fully transparent. */
const invisible = (value: string): boolean => value.split(/\s+(?![^(]*\))/).some((token) => parse(token)?.alpha === 0);

const OUTLINE_STYLE = /(?<![\w-])(auto|solid|dashed|dotted|double|groove|ridge|inset|outset)(?![\w-])/;

/** A `var()` whose value is not known here; the colors of the theme (`--v-…`) are. */
const unknownVar = (value: string): boolean => /var\((?!--v-)/.test(value);

/** The style or the width of the outline comes from a variable, which may hold `none` or `0` (A-028). */
function mayRemoveOutline({ property, value }: RawDeclaration): boolean {
  if (!unknownVar(value)) return false;
  return property === 'outline' ? !OUTLINE_STYLE.test(value) : property === 'outline-style' || property === 'outline-width';
}

/** The declaration leaves the element without a visible outline. */
function removesOutline({ property, value }: RawDeclaration): boolean {
  switch (property) {
    case 'all':
      // `revert-layer` gives back the ring of `interactive`; the others leave no outline of the element's own.
      return value !== 'revert-layer' && value !== 'revert';
    case 'outline':
      if (value === 'revert' || value === 'revert-layer') return false;
      // Without a style (`outline: red`), the shorthand sets it to `none`.
      return value.split(/\s+/).some((w) => /^(none|0|unset|initial|inherit)$/.test(w)) || invisible(value) || (!OUTLINE_STYLE.test(value) && !unknownVar(value));
    case 'outline-style':
      return /^(none|unset|initial|inherit)$/.test(value);
    case 'outline-width':
      return value === '0';
    case 'outline-color':
      return invisible(value);
    default:
      return false;
  }
}

function focusRemoved(raw: RawBlock, element: Element): Diagnostic[] {
  return rawDeclarations(raw)
    .filter((d) => removesOutline(d) || mayRemoveOutline(d))
    .map((d) => {
      // The fix removes the whole declaration, `outline: 0 solid red;` included (R-011).
      const span = rawSpan(raw, d.start, d.end);
      const text = d.text.replace(/\s*!\s*important$/i, '').replace(/\s*:\s*/, ': ');
      if (!removesOutline(d)) {
        const message = `\`${text}\` in raw CSS may remove the focus ring that \`interactive\` gives ${ownerName(element)}: the variable may hold \`none\` or \`0\`. Write the style and the width, and keep the variable for the color: \`outline: 2px solid var(…)\`.`;
        return diagnostic('VRN408', message, { span, ...ownerFields(element) });
      }
      return diagnostic('VRN405', `\`${text}\` in raw CSS removes the focus ring that \`interactive\` gives ${ownerName(element)}.`, {
        span,
        fix: [replaceFix(`Remove ${text}`, span, '')],
        ...ownerFields(element),
      });
    });
}

function interactiveComponents(nodes: readonly TopNode[]): Set<string> {
  const result = new Set<string>();
  for (const element of elements(nodes)) {
    if (element.owner.component && declarations(element.body).some((d) => d.keyword === 'interactive')) result.add(element.owner.component.name);
  }
  return result;
}

/** Source position of an offset in the raw CSS (lines and code-point columns). */
function rawPos(raw: RawBlock, offset: number): Pos {
  const before = [...raw.css.slice(0, offset)];
  let line = raw.cssStart.line;
  let col = raw.cssStart.col;
  for (let i = 0; i < before.length; i++) {
    const ch = before[i]!;
    if (ch === '\r' && before[i + 1] === '\n') continue;
    if (ch === '\n' || ch === '\r') {
      line++;
      col = 1;
    } else {
      col++;
    }
  }
  return { line, col };
}

function rawSpan(raw: RawBlock, start: number, end: number): Span {
  return { file: raw.span.file, start: rawPos(raw, start), end: rawPos(raw, end) };
}

// ------------------------------------------------------------ policies (VRN600, VRN601, VRN602)

interface Policy {
  /** Allowed values per scale (intersection of every `only`). */
  only: Map<ScaleName, { values: Set<string>; label: string }>;
  /** Reserved values per scale: value → components. */
  reserved: Map<ScaleName, Map<string, { components: Set<string>; label: string }>>;
  rawMax?: { max: number; label: string; span: Span };
}

/** Values that mean "nothing": always allowed by `only` (D-045). */
const NEUTRAL: Partial<Record<ScaleName, string>> = { SPACE: '0', RADIUS: 'none', SURFACE: 'none' };

function readPolicy(nodes: readonly TopNode[]): Policy {
  const policy: Policy = { only: new Map(), reserved: new Map() };
  for (const node of nodes) {
    if (node.type !== 'policy') continue;
    for (const decl of declarations(node.body)) {
      const matched = matchArgs(decl, 'policy');
      if (!matched) continue;
      const text = [decl.keyword, ...decl.args.map((a) => (a.kind === 'BLOCK' ? '{…}' : a.text))].join(' ');
      if (decl.keyword === 'raw') {
        policy.rawMax = { max: Number(matched.values.get('max')), label: text, span: decl.span };
        continue;
      }
      const scale = POLICY_SCALES[decl.keyword];
      if (!scale) continue;
      const values = matched.values.get('values') as string[] | undefined;
      if (values) {
        const previous = policy.only.get(scale);
        const allowed = new Set(values.filter((v) => !previous || previous.values.has(v)));
        policy.only.set(scale, { values: allowed, label: previous ? `${previous.label}; ${text}` : text });
      }
      const value = matched.values.get('value') as string | undefined;
      const components = matched.values.get('components') as string[] | undefined;
      if (value && components) {
        const byValue = policy.reserved.get(scale) ?? new Map<string, { components: Set<string>; label: string }>();
        byValue.set(value, { components: new Set(components), label: text });
        policy.reserved.set(scale, byValue);
      }
    }
  }
  return policy;
}

function scaleOf(arg: MatchedArg, decl: Declaration): ScaleName | undefined {
  // `border danger` paints the `danger` role: the `color` rules of the policy cover it (D-089).
  if (decl.keyword === 'border' && isTone(arg.value)) return 'ROLE';
  return arg.type.t === 'scale' && typeof arg.value === 'string' ? arg.type.scale : undefined;
}

function usable(scale: ScaleName, value: string, policy: Policy, component: string | undefined): boolean {
  const only = policy.only.get(scale);
  if (only && !only.values.has(value) && NEUTRAL[scale] !== value) return false;
  const reserved = policy.reserved.get(scale)?.get(value);
  return !reserved || (component !== undefined && reserved.components.has(component));
}

/**
 * A tone surface carries a meaning: neither replaced by another value, nor suggested for one (D-089).
 * An extra accent is only suggested for another one (D-090).
 */
const mayReplace = (value: string, candidate: string): boolean => !isTone(value) && !isTone(candidate) && (!isExtraAccent(candidate) || isExtraAccent(value));

/** The usable value closest in the scale's order (lower first on a tie). */
function nearestUsable(scale: ScaleName, value: string, policy: Policy, component: string | undefined): string | undefined {
  const steps = SCALES[scale];
  const index = steps.indexOf(value);
  for (let d = 1; d < steps.length; d++) {
    for (const candidate of [steps[index - d], steps[index + d]]) {
      if (candidate !== undefined && (scale !== 'SURFACE' || mayReplace(value, candidate)) && candidate !== NEUTRAL[scale] && usable(scale, candidate, policy, component)) return candidate;
    }
  }
  return undefined;
}

function policyValue(arg: MatchedArg, scale: ScaleName, element: Element, policy: Policy, theme: Theme): Diagnostic[] {
  const value = arg.value as string;
  const component = element.owner.component?.name;
  const only = policy.only.get(scale);
  const reserved = policy.reserved.get(scale)?.get(value);
  let code: 'VRN600' | 'VRN601';
  let message: string;
  if (only && !only.values.has(value) && NEUTRAL[scale] !== value) {
    code = 'VRN600';
    message = `\`${value}\` is not allowed by the policy (\`${only.label}\`) in ${ownerName(element)}.`;
  } else if (reserved && !(component !== undefined && reserved.components.has(component))) {
    code = 'VRN601';
    message = `\`${value}\` is reserved by the policy (\`${reserved.label}\`): ${ownerName(element)} cannot use it.`;
  } else {
    return [];
  }
  // The tone of a `border` is not on the ROLE scale itself: the gray border replaces it.
  const replacement = arg.type.t === 'scale' ? nearestUsable(scale, value, policy, component) : 'strong';
  const fix: Fix[] = [];
  if (replacement) {
    const tokens = SCALE_TOKENS[scale];
    const px = tokens ? stepToPx(theme, tokens, replacement) : undefined;
    fix.push({ ...replaceFix(`Replace ${value} with ${replacement}`, arg.span, replacement), ...(px !== undefined ? { result: `${replacement} = ${round(px)}px` } : {}) });
  }
  const hint = replacement ? ` Nearest allowed value: \`${replacement}\`.` : ' No other value of this scale is allowed here: change the policy, or remove the declaration.';
  return [diagnostic(code, `${message}${hint}`, { span: arg.span, fix, ...ownerFields(element) })];
}

/** A literal on a scale that the policy restricts with `only` (VRN600), relaxed or not (R-004, D-055). */
function policyLiteral(arg: MatchedArg, decl: Declaration, element: Element, policy: Policy, theme: Theme): Diagnostic | undefined {
  const scale = arg.type.t === 'scale' ? arg.type.scale : undefined;
  const only = scale ? policy.only.get(scale) : undefined;
  if (!scale || !only) return undefined;
  const literal = (arg.value as { literal: string }).literal;
  const nearest = nearestStep(arg, literal, theme, (s, step) => usable(s, step, policy, element.owner.component?.name));
  const fix: Fix[] = nearest ? [{ ...replaceFix(`Replace ${literal} with ${nearest.step}`, arg.span, nearest.step), result: nearest.result }] : [];
  const hint = nearest ? ` Nearest allowed value: \`${nearest.step}\` (${nearest.result}).` : ' Use one of the allowed values.';
  return diagnostic(
    'VRN600',
    `Literal value \`${literal}\` in \`${decl.keyword}\` (${ownerName(element)}) is not allowed by the policy (\`${only.label}\`): a policy restriction applies to literal values too, even with \`relax only-theme-values\`.${hint}`,
    { span: arg.span, fix, ...ownerFields(element) },
  );
}

function rawMax(nodes: readonly TopNode[], policy: Policy): Diagnostic[] {
  const limit = policy.rawMax;
  if (!limit) return [];
  const byOwner = new Map<object, { name: string; fields: ReturnType<typeof ownerFields>; blocks: RawBlock[] }>();
  for (const element of elements(nodes)) {
    const key = element.owner.component ?? element.owner.target ?? element.owner.page!;
    const entry = byOwner.get(key) ?? { name: ownerName({ owner: element.owner }), fields: ownerFields({ owner: element.owner }), blocks: [] };
    entry.blocks.push(...rawBlocks(element.body));
    byOwner.set(key, entry);
  }
  const result: Diagnostic[] = [];
  for (const { name, fields, blocks } of byOwner.values()) {
    const lines = blocks.reduce((sum, raw) => sum + countRawLines(raw.css), 0);
    if (lines <= limit.max || blocks.length === 0) continue;
    result.push(
      diagnostic('VRN602', `${name} has ${lines} line${lines === 1 ? '' : 's'} of raw CSS; the policy allows ${limit.max} (\`${limit.label}\`). Express it with the vocabulary, or change the policy.`, {
        span: blocks[0]!.span,
        ...fields,
      }),
    );
  }
  return result;
}

// ------------------------------------------------------------ css-budget (VRN402)

function cssBudget(input: StaticInput): Diagnostic | undefined {
  const budget = input.guarantees.project.cssBudget;
  if (!budget || input.minified === undefined) return undefined;
  const size = gzipSync(Buffer.from(input.minified), { level: 9 }).length;
  if (size <= budget.bytes) return undefined;
  const heaviest = Object.entries(input.componentBytes ?? {})
    .sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))
    .slice(0, 3)
    .map(([name, bytes]) => `${name} (${bytes} bytes)`);
  const list = heaviest.length > 0 ? ` Heaviest components (uncompressed): ${heaviest.join(', ')}.` : '';
  const d = diagnostic('VRN402', `CSS is ${size} bytes gzipped, over the budget of ${budget.bytes} bytes (\`${budget.label}\`).${list}`, { span: budget.span });
  d.measured = size;
  d.expected = `<= ${budget.bytes}`;
  return d;
}

