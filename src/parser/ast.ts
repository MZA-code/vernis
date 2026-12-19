import type { Pos, Span } from '../schema/diagnostics.js';
import type { TokenKind } from './tokens.js';

/** A declaration argument: a token, or a nested block (`fonts { … }`). */
export type Arg = TokenArg | BlockArg;

export interface TokenArg {
  kind: Exclude<TokenKind, 'LBRACE' | 'RBRACE' | 'SEMI' | 'NEWLINE' | 'RAW_CSS' | 'EOF'>;
  text: string;
  span: Span;
  bad?: true;
}

export interface BlockArg {
  kind: 'BLOCK';
  block: Block;
  span: Span;
}

export interface Block {
  items: Item[];
  /** From `{` to `}` inclusive. */
  span: Span;
}

export interface Declaration {
  type: 'declaration';
  keyword: string;
  keywordSpan: Span;
  args: Arg[];
  span: Span;
}

export interface NamedBlock {
  type: 'part' | 'variant' | 'state' | 'when';
  name: string;
  nameSpan: Span;
  body: Block;
  span: Span;
}

export interface EnsuresBlock {
  type: 'ensures';
  body: Block;
  span: Span;
}

export interface RawBlock {
  type: 'raw';
  /** CSS between the braces, unparsed. */
  css: string;
  /** Position of the first character after `{`. */
  cssStart: Pos;
  span: Span;
}

export type Item = Declaration | NamedBlock | EnsuresBlock | RawBlock;

export interface ThemeNode {
  type: 'theme';
  body: Block;
  span: Span;
}

export interface ThemeFromNode {
  type: 'theme-from';
  file: string;
  fileSpan: Span;
  format: string;
  formatSpan: Span;
  body: Block;
  span: Span;
}

export interface SimpleTopNode {
  type: 'policy' | 'defaults' | 'page';
  body: Block;
  span: Span;
}

export interface ComponentNode {
  type: 'component';
  name: string;
  nameSpan: Span;
  body: Block;
  span: Span;
}

export interface TargetNode {
  type: 'target';
  selector: string;
  selectorSpan: Span;
  body: Block;
  span: Span;
}

export interface UseNode {
  type: 'use';
  path: string;
  pathSpan: Span;
  span: Span;
}

export type TopNode = ThemeNode | ThemeFromNode | SimpleTopNode | ComponentNode | TargetNode | UseNode;

export interface FileAst {
  /** Path relative to the config directory, `/` separators. */
  file: string;
  nodes: TopNode[];
}
