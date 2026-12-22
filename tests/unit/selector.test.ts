import { describe, expect, it } from 'vitest';
import { withSuffix } from '../../src/compile/rules.js';
import { checkSelector, globalSelectors } from '../../src/resolve/selector.js';
import { splitSelectorList } from '../../src/util/selector.js';

describe('target selectors (R-003, D-054)', () => {
  it.each([
    '.cart-summary',
    '#app > main .card:not(.legacy)',
    'ul.cart-lines > li, .checkout :is(h2, h3)',
    '[data-note="a;b{c}"]',
    "a[href^='https://']",
    'input[type="checkbox"]:checked + label',
  ])('accepts %s', (selector) => {
    expect(checkSelector(selector)).toBeUndefined();
  });

  it('refuses declarations smuggled in the selector, and offers the selector before them', () => {
    const problem = checkSelector('.x { background: #f0f } .y');
    expect(problem?.message).toContain('contains `{`');
    expect(problem?.prefix).toBe('.x');
  });

  it.each(['.a; .b', '.a } .b {', '.a {'])('refuses the structural character in %s', (selector) => {
    expect(checkSelector(selector)).toBeDefined();
  });

  it.each(['', '   ', '..bad', '.a,', '/* c */ .a'])('refuses %j', (selector) => {
    expect(checkSelector(selector)).toBeDefined();
  });

  // A-004: `.a\\,button` is one selector; split at its comma, every button of the site was restyled.
  it.each([
    ['.a\\,button', ['.a\\,button']],
    ['[data-x="a,b"], .c', ['[data-x="a,b"]', '.c']],
    ['[data-x="a\\",b"], .c', ['[data-x="a\\",b"]', '.c']],
    ['.x:is(a, b), .c', ['.x:is(a, b)', '.c']],
  ])('splits %s at its top-level commas only', (selector, parts) => {
    expect(splitSelectorList(selector)).toEqual(parts);
    expect(withSuffix(selector, ':hover')).toBe(parts.map((p) => `${p}:hover`).join(', '));
  });

  it('offers no prefix when the part before the brace is not a selector', () => {
    expect(checkSelector('{ color: red }')?.prefix).toBeUndefined();
  });
});

describe('global target selectors in integrate mode (D-068)', () => {
  it.each([
    '.cart-summary',
    '#app > main p',
    '[data-product] .price',
    ':is(.a, .b) h3',
    '.card *',
    '.card::before',
    'ul.cart-lines > li, .checkout h2',
  ])('accepts the scoped selector %s', (selector) => {
    expect(globalSelectors(selector)).toBeUndefined();
  });

  it.each(['*', 'h3', 'div > p', 'a:hover', 'a[href]', 'div:not(.legacy)', ':has(.modal)', ':is(.a, b) p', '::selection'])(
    'refuses the unscoped selector %s',
    (selector) => {
      expect(globalSelectors(selector)).toEqual({ global: [selector], kept: [], page: false });
    },
  );

  it.each(['html', 'body', ':root', 'body.home', '.js body', 'HTML'])('refuses %s, which styles the page itself', (selector) => {
    expect(globalSelectors(selector)).toEqual({ global: [selector], kept: [], page: true });
  });

  it('separates the global selectors of a list from the scoped ones, as written', () => {
    expect(globalSelectors('.price,  h3 , .card :is(h2, h3), body')).toEqual({ global: ['h3', 'body'], kept: ['.price', '.card :is(h2, h3)'], page: true });
  });

  it('splits a list at top-level commas only', () => {
    expect(splitSelectorList('.a, [data-x="1,2"], :is(.b, .c)')).toEqual(['.a', '[data-x="1,2"]', ':is(.b, .c)']);
  });
});
