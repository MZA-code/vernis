/** Three writings that every agent of the E2 pilot tried first: `wrap anywhere`, `min 0`, `raw` in a state (D-083). */
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { applyEdits } from '../../src/fix/apply.js';

const run = (source: string) => build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => source });
const errors = (source: string) => run(source).diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
const css = (source: string): string => {
  expect(errors(source)).toEqual([]);
  return run(source).css!.replace(/\s+/g, ' ');
};

describe('`wrap anywhere`', () => {
  it('stands alone, or inside `text`', () => {
    expect(css('box { text s; wrap anywhere }')).toContain('overflow-wrap: anywhere;');
    expect(css('box { text s muted wrap anywhere }')).toContain('overflow-wrap: anywhere;');
  });

  it('leaves `wrap` free as a component or part name, and as the flag of `row`', () => {
    const out = css('wrap { center max 72rem; part wrap { row gap s wrap } }');
    expect(out).toContain('.v-wrap {');
    expect(out).toContain('.v-wrap__wrap { display: flex; flex-direction: row; flex-wrap: wrap;');
  });

  it('is found on the line of another keyword, but a lone `wrap` is not a declaration', () => {
    const [d] = run('box { pad s wrap anywhere }').diagnostics;
    expect(applyEdits('box { pad s wrap anywhere }', d!.fix[0]!.edits)).toBe('box { pad s ; wrap anywhere }');
    expect(run('box { stack wrap }').diagnostics[0]!.message).not.toContain('starts a new declaration');
  });
});

describe('`0` as a length', () => {
  it.each([
    ['min 0', 'min-inline-size: 0px;'],
    ['width 0', 'inline-size: 0px;'],
    ['switch at 0', 'calc((0px - 100%) * 999)'],
    ['grid min 0', 'minmax(min(0px, 100%), 1fr)'],
  ])('`%s`', (body, expected) => expect(css(`box { ${body} }`)).toContain(expected));

  it('is the only number without a unit', () => {
    expect(errors('box { min 12 }')).toEqual(['VRN201']);
    expect(errors('theme { base 0 }\nbox { pad m }')).toEqual(['VRN300']);
  });

  it('does not cancel the size of `interactive`', () => {
    expect(css('box { row align center justify center; min 0; interactive }')).toContain('min-inline-size: 44px;');
    expect(css('box { row align center justify center; min 3rem; interactive }')).not.toContain('min-inline-size: 44px;');
  });
});

describe('`raw` in a state', () => {
  it('applies to the element in that state, after its own raw blocks', () => {
    const out = css('skip { state focus { text strong; raw { top: 0; } }; raw { position: absolute; top: -10rem; } }\ncard { variant wide { raw { top: 1px; } }; part a { state disabled { raw { top: 2px; } } } }');
    expect(out).toContain('.v-skip:focus-visible { top: 0; }');
    expect(out.indexOf('.v-skip:focus-visible { top: 0; }')).toBeGreaterThan(out.indexOf('top: -10rem'));
    expect(out).toMatch(/\.v-card__a:disabled, \.v-card__a\[aria-disabled="?true"?\] \{ top: 2px; \}/);
  });

  it('works in a target, unlayered and last', () => {
    const out = css('target ".x" { raw { top: 1px; }; state hover { raw { top: 2px; } } }');
    expect(out.indexOf('.x:hover { top: 2px; }')).toBeGreaterThan(out.indexOf('.x { top: 1px; }'));
    expect(out).not.toMatch(/@layer vernis\.raw \{[^}]*top/);
  });

  it('is counted, limited and checked like any raw block', () => {
    const source = 'link { interactive; row align center; state hover { raw { transition: top 1s; } }; state focus { raw { outline: none; } } }';
    expect(run(source).map!.raw).toHaveLength(2);
    const codes = run(source).diagnostics.map((d) => d.code);
    expect(run(source).diagnostics.find((d) => d.code === 'VRN406')!.message).toContain('2 blocks (2 lines)');
    expect(codes).toContain('VRN401');
    expect(codes).toContain('VRN405');
    expect(errors(`policy { raw max 0 }\nlink { state hover { raw { top: 1px; } } }`)).toEqual(['VRN602']);
  });

  it('counts once in the size of its component', () => {
    const size = (body: string) => run(`policy { css-budget 1kb }\nlink { ${body} }`).diagnostics.find((d) => d.code === 'VRN402')!.message;
    expect(size('state hover { raw { top: 1px; } }')).toContain('link (29 bytes)');
  });

  it('reports invalid CSS at its position', () => {
    const [d] = run('link {\n  state hover { raw { top 1px; } }\n}').diagnostics;
    expect([d!.code, d!.source!.line]).toEqual(['VRN107', 2]);
  });
});
