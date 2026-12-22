/** `interactive` gives the size asked by `tap`, on each axis where the content stays centered (D-082). */
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { NOT_A_BOX } from '../../src/compile/emit.js';
import { DEFAULT_CONFIG } from '../../src/config.js';

function rules(source: string, mode: 'create' | 'integrate' = 'create'): (selector: string) => string {
  const result = build({ ...DEFAULT_CONFIG, mode, entry: 'main.vrn' }, { readFile: () => source });
  expect(result.diagnostics.map((d) => d.message)).toEqual([]);
  return (selector) =>
    [...result.css!.matchAll(/^ *([^{}\n@]+) \{([^{}]*)\}/gm)]
      // The size is in a rule of its own, which leaves checkboxes and radio buttons out (D-084).
      .filter((m) => m[1] === selector || m[1] === `${selector}${NOT_A_BOX}`)
      .map((m) => m[2]!.replace(/\s+/g, ' ').trim())
      .join(' ');
}
const sizes = (css: string): string[] => [...css.matchAll(/min-(block|inline)-size: [^;]+/g)].map((m) => m[0]);

describe('size of `interactive` elements', () => {
  it.each([
    ['row align center', ['min-block-size: 44px']],
    ['row align center justify center', ['min-block-size: 44px', 'min-inline-size: 44px']],
    ['stack align center', ['min-inline-size: 44px']],
    ['text m align center', ['min-block-size: 44px', 'min-inline-size: 44px']],
    ['pad s', ['min-block-size: 44px']],
    // The content would stick to an edge of the larger box: `check` measures these, as before.
    ['row gap s', []],
    ['row align start justify between', []],
    ['stack gap s', []],
    ['grid min 8rem', []],
    // A fixed shape or an explicit minimum is kept.
    ['row align center justify center; ratio 1/1; width 2rem', []],
    ['row align center justify center; min 3rem', ['min-block-size: 44px', 'min-inline-size: 3rem']],
  ])('`%s`', (body, expected) => {
    expect(sizes(rules(`box { ${body}; interactive }`)('.v-box')).sort()).toEqual(expected);
    expect(sizes(rules(`box { interactive; ${body} }`)('.v-box')).sort()).toEqual(expected);
  });

  it('gives nothing without `interactive`, nor in a state', () => {
    expect(sizes(rules('box { row align center }')('.v-box'))).toEqual([]);
    expect(sizes(rules('box { row align center; state hover { interactive } }')('.v-box:hover'))).toEqual([]);
  });

  it('centers the text of a block, except in a textarea', () => {
    const css = rules('box { pad s; interactive }');
    expect(css('.v-box:where(:not(textarea))')).toBe('align-content: center;');
    expect(css('.v-box')).not.toContain('align-content');
    expect(rules('box { row align center; interactive }')('.v-box:where(:not(textarea))')).toBe('');
  });

  it('follows the threshold in force: component, defaults, policy, relax', () => {
    const of = (source: string) => sizes(rules(source)('.v-box'));
    expect(of('box { row align center; interactive; ensures { tap >= 48px } }')).toEqual(['min-block-size: 48px']);
    expect(of('defaults { ensures { tap >= 24px } }\nbox { row align center; interactive }')).toEqual(['min-block-size: 24px']);
    expect(of('policy { tap >= 50px }\nbox { row align center; interactive }')).toEqual(['min-block-size: 50px']);
    expect(of('box { row align center; interactive; ensures { relax tap "dense pagination, wanted by the design" } }')).toEqual([]);
  });

  it('works in parts and variants, a variant with the layout of its base', () => {
    const css = rules('box { row align center; part link { row align center; interactive }; variant go { interactive } }');
    expect(sizes(css('.v-box__link'))).toEqual(['min-block-size: 44px']);
    expect(sizes(css('.v-box--go'))).toEqual(['min-block-size: 44px']);
    expect(sizes(css('.v-box'))).toEqual([]);
  });

  it('includes the padding without the reset of creation mode, and leaves the elements of the site alone', () => {
    const css = rules('box { row align center; interactive }\ntarget ".site-link" { row align center; interactive }', 'integrate');
    expect(css('.v-box')).toContain('box-sizing: border-box;');
    expect(sizes(css('.site-link'))).toEqual([]);
    expect(css('.site-link')).not.toContain('box-sizing');
  });
});
