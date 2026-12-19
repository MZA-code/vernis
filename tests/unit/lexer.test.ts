import { describe, expect, it } from 'vitest';
import { classify, lex } from '../../src/parser/lexer.js';

const kinds = (src: string) => lex(src, 'a.vrn').tokens.map((t) => t.kind);
const texts = (src: string) => lex(src, 'a.vrn').tokens.filter((t) => t.kind !== 'EOF').map((t) => `${t.kind}:${t.text}`);
const codes = (src: string) => lex(src, 'a.vrn').diagnostics.map((d) => d.code);

describe('word classification (docs/02 §3)', () => {
  it.each([
    ['320..1920', 'RANGE'],
    ['16/9', 'RATIO'],
    ['28', 'NUMBER'],
    ['1.25', 'NUMBER'],
    ['0', 'NUMBER'],
    ['16rem', 'LENGTH'],
    ['65ch', 'LENGTH'],
    ['100%', 'LENGTH'],
    ['50vw', 'LENGTH'],
    ['30kb', 'BYTES'],
    ['color.brand.600', 'PATH'],
    ['spacing.*', 'PATH'],
    ['space.m', 'PATH'],
    ['stack', 'IDENT'],
    ['2xl', 'IDENT'],
    ['AA', 'IDENT'],
    ['only-theme-values', 'IDENT'],
  ])('%s is %s', (word, kind) => {
    expect(classify(word)).toBe(kind);
  });

  it('rejects malformed words', () => {
    expect(classify('a..b')).toBeUndefined();
    expect(classify('*')).toBeUndefined();
  });
});

describe('lexer', () => {
  it('reads symbols, comparators and arrows', () => {
    expect(texts('tap >= 44px; map a.b -> accent { }')).toEqual([
      'IDENT:tap',
      'COMPARATOR:>=',
      'LENGTH:44px',
      'SEMI:;',
      'IDENT:map',
      'PATH:a.b',
      'ARROW:->',
      'IDENT:accent',
      'LBRACE:{',
      'RBRACE:}',
    ]);
  });

  it('reports an unknown unit once, and keeps a bad token', () => {
    const { tokens, diagnostics } = lex('width 16pt', 'a.vrn');
    expect(diagnostics.map((d) => d.code)).toEqual(['VRN104']);
    expect(tokens[1]).toMatchObject({ kind: 'IDENT', text: '16pt', bad: true });
  });

  it('accepts digit-led scale steps', () => {
    expect(codes('pad y 3xl; text 4xl; gap 2xs')).toEqual([]);
  });

  it('treats `# ` as a comment and `#hex` as a color literal', () => {
    expect(texts('text m # muted is too light\ncolor #6b7280')).toEqual(['IDENT:text', 'IDENT:m', 'NEWLINE:\n', 'IDENT:color', 'HEX:#6b7280']);
    expect(texts('##### section')).toEqual([]);
    expect(codes('#todo later')).toEqual(['VRN100']);
  });

  it('reads strings with escapes', () => {
    const [token] = lex('"say \\"hi\\" \\\\ ok"', 'a.vrn').tokens;
    expect(token).toMatchObject({ kind: 'STRING', text: 'say "hi" \\ ok' });
  });

  it('reports an unterminated string at its opening quote', () => {
    const { diagnostics } = lex('relax fits "why\nnext', 'a.vrn');
    expect(diagnostics[0]).toMatchObject({ code: 'VRN101', source: { line: 1, col: 12 } });
  });

  it('counts columns in code points and lines across CRLF, and ignores a BOM', () => {
    const { tokens } = lex('\uFEFFcard {\r\n  text "🎨 x" m\r\n}', 'a.vrn');
    const m = tokens.find((t) => t.text === 'm')!;
    expect(m.span.start).toEqual({ line: 2, col: 14 });
    expect(tokens[0]!.span.start).toEqual({ line: 1, col: 1 });
    expect(kinds('a\r\nb\rc')).toEqual(['IDENT', 'NEWLINE', 'IDENT', 'NEWLINE', 'IDENT', 'EOF']);
  });

  it('reads raw CSS verbatim: #, nested braces, strings and comments', () => {
    const css = '\n  background: #fff url("a}.png"); /* } */\n  @supports (x: y) { color: red; }\n';
    const { tokens, diagnostics } = lex(`raw {${css}}\ntext m`, 'a.vrn');
    expect(diagnostics).toEqual([]);
    expect(tokens[1]).toMatchObject({ kind: 'RAW_CSS', text: css });
    expect(tokens[1]!.span.start).toEqual({ line: 1, col: 5 });
    expect(tokens.slice(2).map((t) => t.text)).toEqual(['\n', 'text', 'm', '']);
  });

  it('keeps `raw` as a word when it is not followed by `{`', () => {
    expect(texts('raw max 0')).toEqual(['IDENT:raw', 'IDENT:max', 'NUMBER:0']);
  });

  it('reports an unclosed raw block', () => {
    expect(codes('raw {\n  color: red;\n')).toEqual(['VRN102']);
  });
});
