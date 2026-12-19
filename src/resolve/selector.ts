/**
 * Validation of a `target` selector (docs/05 §4, D-054). The selector is printed as is in the output,
 * outside the layers: it must be one complete selector list, or it could carry declarations past
 * `raw max`, `only-theme-values`, `reduced-motion` and `focus-visible` (R-003).
 */
import { transform } from 'lightningcss';

export interface SelectorProblem {
  message: string;
  /** The selector cut before its first `{`, `}` or `;`, when that prefix is itself valid. */
  prefix?: string;
}

/** Index of the first `{`, `}` or `;` outside quoted strings, or -1. */
function structuralBreak(selector: string): number {
  let quote: string | undefined;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (c === '\\') {
      i++;
      continue;
    }
    if (quote) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '{' || c === '}' || c === ';') {
      return i;
    }
  }
  return -1;
}

/** Parses `selector {}` with Lightning CSS; returns its error message, or undefined when valid. */
function parseError(selector: string): string | undefined {
  try {
    transform({ filename: 'target.css', code: Buffer.from(`${selector} {}`), minify: true });
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

/** Returns undefined for a valid selector list, else what is wrong with it. */
export function checkSelector(selector: string): SelectorProblem | undefined {
  if (selector.trim() === '') return { message: 'The `target` selector is empty.' };
  const cut = structuralBreak(selector);
  if (cut >= 0) {
    const prefix = selector.slice(0, cut).trim();
    return {
      message: `The \`target\` selector contains \`${selector[cut]}\`: it must be a selector list only, without declarations. Put the styles in the block of the target.`,
      ...(prefix !== '' && parseError(prefix) === undefined ? { prefix } : {}),
    };
  }
  if (selector.includes('/*')) return { message: 'The `target` selector contains a comment: remove it.' };
  const error = parseError(selector);
  if (error !== undefined) return { message: `The \`target\` selector is not a valid CSS selector list (${error}).` };
  return undefined;
}
