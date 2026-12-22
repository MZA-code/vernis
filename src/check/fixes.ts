/**
 * Fixes for render failures (docs/04 §4, suggestion table): edits of the `.vrn` declarations
 * responsible, computed with the theme and the measurements. Each function returns the fixes in
 * order of preference (the first one applies as is), possibly none.
 */
import { blend, differenceEuclidean, formatRgb, parse, wcagContrast, type Color as CuloriColor } from 'culori';
import type { Block, Declaration } from '../parser/ast.js';
import { closest } from '../util/text.js';
import { isLiteral, matchArgs } from '../resolve/validate.js';
import { replaceFix, type Fix, type Pos, type Span } from '../schema/diagnostics.js';
import type { Context } from '../schema/keywords.js';
import { SCALES } from '../schema/scales.js';
import { css } from '../theme/color.js';
import { PLAIN_SURFACES, type SurfaceName, type TextRole, type Theme } from '../theme/generate.js';
import { ROOT_PX, stepToPx } from '../guarantees/values.js';
import { rawDeclarations } from '../guarantees/raw.js';
import { declarations, rawBlocks } from '../guarantees/walk.js';

export interface ElementSource {
  body: Block;
  context: Context;
}

/** A fix, and the declaration it changes in the failing element (the diagnostic's position). */
export interface RenderFix {
  fix: Fix;
  at?: Span;
}

const insertAfterBrace = (body: Block, text: string): Fix['edits'][number] => {
  const at: Pos = { line: body.span.start.line, col: body.span.start.col + 1 };
  return { file: body.span.file, range: { start: at, end: at }, newText: ` ${text};` };
};

const find = (body: Block, keyword: string): Declaration | undefined => declarations(body).find((d) => d.keyword === keyword);

/** Smallest space step whose value is at least `px`. */
function spaceAtLeast(theme: Theme, px: number): string | undefined {
  return SCALES.SPACE.find((step) => step !== '0' && (stepToPx(theme, 'space', step) ?? -1) >= px - 0.01);
}

/** True when a raw block of the element sets one of these properties. */
function rawSets(body: Block, properties: readonly string[]): boolean {
  return rawBlocks(body).some((raw) => rawDeclarations(raw).some((d) => properties.includes(d.property)));
}

// ------------------------------------------------------------ tap

/**
 * `tap`: the smallest `pad` that reaches the threshold, from the measured size and padding. A
 * fixed `width` does not grow with the padding (border-box): it is the width that changes then.
 * `result` is the size the chosen steps give, not the threshold (R-018).
 */
