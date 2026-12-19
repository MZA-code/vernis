/** Applies text edits (docs/04 §5): ranges with 1-based lines and code-point columns, end excluded. */
import type { Pos, TextEdit } from '../schema/diagnostics.js';

/** Applies the edits of one file, from the end of the file to the start. Line endings are kept. */
export function applyEdits(text: string, edits: readonly TextEdit[]): string {
  const sorted = [...edits].sort((a, b) => compare(b.range.start, a.range.start) || compare(b.range.end, a.range.end));
  let result = text;
  for (const edit of sorted) {
    const start = offsetOf(result, edit.range.start);
    const end = offsetOf(result, edit.range.end);
    result = result.slice(0, start) + edit.newText + result.slice(end);
  }
  return result;
}

function compare(a: Pos, b: Pos): number {
  return a.line - b.line || a.col - b.col;
}

/** UTF-16 offset of a line and code-point column. CRLF counts as one line break. */
export function offsetOf(text: string, pos: Pos): number {
  let line = 1;
  let i = 0;
  while (line < pos.line && i < text.length) {
    const ch = text[i];
    i++;
    if (ch === '\r' && text[i] === '\n') i++;
    if (ch === '\n' || ch === '\r') line++;
  }
  for (let col = 1; col < pos.col && i < text.length && text[i] !== '\n' && text[i] !== '\r'; col++) {
    i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
  }
  return i;
}
