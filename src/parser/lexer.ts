import { diagnostic, type Diagnostic, type Pos, type Span } from '../schema/diagnostics.js';
import { DIGIT_STEPS, LENGTH_UNITS } from '../schema/scales.js';
import { orList } from '../util/text.js';
import type { Token, TokenKind } from './tokens.js';

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

const WORD_CHAR = /[A-Za-z0-9_.*%/-]/;
const HEX_DIGIT = /[0-9a-fA-F]/;

const UNITS = LENGTH_UNITS.map((unit) => unit.replace('%', '\\%')).join('|');
const RANGE_RE = /^\d+(\.\d+)?\.\.\d+(\.\d+)?$/;
const RATIO_RE = /^\d+(\.\d+)?\/\d+(\.\d+)?$/;
const NUMBER_RE = /^\d+(\.\d+)?$/;
const LENGTH_RE = new RegExp(`^\\d+(\\.\\d+)?(${UNITS})$`);
const BYTES_RE = /^\d+(\.\d+)?kb$/;
const PATH_RE = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.(\*|[A-Za-z0-9_-]+)$/;
const IDENT_RE = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const NUMBER_WITH_SUFFIX_RE = /^\d+(\.\d+)?[A-Za-z]+$/;

/**
 * Splits a .vrn source into tokens (docs/02 §3). Never throws: problems become diagnostics,
 * and the lexer keeps going so that the parser can report every error in one pass.
 */
export function lex(source: string, file: string): LexResult {
  const lexer = new Lexer(source.startsWith('\uFEFF') ? source.slice(1) : source, file);
  lexer.run();
  return { tokens: lexer.tokens, diagnostics: lexer.diagnostics };
}

class Lexer {
  readonly tokens: Token[] = [];
  readonly diagnostics: Diagnostic[] = [];
  private index = 0;
  private line = 1;
  private col = 1;

  constructor(
    private readonly src: string,
    private readonly file: string,
  ) {}

  run(): void {
    while (this.index < this.src.length) {
      const ch = this.peek();
      if (ch === ' ' || ch === '\t') {
        this.advance();
      } else if (ch === '\r' || ch === '\n') {
        this.newline();
      } else if (ch === '{') {
        this.single('LBRACE');
      } else if (ch === '}') {
        this.single('RBRACE');
      } else if (ch === ';') {
        this.single('SEMI');
      } else if (ch === '"') {
        this.string();
      } else if (ch === '#') {
        this.hash();
      } else if ((ch === '>' || ch === '<') && this.peek(1) === '=') {
        this.fixed('COMPARATOR', 2);
      } else if (ch === '-' && this.peek(1) === '>') {
        this.fixed('ARROW', 2);
      } else if (WORD_CHAR.test(ch)) {
        this.word();
      } else {
        const start = this.pos();
        this.advance();
        this.report('VRN100', `Unexpected character \`${ch}\`.`, start);
      }
    }
    const end = this.pos();
    this.tokens.push({ kind: 'EOF', text: '', span: { file: this.file, start: end, end } });
  }

  private peek(offset = 0): string {
    // Callers only compare with ASCII characters, so code units are enough here.
    return this.src[this.index + offset] ?? '';
  }

  private pos(): Pos {
    return { line: this.line, col: this.col };
  }

  private span(start: Pos): Span {
    return { file: this.file, start, end: this.pos() };
  }

  /** Advances by one code point (one column). */
  private advance(): void {
    const code = this.src.codePointAt(this.index) ?? 0;
    this.index += code > 0xffff ? 2 : 1;
    this.col += 1;
  }

  private newline(): void {
    const start = this.pos();
    if (this.peek() === '\r' && this.peek(1) === '\n') this.index += 2;
    else this.index += 1;
    this.tokens.push({ kind: 'NEWLINE', text: '\n', span: { file: this.file, start, end: start } });
    this.line += 1;
    this.col = 1;
  }

  private single(kind: TokenKind): void {
    this.fixed(kind, 1);
  }

  private fixed(kind: TokenKind, length: number): void {
    const start = this.pos();
    const text = this.src.slice(this.index, this.index + length);
    for (let i = 0; i < length; i++) this.advance();
    this.tokens.push({ kind, text, span: this.span(start) });
    if (kind === 'LBRACE') this.maybeRaw();
  }

  private report(code: 'VRN100' | 'VRN101' | 'VRN102' | 'VRN104', message: string, start: Pos): void {
    this.diagnostics.push(diagnostic(code, message, { span: this.span(start) }));
  }

  private atLineEnd(offset = 0): boolean {
    const ch = this.peek(offset);
    return ch === '' || ch === '\n' || ch === '\r';
  }

  private skipToLineEnd(): void {
    while (!this.atLineEnd()) this.advance();
  }

  private string(): void {
    const start = this.pos();
    this.advance(); // opening quote
    let value = '';
    while (true) {
      if (this.atLineEnd()) {
        this.report('VRN101', 'Unterminated string: add the closing `"` on the same line.', start);
        break;
      }
      const ch = this.peek();
      if (ch === '"') {
        this.advance();
        break;
      }
      if (ch === '\\' && (this.peek(1) === '"' || this.peek(1) === '\\')) {
        value += this.peek(1);
        this.advance();
        this.advance();
        continue;
      }
      const code = this.src.codePointAt(this.index) ?? 0;
      value += String.fromCodePoint(code);
      this.advance();
    }
    this.tokens.push({ kind: 'STRING', text: value, span: this.span(start) });
  }