export function tapFixes(source: ElementSource, theme: Theme, measured: { width: number; height: number; padding: [number, number, number, number] }, min: number): RenderFix[] {
  const [top, right, bottom, left] = measured.padding;
  const widthDecl = find(source.body, 'width');
  const widthArg = widthDecl ? matchArgs(widthDecl, source.context)?.args.find((a) => a.slot === 'width') : undefined;
  const fixedWidth = widthArg && typeof widthArg.value === 'string' && widthArg.value !== 'fill' && widthArg.value !== 'fit' ? widthArg : undefined;
  const needY = measured.height < min ? Math.max(top, bottom) + (min - measured.height) / 2 : undefined;
  const needX = measured.width < min && !fixedWidth ? Math.max(left, right) + (min - measured.width) / 2 : undefined;
  const y = needY === undefined ? undefined : spaceAtLeast(theme, needY);
  const x = needX === undefined ? undefined : spaceAtLeast(theme, needX);
  if ((needY !== undefined && !y) || (needX !== undefined && !x)) return [];
  // The size each axis will have: the content box plus twice the chosen step.
  const grown = (size: number, before: number, after: number, step: string | undefined): number => (step === undefined ? size : size - before - after + 2 * (stepToPx(theme, 'space', step) ?? 0));
  const widthEdit = fixedWidth && measured.width < min ? replaceFix('', fixedWidth.span, `${Math.ceil(min)}px`).edits : [];
  const newWidth = widthEdit.length > 0 ? Math.ceil(min) : grown(measured.width, left, right, x);
  const result = `${Math.round(newWidth)}×${Math.round(grown(measured.height, top, bottom, y))}px`;
  if (y === undefined && x === undefined) {
    return widthEdit.length > 0 ? [{ fix: { label: `Replace \`width ${fixedWidth!.value as string}\` with \`width ${Math.ceil(min)}px\``, result, edits: widthEdit }, at: widthDecl!.span }] : [];
  }
  const decl = find(source.body, 'pad');
  // Keep what the declaration already sets on the axis that is large enough.
  const values = decl ? matchArgs(decl, source.context)?.values : undefined;
  const all = values?.get('all');
  const keep = (axis: 'x' | 'y'): string | undefined => {
    const value = values?.get(axis) ?? all;
    return typeof value === 'string' ? value : undefined;
  };
  const newX = x ?? keep('x');
  const newY = y ?? keep('y');
  const text = newX !== undefined && newY !== undefined ? (newX === newY ? `pad ${newX}` : `pad x ${newX} y ${newY}`) : newY !== undefined ? `pad y ${newY}` : `pad x ${newX!}`;
  const also = widthEdit.length > 0 ? ` and \`width ${Math.ceil(min)}px\`` : '';
  if (decl) {
    const fix = replaceFix(`Replace \`${declText(decl)}\` with \`${text}\`${also}`, decl.span, text);
    return [{ fix: { ...fix, result, edits: [...fix.edits, ...widthEdit] }, at: decl.span }];
  }
  return [{ fix: { label: `Add \`${text}\`${also}`, result, edits: [insertAfterBrace(source.body, text), ...widthEdit] } }];
}

// ------------------------------------------------------------ text >=

/** The color seen when `colors` are stacked, the first one on top. */
export function over(colors: readonly string[]): string {
  const known = colors.filter((c) => parse(c) !== undefined);
  return formatRgb(blend([...known].reverse(), 'normal', 'rgb'));
}

export const ratioOf = (a: string, b: string): number => wcagContrast(a, b);

/**
 * `distinct`: a `border strong` on the element, whose contrast with its own surface the theme
 * guarantees; kept only if it also reaches `min` against every measured backdrop. It goes to the
 * variant when that is what sets the surface.
 */
export function distinctFixes(source: ElementSource, variant: ElementSource | undefined, theme: Theme, samples: readonly { scheme: 'light' | 'dark'; backdrop: string }[], min: number): RenderFix[] {
  const holder = variant && surfaceOf(variant) ? variant : source;
  const surface = surfaceOf(holder);
  if (!surface || [source, ...(variant ? [variant] : [])].some((s) => rawSetsBorder(s))) return [];
  const ratio = Math.min(...samples.map(({ scheme, backdrop }) => wcagContrast(css(theme[scheme].surfaces[surface]['border-strong']), backdrop)));
  if (ratio < min) return [];
  const result = `border contrast ${round(ratio)}`;
  const decl = find(holder.body, 'border');
  if (decl) return [{ fix: { ...replaceFix(`Replace \`${declText(decl)}\` with \`border strong\``, decl.span, 'border strong'), result }, at: decl.span }];
  return [{ fix: { label: 'Add `border strong`', result, edits: [insertAfterBrace(holder.body, 'border strong')] }, at: find(holder.body, 'surface')!.span }];
}

const rawSetsBorder = (source: ElementSource): boolean => rawBlocks(source.body).some((raw) => rawDeclarations(raw).some((d) => d.property.startsWith('border') && !d.property.includes('radius')));

