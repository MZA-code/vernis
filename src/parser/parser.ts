import { diagnostic, type Diagnostic, type Pos, type Span } from '../schema/diagnostics.js';
import type { Arg, Block, Item, TokenArg, TopNode, FileAst } from './ast.js';
import { closeBlocksFix, lex } from './lexer.js';
import { ARG_KINDS, type Token, type TokenKind } from './tokens.js';

export interface ParseResult {
  ast: FileAst;
  diagnostics: Diagnostic[];
}

/**
 * Parses one .vrn file (docs/02 §11). Purely syntactic: keywords and arguments are checked
 * against the schema later, by `validate`. Recovers from errors to report them all in one pass.
 */
export function parse(source: string, file: string): ParseResult {
  const { tokens, diagnostics } = lex(source, file);
  const parser = new Parser(tokens, file, diagnostics);
  return { ast: { file, nodes: parser.file() }, diagnostics };
}

/** Thrown inside the parser to unwind to the nearest recovery point; never escapes `parse`. */
class Recover extends Error {}

class Parser {
  private index = 0;
  private unclosedReported = false;

  constructor(
    private readonly tokens: Token[],
    private readonly fileName: string,
    private readonly diagnostics: Diagnostic[],
  ) {
    // An unclosed raw block (reported by the lexer) swallows the rest of the file: its enclosing
    // blocks are unclosed for the same reason and are not reported again.
    this.unclosedReported = diagnostics.some((d) => d.code === 'VRN102');
  }

  file(): TopNode[] {
    const nodes: TopNode[] = [];
    while (true) {
      this.skipSeparators();
      if (this.at('EOF')) return nodes;
      const startIndex = this.index;
      try {
        nodes.push(this.topNode());
      } catch (error) {
        if (!(error instanceof Recover)) throw error;
        this.recoverTop(startIndex);
      }
    }
  }

