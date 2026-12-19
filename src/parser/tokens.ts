import type { Span } from '../schema/diagnostics.js';

/** Lexemes of docs/02 §3. */
export type TokenKind =
  | 'IDENT'
  | 'NUMBER'
  | 'LENGTH'
  | 'BYTES'
  | 'RATIO'
  | 'RANGE'
  | 'PATH'
  | 'STRING'
  | 'HEX'
  | 'COMPARATOR'
  | 'ARROW'
  | 'LBRACE'
  | 'RBRACE'
  | 'SEMI'
  | 'NEWLINE'
  | 'RAW_CSS'
  | 'EOF';

export interface Token {
  kind: TokenKind;
  /** Source text of the token (for STRING: the unescaped value; for RAW_CSS: the CSS between the braces). */
  text: string;
  span: Span;
  /** Set on a word that already produced a lexical diagnostic: later stages ignore it. */
  bad?: true;
}

/** Kinds that can be a declaration argument (docs/02 §11, `arg`), besides a nested block. */
export const ARG_KINDS: ReadonlySet<TokenKind> = new Set<TokenKind>([
  'IDENT',
  'NUMBER',
  'LENGTH',
  'BYTES',
  'RATIO',
  'RANGE',
  'PATH',
  'STRING',
  'HEX',
  'COMPARATOR',
  'ARROW',
]);