/** `text >=`: the smallest size of the scale that reaches the threshold. */
export function textFixes(source: ElementSource, theme: Theme, min: number): RenderFix[] {
  const step = SCALES.SIZE.find((s) => (stepToPx(theme, 'text', s) ?? 0) >= min - 0.01);
  if (!step) return [];
  const result = `${step} = ${round(stepToPx(theme, 'text', step)!)}px`;
  const decl = find(source.body, 'text');
  if (!decl) return [{ fix: { label: `Add \`text ${step}\``, result, edits: [insertAfterBrace(source.body, `text ${step}`)] } }];
  const size = matchArgs(decl, source.context)?.args.find((a) => a.slot === 'size');
  // A size already large enough means the small text comes from elsewhere (raw, page CSS).
  if (size && (isLiteral(size.value) || (stepToPx(theme, 'text', String(size.value)) ?? 0) >= min - 0.01)) return [];
  if (size) return [{ fix: { ...replaceFix(`Use text size ${step} instead of ${String(size.value)}`, size.span, step), result }, at: decl.span }];
  const at = decl.keywordSpan.end;
  return [{ fix: { label: `Use text size ${step}`, result, edits: [{ file: decl.span.file, range: { start: at, end: at }, newText: ` ${step}` }] }, at: decl.span }];
}

/** True when the declared text size of the element reaches `min`: small text then comes from raw or the page. */
export function declaredSizeReaches(source: ElementSource, theme: Theme, min: number): boolean {
  const decl = find(source.body, 'text');
  const size = decl ? matchArgs(decl, source.context)?.args.find((a) => a.slot === 'size') : undefined;
  return size !== undefined && !isLiteral(size.value) && (stepToPx(theme, 'text', String(size.value)) ?? 0) >= min - 0.01;
}

// ------------------------------------------------------------ contrast

/** One failing measurement: the scheme and the background axe-core read. */
export interface ContrastSample {
  scheme: 'light' | 'dark';
  background?: string;
  /** Computed `--v-fg` on the element: what `text … fg` gives there, a parent surface included (R-017). */
  fg?: string;
}

/**
 * `contrast`: (1) the role `fg` instead of a weaker role, with the contrast it gives on every
 * measured background; (2) a surface on the element, whose roles the theme guarantees, closest to
 * the measured background, among the flat ones (no shadow). A fix is kept only if its computed
 * contrast reaches `min` everywhere. `options.surface: false` leaves out (2): the colors come
 * from the raw block of an ancestor, which a surface here would only hide (R-010).
 */
export function contrastFixes(source: ElementSource, theme: Theme, samples: readonly ContrastSample[], min: number, options: { surface?: boolean } = {}): RenderFix[] {
  const fixes: RenderFix[] = [];
  const decl = find(source.body, 'text');
  const roleArg = decl ? matchArgs(decl, source.context)?.args.find((a) => a.slot === 'role') : undefined;
  const literal = roleArg && isLiteral(roleArg.value) ? roleArg.value.literal : undefined;
  const role = roleArg && literal === undefined ? (String(roleArg.value) as TextRole) : undefined;
  const surface = surfaceOf(source);
  const backgrounds = samples.flatMap((s) => (s.background && parse(s.background) ? [{ scheme: s.scheme, bg: parse(s.background)!, fg: s.fg ? parse(s.fg) : undefined }] : []));

  // 1. A more contrasted role, measured against the real backgrounds.
  if (decl && roleArg && role !== 'fg' && backgrounds.length === samples.length && backgrounds.length > 0) {
    // The fg the element really gets (its own surface, else the nearest parent's); the theme's when not measured.
    const ratio = Math.min(...backgrounds.map(({ scheme, bg, fg }) => wcagContrast(fg ?? css(theme[scheme].surfaces[surface ?? 'base'].fg), bg)));
    if (ratio >= min) fixes.push({ fix: { ...replaceFix(`Use role fg instead of ${role ?? literal}`, roleArg.span, 'fg'), result: `contrast ${round(ratio)}` }, at: decl.span });
  }

  // 2. Another surface: the theme guarantees its roles, unless raw CSS or a literal color overrides them.
  if (literal === undefined && options.surface !== false && !find(source.body, 'surface') && !rawSets(source.body, ['background', 'background-color', 'color']) && backgrounds.length > 0) {
    const worst = backgrounds[0]!;
    const distance = differenceEuclidean('oklch');
    // `raised` adds a shadow, a visible change beyond the colors (and a new VRN501 over its neighbors):
    // the flat surfaces guarantee the same roles (R-010).
    // A tone has a meaning: it is never suggested for its contrast alone (D-089).
    const candidates = PLAIN_SURFACES.filter((s) => s !== 'raised' && (s !== 'accent' || role === undefined || role === 'fg'));
    let best: { surface: SurfaceName; d: number } | undefined;
    for (const candidate of candidates) {
      const d = distance(parse(css(theme[worst.scheme].surfaces[candidate].bg)) as CuloriColor, worst.bg);
      if (!best || d < best.d) best = { surface: candidate, d };
    }
    if (best) {
      const schemes = [...new Set(samples.map((s) => s.scheme))];
      const roleName = role ?? 'fg';
      const ratio = Math.min(...schemes.map((scheme) => wcagContrast(css(theme[scheme].surfaces[best.surface][roleName]), css(theme[scheme].surfaces[best.surface].bg))));
      if (ratio >= min) {
        fixes.push({ fix: { label: `Add \`surface ${best.surface}\``, result: `contrast ${round(ratio)}`, edits: [insertAfterBrace(source.body, `surface ${best.surface}`)] } });
      }
    }
  }
  return fixes;
}