  // ---- token helpers ----

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)]!;
  }

  private at(kind: TokenKind, text?: string): boolean {
    const token = this.peek();
    return token.kind === kind && (text === undefined || token.text === text);
  }

  private next(): Token {
    const token = this.peek();
    if (token.kind !== 'EOF') this.index++;
    return token;
  }

  private isSeparator(): boolean {
    return this.at('NEWLINE') || this.at('SEMI');
  }

  private skipSeparators(): void {
    while (this.isSeparator()) this.next();
  }

  private expect(kind: TokenKind, what: string): Token {
    if (this.at(kind)) return this.next();
    this.fail(what);
  }

  /** Reports an unexpected token and unwinds to the nearest recovery point. */
  private fail(expected: string): never {
    const token = this.peek();
    if (token.kind === 'EOF') {
      this.error('VRN103', `Unexpected end of file: expected ${expected}.`, token.span);
    } else if (token.bad !== true) {
      this.error('VRN103', `Unexpected ${describe(token)}: expected ${expected}.`, token.span);
    }
    throw new Recover();
  }

  private error(code: 'VRN102' | 'VRN103', message: string, span: Span): void {
    this.diagnostics.push(diagnostic(code, message, { span }));
  }

  private spanFrom(start: Pos, endToken: Token): Span {
    return { file: this.fileName, start, end: endToken.span.end };
  }

  private previous(): Token {
    return this.tokens[Math.max(0, this.index - 1)]!;
  }

  // ---- top level ----

  private topNode(): TopNode {
    const keyword = this.expect('IDENT', 'a top-level block (theme, policy, defaults, page, target, use or a component)');
    const start = keyword.span.start;
    switch (keyword.text) {
      case 'theme': {
        if (this.at('IDENT', 'from')) {
          this.next();
          const file = this.expect('STRING', 'the token file path in quotes');
          const formatKeyword = this.expect('IDENT', '`format`');
          if (formatKeyword.text !== 'format') this.failAt(formatKeyword, '`format`');
          const format = this.expect('IDENT', 'a token format (dtcg or css-vars)');
          const body = this.block();
          return {
            type: 'theme-from',
            file: file.text,
            fileSpan: file.span,
            format: format.text,
            formatSpan: format.span,
            body,
            span: this.spanFrom(start, this.previous()),
          };
        }
        const body = this.block();
        return { type: 'theme', body, span: this.spanFrom(start, this.previous()) };
      }
      case 'policy':
      case 'defaults':
      case 'page': {
        const body = this.block();
        return { type: keyword.text, body, span: this.spanFrom(start, this.previous()) };
      }
      case 'target': {
        const selector = this.expect('STRING', 'a CSS selector in quotes');
        const body = this.block();
        return {
          type: 'target',
          selector: selector.text,
          selectorSpan: selector.span,
          body,
          span: this.spanFrom(start, this.previous()),
        };
      }
      case 'use': {
        const path = this.expect('STRING', 'a file path in quotes');
        return { type: 'use', path: path.text, pathSpan: path.span, span: this.spanFrom(start, path) };
      }
      default: {
        const body = this.block();
        return {
          type: 'component',
          name: keyword.text,
          nameSpan: keyword.span,
          body,
          span: this.spanFrom(start, this.previous()),
        };
      }
    }
  }

  private failAt(token: Token, expected: string): never {
    this.error('VRN103', `Unexpected ${describe(token)}: expected ${expected}.`, token.span);
    throw new Recover();
  }

  /** Skips to the start of the next line at brace depth 0 (relative to where the node started). */
  private recoverTop(startIndex: number): void {
    if (this.index === startIndex) this.next();
    let depth = this.depthBetween(startIndex, this.index);
    while (!this.at('EOF')) {
      if (depth <= 0 && this.at('NEWLINE')) return;
      const token = this.next();
      if (token.kind === 'LBRACE') depth++;
      if (token.kind === 'RBRACE') depth--;
    }
  }

  private depthBetween(from: number, to: number): number {
    let depth = 0;
    for (let i = from; i < to; i++) {
      const kind = this.tokens[i]!.kind;
      if (kind === 'LBRACE') depth++;
      if (kind === 'RBRACE') depth--;
    }
    return depth;
  }

  // ---- blocks ----

  private block(): Block {
    const open = this.expect('LBRACE', '`{`');
    const items: Item[] = [];
    while (true) {
      this.skipSeparators();
      if (this.at('RBRACE')) {
        const close = this.next();
        return { items, span: this.spanFrom(open.span.start, close) };
      }
      if (this.at('EOF')) {
        // Only the innermost unclosed block is reported: its outer blocks are unclosed for the same reason.
        if (!this.unclosedReported) {
          const depth = this.tokens.reduce((n, token) => n + (token.kind === 'LBRACE' ? 1 : token.kind === 'RBRACE' ? -1 : 0), 0);
          this.diagnostics.push(
            diagnostic('VRN102', 'Unclosed block: add the matching `}`.', { span: open.span, fix: [closeBlocksFix(this.fileName, this.peek().span.start, Math.max(1, depth))] }),
          );
        }
        this.unclosedReported = true;
        return { items, span: this.spanFrom(open.span.start, this.peek()) };
      }
      const startIndex = this.index;
      try {
        items.push(this.item());
        if (!this.isSeparator() && !this.at('RBRACE') && !this.at('EOF')) {
          this.fail('a new line or `;`');
        }
      } catch (error) {
        if (!(error instanceof Recover)) throw error;
        this.recoverItem(startIndex);
      }
    }
  }

  /** Skips to the next separator or closing brace of the current block. */
  private recoverItem(startIndex: number): void {
    if (this.index === startIndex && !this.at('EOF')) this.next();
    let depth = this.depthBetween(startIndex, this.index);
    while (!this.at('EOF')) {
      if (depth <= 0 && (this.isSeparator() || this.at('RBRACE'))) return;
      const token = this.next();
      if (token.kind === 'LBRACE') depth++;
      if (token.kind === 'RBRACE') depth--;
    }
  }

  private item(): Item {
    const keyword = this.expect('IDENT', 'a declaration');
    const start = keyword.span.start;
    switch (keyword.text) {
      case 'part':
      case 'variant':
      case 'state':
      case 'when': {
        const name = this.expect('IDENT', `a ${keyword.text} name`);
        const body = this.block();
        return { type: keyword.text, name: name.text, nameSpan: name.span, body, span: this.spanFrom(start, this.previous()) };
      }
      case 'ensures': {
        const body = this.block();
        return { type: 'ensures', body, span: this.spanFrom(start, this.previous()) };
      }
      case 'raw': {
        if (this.at('RAW_CSS')) {
          const raw = this.next();
          const cssStart = { line: raw.span.start.line, col: raw.span.start.col + 1 };
          return { type: 'raw', css: raw.text, cssStart, span: this.spanFrom(start, raw) };
        }
        return this.declaration(keyword);
      }
      default:
        return this.declaration(keyword);
    }
  }

  private declaration(keyword: Token): Item {
    const args: Arg[] = [];
    while (!this.isSeparator() && !this.at('RBRACE') && !this.at('EOF')) {
      const token = this.peek();
      if (token.kind === 'LBRACE') {
        const block = this.block();
        args.push({ kind: 'BLOCK', block, span: block.span });
      } else if (ARG_KINDS.has(token.kind)) {
        this.next();
        const arg: TokenArg = { kind: token.kind as TokenArg['kind'], text: token.text, span: token.span };
        if (token.bad) arg.bad = true;
        args.push(arg);
      } else {
        this.fail('an argument, a new line or `;`');
      }
    }
    const last = args.length > 0 ? args[args.length - 1]! : keyword;
    return {
      type: 'declaration',
      keyword: keyword.text,
      keywordSpan: keyword.span,
      args,
      span: { file: this.fileName, start: keyword.span.start, end: last.span.end },
    };
  }
}

function describe(token: Token): string {
  switch (token.kind) {
    case 'NEWLINE':
      return 'end of line';
    case 'EOF':
      return 'end of file';
    case 'STRING':
      return `string "${token.text}"`;
    case 'RAW_CSS':
      return 'raw CSS block';
    default:
      return `\`${token.text}\``;
  }
}
