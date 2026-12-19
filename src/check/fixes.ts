/**
 * Fixes for render failures (docs/04 §4): edits of the `.vrn` declaration responsible, computed
 * with the theme and the measurement. Undefined when no direct edit is known.
 */
import { parse, wcagContrast } from 'culori';
import type { Block, Declaration } from '../parser/ast.js';
import { closest } from '../util/text.js';
import { isLiteral, matchArgs } from '../resolve/validate.js';
import { replaceFix, type Fix, type Pos } from '../schema/diagnostics.js';
import type { Context } from '../schema/keywords.js';
import { SCALES } from '../schema/scales.js';
import { css } from '../theme/color.js';
import type { Theme } from '../theme/generate.js';
import { stepToPx } from '../guarantees/values.js';
import { declarations } from '../guarantees/walk.js';

export interface ElementSource {
  body: Block;
  context: Context;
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

/** `tap`: the smallest `pad` that reaches the threshold, from the measured size and padding. */
export function tapFix(source: ElementSource, theme: Theme, measured: { width: number; height: number; padding: [number, number, number, number] }, min: number): Fix | undefined {
  const [top, right, bottom, left] = measured.padding;
  const needY = measured.height < min ? Math.max(top, bottom) + (min - measured.height) / 2 : undefined;
  const needX = measured.width < min ? Math.max(left, right) + (min - measured.width) / 2 : undefined;
  const y = needY === undefined ? undefined : spaceAtLeast(theme, needY);
  const x = needX === undefined ? undefined : spaceAtLeast(theme, needX);
  if ((needY !== undefined && !y) || (needX !== undefined && !x)) return undefined;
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
  const result = `about ${Math.round(Math.max(measured.width, min))}×${Math.round(Math.max(measured.height, min))}px`;
  if (decl) return { ...replaceFix(`Replace \`${declText(decl)}\` with \`${text}\``, decl.span, text), result };
  return { label: `Add \`${text}\``, result, edits: [insertAfterBrace(source.body, text)] };
}

/** `text >=`: the next size of the scale that reaches the threshold. */
export function textFix(source: ElementSource, theme: Theme, min: number): Fix | undefined {
  const step = SCALES.SIZE.find((s) => (stepToPx(theme, 'text', s) ?? 0) >= min - 0.01);
  if (!step) return undefined;
  const result = `${step} = ${round(stepToPx(theme, 'text', step)!)}px`;
  const decl = find(source.body, 'text');
  if (!decl) return { label: `Add \`text ${step}\``, result, edits: [insertAfterBrace(source.body, `text ${step}`)] };
  const size = matchArgs(decl, source.context)?.args.find((a) => a.slot === 'size');
  // A size already large enough means the small text comes from elsewhere (raw, page CSS).
  if (size && (isLiteral(size.value) || (stepToPx(theme, 'text', String(size.value)) ?? 0) >= min - 0.01)) return undefined;
  if (size) return { ...replaceFix(`Use text size ${step}`, size.span, step), result };
  const at = decl.keywordSpan.end;
  return { label: `Use text size ${step}`, result, edits: [{ file: decl.span.file, range: { start: at, end: at }, newText: ` ${step}` }] };
}

/** `contrast`: role `fg` instead of a weaker role, with the contrast it gives on the measured background. */
export function contrastFix(source: ElementSource, theme: Theme, scheme: 'light' | 'dark', background: string | undefined, min: number): Fix | undefined {
  const decl = find(source.body, 'text');
  if (!decl) return undefined;
  const role = matchArgs(decl, source.context)?.args.find((a) => a.slot === 'role');
  if (!role || role.value === 'fg' || isLiteral(role.value)) return undefined;
  const fg = css(theme[scheme].surfaces.base.fg);
  const bg = background ? parse(background) : undefined;
  const ratio = bg ? Math.round(wcagContrast(fg, bg) * 100) / 100 : undefined;
  if (ratio !== undefined && ratio < min) return undefined;
  return { ...replaceFix(`Use role fg instead of ${String(role.value)}`, role.span, 'fg'), ...(ratio !== undefined ? { result: `contrast ${ratio}` } : {}) };
}

/** `fits`: let a `row` wrap. */
export function fitsFix(source: ElementSource): Fix | undefined {
  const row = find(source.body, 'row');
  if (row && !row.args.some((a) => a.kind !== 'BLOCK' && a.text === 'wrap')) {
    const at = row.keywordSpan.end;
    return { label: 'Let the row wrap', edits: [{ file: row.span.file, range: { start: at, end: at }, newText: ' wrap' }] };
  }
  return undefined;
}

/** `known-classes`: the closest known class, replaced in the HTML file. */
export function classFix(html: string, file: string, cls: string, known: readonly string[]): Fix | undefined {
  const suggestion = closest(cls, known);
  if (!suggestion) return undefined;
  const at = classPosition(html, cls);
  if (!at) return undefined;
  return { label: `Replace ${cls} with ${suggestion}`, edits: [{ file, range: { start: at, end: { line: at.line, col: at.col + [...cls].length } }, newText: suggestion }] };
}

/** Position of the first `class` attribute token equal to `cls`. */
export function classPosition(html: string, cls: string): Pos | undefined {
  const attribute = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const match of html.matchAll(attribute)) {
    const value = match[1] ?? match[2] ?? '';
    const valueStart = match.index + match[0].indexOf(value, match[0].indexOf('=') + 1);
    const token = new RegExp(`(^|\\s)(${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=\\s|$)`).exec(value);
    if (!token) continue;
    return positionOf(html, valueStart + token.index + token[1]!.length);
  }
  return undefined;
}

function positionOf(text: string, offset: number): Pos {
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