/** The surface declared on the element itself, if any (`surface none` gives back the parent's). */
export function surfaceOf(source: ElementSource): SurfaceName | undefined {
  const decl = find(source.body, 'surface');
  const value = decl ? matchArgs(decl, source.context)?.values.get('surface') : undefined;
  return typeof value === 'string' && value !== 'none' ? (value as SurfaceName) : undefined;
}

/** True when a raw block of the element sets its colors: a contrast failure then comes from it. */
export function rawSetsColors(source: ElementSource): boolean {
  return rawSets(source.body, ['background', 'background-color', 'color']);
}

// ------------------------------------------------------------ fits

/** What the measurements say about an overflowing element, over its whole group. */
export interface OverflowInfo {
  /** Largest content width measured (scrollWidth, px). */
  scrollWidth: number;
  /** Smallest content box measured (clientWidth minus padding, px). */
  contentWidth: number;
  /** A direct child wider than the content box on its own, with its source if it carries a class. */
  child?: { source?: ElementSource; name?: string; width: number };
  /** The overflow comes from the element's own text (a long word, a URL). */
  text: boolean;
  /** That text cannot wrap (`white-space: nowrap` from raw or the page). */
  nowrap?: boolean;
}

/**
 * `fits`, in order: let a `row` wrap, or turn it into a `switch` (a column below the measured
 * content width); replace the fixed `width` of a child that is too wide by a `max`, or lower its
 * `min`; break a long word anywhere, or `truncate` it. Raising `switch at`, a smaller `grid min` or a
 * `measure` never removes an overflow: a switcher always wraps, `grid min` compiles to
 * `min(MIN, 100%)` and `measure` to a maximum width (D-047).
 */
