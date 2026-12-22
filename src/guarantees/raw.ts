/**
 * Declarations of a `raw` block, with their position in the source and their meaning (A-007, D-069).
 * The scanner finds each declaration and the rules around it; Lightning CSS then rewrites the
 * declaration in one form (case, escapes, units, colors), so that `OUTLINE: NONE` reads as
 * `outline: none` and `transparent` as `#0000`.
 */
import { transform } from 'lightningcss';
import type { RawBlock } from '../parser/ast.js';

export interface RawDeclaration {
  /** Normalized property (`outline`), vendor prefix kept. */
  property: string;
  /** Normalized value, without `!important`. */
  value: string;
  important: boolean;
  /** As written, without the final `;`. */
  text: string;
  /** Offsets in `raw.css`; `end` is after the final `;` when there is one. */
  start: number;
  end: number;
  /** Selectors of the nested rules around it, outermost first; empty on the element itself. */
  selectors: string[];
  /** Preludes of the at-rules around it, except those of `reduced`. */
  conditions: string[];
  /** Inside `@media (prefers-reduced-motion: reduce)`. */
  reduced: boolean;
  /** Inside `@media (prefers-reduced-motion: no-preference)`: never applied when motion is reduced. */
  noPreference: boolean;
}

const cache = new WeakMap<RawBlock, RawDeclaration[]>();

export function rawDeclarations(raw: RawBlock): RawDeclaration[] {
  let result = cache.get(raw);
  if (!result) {
    result = scan(raw.css);
    cache.set(raw, result);
  }
  return result;
}

/** The CSS with every comment replaced by spaces, so that offsets still map to the source (R-013). */
function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (comment) => comment.replace(/[^\r\n]/g, ' '));
}

const prelude = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*([:(),])\s*/g, '$1');
const REDUCED = /^@media ?\(prefers-reduced-motion(?::reduce)?\)$/;
const NO_PREFERENCE = /^@media ?\(prefers-reduced-motion:no-preference\)$/;

function scan(source: string): RawDeclaration[] {
  const css = withoutComments(source);
  const result: RawDeclaration[] = [];
  const stack: string[] = [];
  let quote: string | undefined;
  let parens = 0;
  let start = 0;
  const declaration = (end: number, next: number): void => {
    const text = css.slice(start, end);
    const offset = start + (text.length - text.trimStart().length);
    const normalized = text.trim() === '' ? undefined : normalize(text);
    if (normalized) {
      const at = stack.filter((p) => p.startsWith('@'));
      result.push({
        ...normalized,
        text: text.trim(),
        start: offset,
        end: next > end ? next : offset + text.trim().length,
        selectors: stack.filter((p) => !p.startsWith('@')),
        conditions: at.filter((p) => !REDUCED.test(p)),
        reduced: at.some((p) => REDUCED.test(p)),
        noPreference: at.some((p) => NO_PREFERENCE.test(p)),
      });
    }
    start = next;
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === '\\') {
      i++;
    } else if (quote) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(' || c === '[') {
      parens++;
    } else if (c === ')' || c === ']') {
      parens--;
    } else if (parens > 0) {
      continue;
    } else if (c === ';') {
      declaration(i, i + 1);
    } else if (c === '{') {
      stack.push(prelude(css.slice(start, i)));
      start = i + 1;
    } else if (c === '}') {
      declaration(i, i);
      stack.pop();
      start = i + 1;
    }
  }
  declaration(css.length, css.length);
  return result;
}

/** One declaration in the form Lightning CSS prints; undefined when it is not one (invalid CSS is a VRN107). */
function normalize(text: string): Pick<RawDeclaration, 'property' | 'value' | 'important'> | undefined {
  let printed: string;
  try {
    printed = transform({ filename: 'raw.css', code: Buffer.from(`a{${text}}`), minify: true }).code.toString();
  } catch {
    return undefined;
  }
  const match = /^a\{([^:]+):([\s\S]*)\}$/.exec(printed.trim());
  if (!match) return undefined;
  const important = /!important$/.test(match[2]!);
  return { property: match[1]!, value: match[2]!.replace(/!important$/, '').trim(), important };
}