  /** `#` starts a comment, a HEX color literal, or is invalid (docs/02 §3). */
  private hash(): void {
    const next = this.peek(1);
    if (next === ' ' || next === '\t' || next === '#' || this.atLineEnd(1)) {
      this.skipToLineEnd();
      return;
    }
    const start = this.pos();
    let length = 0;
    while (HEX_DIGIT.test(this.peek(1 + length))) length++;
    const boundary = !WORD_CHAR.test(this.peek(1 + length));
    if (length >= 3 && length <= 8 && boundary) {
      this.fixed('HEX', 1 + length);
      return;
    }
    this.advance();
    while (WORD_CHAR.test(this.peek())) this.advance();
    this.report('VRN100', 'Unexpected `#`: a comment needs a space after `#` (`# comment`).', start);
  }

  private word(): void {
    const start = this.pos();
    const begin = this.index;
    while (WORD_CHAR.test(this.peek()) && !(this.peek() === '-' && this.peek(1) === '>')) this.advance();
    const text = this.src.slice(begin, this.index);
    const kind = classify(text);
    const unknownUnit = NUMBER_WITH_SUFFIX_RE.test(text) && kind !== 'LENGTH' && kind !== 'BYTES' && !DIGIT_STEPS.has(text);
    if (unknownUnit) {
      this.report('VRN104', `Unknown unit in \`${text}\`. Allowed units: ${orList(LENGTH_UNITS)}.`, start);
    } else if (kind === undefined) {
      this.report('VRN100', `Invalid word \`${text}\`.`, start);
    }
    // An invalid word still becomes a token (marked `bad`) so that the parser keeps the structure
    // and later stages do not report it a second time.
    const token: Token = { kind: kind ?? 'IDENT', text, span: this.span(start) };
    if (unknownUnit || kind === undefined) token.bad = true;
    this.tokens.push(token);
  }

  /**
   * Called after a `{`. If the previous significant token was `raw` (immediately followed by `{`),
   * reads the raw CSS block up to the matching `}` without interpreting it (docs/02 §7).
   */
  private maybeRaw(): void {
    const brace = this.tokens[this.tokens.length - 1];
    const before = this.tokens[this.tokens.length - 2];
    // A NEWLINE token would sit between `raw` and `{` if they were on different lines.
    const wasRaw = before?.kind === 'IDENT' && before.text === 'raw' && before.bad !== true;
    if (!wasRaw || brace === undefined) return;

    this.tokens.pop(); // the `{` becomes part of the RAW_CSS token
    const start = brace.span.start;
    const contentStart = this.index;
    let depth = 1;
    let contentEnd = -1;
    while (this.index < this.src.length) {
      const ch = this.peek();
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && this.peek(1) === '\n') this.index += 1;
        this.index += 1;
        this.line += 1;
        this.col = 1;
      } else if (ch === '"' || ch === "'") {
        this.skipCssString(ch);
      } else if (ch === '/' && this.peek(1) === '*') {
        this.skipCssComment();
      } else if (ch === '{') {
        depth++;
        this.advance();
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          contentEnd = this.index;
          this.advance();
          break;
        }
        this.advance();
      } else {
        this.advance();
      }
    }
    if (contentEnd < 0) {
      this.diagnostics.push(
        diagnostic('VRN102', 'Unclosed `raw` block: add the matching `}`.', {
          span: { file: this.file, start, end: { line: start.line, col: start.col + 1 } },
        }),
      );
      contentEnd = this.src.length;
    }
    this.tokens.push({ kind: 'RAW_CSS', text: this.src.slice(contentStart, contentEnd), span: this.span(start) });
  }

  private skipCssString(quote: string): void {
    this.advance();
    while (this.index < this.src.length && !this.atLineEnd()) {
      const ch = this.peek();
      if (ch === '\\') {
        this.advance();
        if (!this.atLineEnd()) this.advance();
      } else if (ch === quote) {
        this.advance();
        return;
      } else {
        this.advance();
      }
    }
  }

  private skipCssComment(): void {
    this.advance();
    this.advance();
    while (this.index < this.src.length) {
      if (this.peek() === '*' && this.peek(1) === '/') {
        this.advance();
        this.advance();
        return;
      }
      if (this.peek() === '\r' || this.peek() === '\n') {
        if (this.peek() === '\r' && this.peek(1) === '\n') this.index += 1;
        this.index += 1;
        this.line += 1;
        this.col = 1;
      } else {
        this.advance();
      }
    }
  }
}

/** Classifies a word in the order of docs/02 §3. */
export function classify(text: string): TokenKind | undefined {
  if (RANGE_RE.test(text)) return 'RANGE';
  if (RATIO_RE.test(text)) return 'RATIO';
  if (NUMBER_RE.test(text)) return 'NUMBER';
  if (LENGTH_RE.test(text)) return 'LENGTH';
  if (BYTES_RE.test(text)) return 'BYTES';
  if (PATH_RE.test(text)) return 'PATH';
  if (IDENT_RE.test(text)) return 'IDENT';
  return undefined;
}
