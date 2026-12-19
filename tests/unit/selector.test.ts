import { describe, expect, it } from 'vitest';
import { checkSelector } from '../../src/resolve/selector.js';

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

  it('offers no prefix when the part before the brace is not a selector', () => {
    expect(checkSelector('{ color: red }')?.prefix).toBeUndefined();
  });
});