export function fitsFixes(source: ElementSource | undefined, info: OverflowInfo): RenderFix[] {
  const fixes: RenderFix[] = [];
  const threshold = `${Math.ceil(info.scrollWidth / ROOT_PX)}rem`;
  if (source) {
    const row = find(source.body, 'row');
    if (row && !row.args.some((a) => a.kind !== 'BLOCK' && a.text === 'wrap')) {
      const at = row.keywordSpan.end;
      fixes.push({ fix: { label: 'Let the row wrap', edits: [{ file: row.span.file, range: { start: at, end: at }, newText: ' wrap' }] }, at: row.span });
      const gap = matchArgs(row, source.context)?.values.get('gap');
      const text = `switch at ${threshold}${typeof gap === 'string' ? ` gap ${gap}` : ''}`;
      fixes.push({ fix: { ...replaceFix(`Replace \`${declText(row)}\` with \`${text}\``, row.span, text), result: `a column below ${threshold}` }, at: row.span });
    }
  }
  const child = info.child?.source;
  if (child) {
    const width = find(child.body, 'width');
    const widthValue = width ? matchArgs(width, child.context)?.values.get('width') : undefined;
    if (width && typeof widthValue === 'string' && widthValue !== 'fill' && widthValue !== 'fit') {
      const text = `max ${widthValue}`;
      fixes.push({ fix: { ...replaceFix(`Replace \`${declText(width)}\` of ${info.child!.name ?? 'the child'} with \`${text}\``, width.span, text), result: 'shrinks with its container' } });
    }
    const min = find(child.body, 'min');
    const minValue = min ? matchArgs(min, child.context)?.args.find((a) => a.slot === 'min') : undefined;
    const fitting = Math.floor(info.contentWidth / ROOT_PX);
    if (min && minValue && typeof minValue.value === 'string' && fitting > 0) {
      fixes.push({ fix: { ...replaceFix(`Lower \`min\` of ${info.child!.name ?? 'the child'} to ${fitting}rem`, minValue.span, `${fitting}rem`), result: `${fitting * ROOT_PX}px fits in ${Math.floor(info.contentWidth)}px` } });
    }
  }
  if (source && info.text && !info.child && !find(source.body, 'truncate')) {
    const text = find(source.body, 'text');
    // Breaking the word keeps the whole text: it comes before cutting it.
    if (!info.nowrap && !text?.args.some((a) => a.kind !== 'BLOCK' && a.text === 'wrap')) {
      const label = 'Break the long word (`text … wrap anywhere`)';
      if (text) fixes.push({ fix: { label, edits: [{ file: text.span.file, range: { start: text.span.end, end: text.span.end }, newText: ' wrap anywhere' }] }, at: text.span });
      else fixes.push({ fix: { label, edits: [insertAfterBrace(source.body, 'text wrap anywhere')] } });
    }
    fixes.push({ fix: { label: 'Add `truncate` (cuts the text with an ellipsis)', edits: [insertAfterBrace(source.body, 'truncate')] } });
  }
  return fixes;
}

// ------------------------------------------------------------ known-classes

/** `known-classes`: the closest known class, replaced in the HTML file. */
export function classFix(html: string, file: string, cls: string, known: readonly string[]): Fix | undefined {
  const suggestion = closest(cls, known);
  if (!suggestion) return undefined;
  const at = classPosition(html, cls);
  if (!at) return undefined;
  return { label: `Replace ${cls} with ${suggestion}`, edits: [{ file, range: { start: at, end: { line: at.line, col: at.col + [...cls].length } }, newText: suggestion }] };
}

/** Position of the first `class` attribute token equal to `cls`; the attribute may have no quotes (A-026). */
export function classPosition(html: string, cls: string): Pos | undefined {
  const attribute = /(?<![\w-])class\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
  for (const match of html.matchAll(attribute)) {
    const value = match[1] ?? match[2] ?? match[3] ?? '';
    const valueStart = match.index + match[0].indexOf(value, match[0].indexOf('=') + 1);
    const token = new RegExp(`(^|\\s)(${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=\\s|$)`).exec(value);
    if (!token) continue;
    return positionOf(html, valueStart + token.index + token[1]!.length);
  }
  return undefined;
}

export function positionOf(text: string, offset: number): Pos {
  const before = text.slice(0, offset).replace(/\r\n?/g, '\n');
  const lines = before.split('\n');
  return { line: lines.length, col: [...lines[lines.length - 1]!].length + 1 };
}

function declText(decl: Declaration): string {
  return [decl.keyword, ...decl.args.map((a) => (a.kind === 'BLOCK' ? '{…}' : a.text))].join(' ');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
