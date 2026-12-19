import { describe, expect, it } from 'vitest';
import type { ComponentNode, Declaration } from '../../src/parser/ast.js';
import { parse } from '../../src/parser/parser.js';
import { checkSource } from '../../src/resolve/load.js';

describe('parser', () => {
  it('builds the AST of a component with positions', () => {
    const { ast, diagnostics } = parse('card {\n  stack gap m\n  part title { text xl strong }\n  variant featured { surface accent }\n  state hover { lift }\n  ensures { tap >= 44px }\n  raw { color: red; }\n}\n', 'style/main.vrn');
    expect(diagnostics).toEqual([]);
    const card = ast.nodes[0] as ComponentNode;
    expect(card).toMatchObject({ type: 'component', name: 'card', nameSpan: { file: 'style/main.vrn', start: { line: 1, col: 1 } } });
    expect(card.body.items.map((i) => i.type)).toEqual(['declaration', 'part', 'variant', 'state', 'ensures', 'raw']);
    const stack = card.body.items[0] as Declaration;
    expect(stack.keyword).toBe('stack');
    expect(stack.args.map((a) => (a.kind === 'BLOCK' ? '{}' : a.text))).toEqual(['gap', 'm']);
    expect(stack.span.end).toEqual({ line: 2, col: 14 });
  });

  it('parses every top-level block', () => {
    const src = [
      'use "parts/buttons.vrn"',
      'theme { hue 28 }',
      'theme from "./tokens.json" format dtcg { map color.brand.600 -> accent }',
      'policy { raw max 0 }',
      'defaults { ensures { contrast AA } }',
      'page { surface base }',
      'target ".price" { text l }',
      'card { stack }',
    ].join('\n');
    const { ast, diagnostics } = parse(src, 'a.vrn');
    expect(diagnostics).toEqual([]);
    expect(ast.nodes.map((n) => n.type)).toEqual(['use', 'theme', 'theme-from', 'policy', 'defaults', 'page', 'target', 'component']);
  });

  it('accepts empty lines, leading separators and a trailing `;`', () => {
    const { diagnostics } = parse('\n\ncard {\n\n  ;stack gap m;;\n\n  text m;\n}\n\n', 'a.vrn');
    expect(diagnostics).toEqual([]);
  });

  it('parses a declaration with a block argument', () => {
    const { ast } = parse('theme { fonts { body system; display "Fraunces" } }', 'a.vrn');
    const fonts = (ast.nodes[0] as { body: { items: Declaration[] } }).body.items[0]!;
    expect(fonts.args[0]!.kind).toBe('BLOCK');
  });

  it('recovers after an error and reports the next one', () => {
    const { ast, diagnostics } = parse('card {\n  "oops"\n  stack gap m\n  -> x\n}\nbutton { row }\n', 'a.vrn');
    expect(diagnostics.map((d) => [d.code, d.source?.line])).toEqual([
      ['VRN103', 2],
      ['VRN103', 4],
    ]);
    const card = ast.nodes[0] as ComponentNode;
    expect(card.body.items.map((i) => (i.type === 'declaration' ? i.keyword : i.type))).toEqual(['stack']);
    expect(ast.nodes.map((n) => (n.type === 'component' ? n.name : n.type))).toContain('button');
  });

  it('reads a missing separator as extra arguments, which the schema then refuses', () => {
    const { ast, diagnostics } = parse('card { stack gap m part title { text m } }', 'a.vrn');
    expect(diagnostics).toEqual([]);
    const stack = (ast.nodes[0] as ComponentNode).body.items[0] as Declaration;
    expect(stack.args.map((a) => a.kind)).toEqual(['IDENT', 'IDENT', 'IDENT', 'IDENT', 'BLOCK']);
    expect(checkSource('card { stack gap m part title { text m } }').diagnostics.map((d) => d.code)).toEqual(['VRN201']);
  });

  it('reports only the innermost unclosed block', () => {
    const { diagnostics } = parse('card {\n  part title {\n    text m\n', 'a.vrn');
    expect(diagnostics.map((d) => [d.code, d.source?.line, d.source?.col])).toEqual([['VRN102', 2, 14]]);
  });
});
