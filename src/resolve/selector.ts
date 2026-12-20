/**
 * Validation of a `target` selector (docs/05 §4, D-054). The selector is printed as is in the output,
 * outside the layers: it must be one complete selector list, or it could carry declarations past
 * `raw max`, `only-theme-values`, `reduced-motion` and `focus-visible` (R-003).
 */
import { transform, type Selector, type SelectorComponent } from 'lightningcss';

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

/**
 * Global selectors in integrate mode (docs/01 principle 10, docs/05 §4, D-068). Each complex selector
 * of a `target` list must be scoped by a hook the site chose (a class, an id or a `data-*` attribute,
 * outside `:not()` and `:has()`), and must not style the page itself (`html`, `body`, `:root`).
 */
export interface GlobalSelectors {
  /** The complex selectors of the list, as written, that are global. */
  global: string[];
  /** The other complex selectors, as written. */
  kept: string[];
  /** True when a global selector styles the page itself (`html`, `body`, `:root`). */
  page: boolean;
}

/** Splits a validated selector list at its top-level commas, outside strings and brackets. */
export function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | undefined;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (c === '\\') {
      i++;
      continue;
    }
    if (quote) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts;
}

/** A hook chosen by the site: a class, an id, a `data-*` attribute, or `:is()`/`:where()` of scoped selectors only. */
function scopes(component: SelectorComponent): boolean {
  if (component.type === 'class' || component.type === 'id') return true;
  if (component.type === 'attribute') return component.name.toLowerCase().startsWith('data-');
  if (component.type === 'pseudo-class' && (component.kind === 'is' || component.kind === 'where')) {
    return component.selectors.length > 0 && component.selectors.every((s) => s.some(scopes));
  }
  return false;
}

/** The subject (last compound) styles the page itself. */
function stylesPage(selector: Selector): boolean {
  let subject = selector.length;
  while (subject > 0 && selector[subject - 1]!.type !== 'combinator') subject--;
  return selector.slice(subject).some((c) => (c.type === 'type' && ['html', 'body'].includes(c.name.toLowerCase())) || (c.type === 'pseudo-class' && c.kind === 'root'));
}

/** Returns the global complex selectors of a valid `target` selector list, or undefined when there is none. */
export function globalSelectors(selector: string): GlobalSelectors | undefined {
  let list: Selector[] = [];
  try {
    transform({
      filename: 'target.css',
      code: Buffer.from(`${selector} {}`),
      visitor: {
        Rule: {
          style(rule) {
            list = rule.value.selectors;
            return rule;
          },
        },
      },
    });
  } catch {
    return undefined; // invalid selectors are reported by checkSelector (D-054)
  }
  const texts = splitSelectorList(selector);
  const result: GlobalSelectors = { global: [], kept: [], page: false };
  list.forEach((complex, i) => {
    const text = texts.length === list.length ? texts[i]! : selector.trim();
    const page = stylesPage(complex);
    if (page || !complex.some(scopes)) {
      result.global.push(text);
      result.page ||= page;
    } else result.kept.push(text);
  });
  if (texts.length !== list.length && result.global.length > 0) return { global: [selector.trim()], kept: [], page: result.page };
  return result.global.length > 0 ? result : undefined;
}
