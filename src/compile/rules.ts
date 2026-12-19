/** A tiny CSS model: enough to build the output in a fixed order, printed with LF line endings. */

export type Prop = readonly [property: string, value: string];

export interface Rule {
  selector: string;
  props: Prop[];
}

export interface AtBlock {
  /** `@media (prefers-reduced-motion: reduce)`, `@layer vernis.theme`… */
  prelude: string;
  body: (Rule | AtBlock | RawRule)[];
}

/** CSS printed as is: the rules of a `raw { }` block, already checked and lowered by Lightning CSS. */
export interface RawRule {
  verbatim: string;
}

export type Node = Rule | AtBlock | RawRule;

export function print(nodes: readonly Node[], indent = ''): string {
  return nodes
    .map((node) => printNode(node, indent))
    .filter((text) => text.length > 0)
    .join('\n\n');
}

function printNode(node: Node, indent: string): string {
  if ('prelude' in node) {
    if (node.body.length === 0) return '';
    return `${indent}${node.prelude} {\n${print(node.body, `${indent}  `)}\n${indent}}`;
  }
  if ('verbatim' in node) {
    return dedent(node.verbatim)
      .map((line) => (line.length > 0 ? `${indent}${line}` : ''))
      .join('\n');
  }
  if (node.props.length === 0) return '';
  const props = node.props.map(([property, value]) => `${indent}  ${property}: ${value};`).join('\n');
  return `${indent}${node.selector} {\n${props}\n${indent}}`;
}

/** Lines of `css` without surrounding blank lines and common indentation, CRLF normalized. */
function dedent(css: string): string[] {
  const lines = css.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length > 0 && lines[0]!.trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop();
  const margin = Math.min(...lines.filter((l) => l.trim() !== '').map((l) => l.length - l.trimStart().length));
  return lines.map((line) => (line.trim() === '' ? '' : line.slice(Number.isFinite(margin) ? margin : 0).trimEnd()));
}

/** Appends a suffix (`:hover`, ` > *`) to every selector of a list, splitting on top-level commas. */
export function withSuffix(selector: string, suffix: string): string {
  return splitSelectorList(selector)
    .map((part) => `${part}${suffix}`)
    .join(', ');
}

export function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (const ch of selector) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(' || ch === '[') {
      depth++;
    } else if (ch === ')' || ch === ']') {
      depth--;
    } else if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current.trim());
  return parts.filter((part) => part.length > 0);
}

/** Non-empty raw CSS lines that are not only comments (docs/02 §7). */
export function countRawLines(css: string): number {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r\n?|\n/)
    .filter((line) => line.trim().length > 0).length;
}
