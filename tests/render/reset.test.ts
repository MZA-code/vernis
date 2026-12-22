/** Elements of the program start without the browser's look, and `selected` follows `aria-current` (E2 pilot, D-079). */
import { expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { sharedBrowser } from './helpers.js';

const SOURCE = `theme { hue 250 }
page { surface base; text m }
box { text m }
padded { pad m }
nav-link { text m; state selected { text strong } }
`;

const ELEMENTS = (cls: string) => `<ul${cls}><li>One</li></ul><ol${cls}><li>One</li></ol><dl><dt>T</dt><dd${cls}>D</dd></dl>
<fieldset${cls}><legend${cls}>L</legend></fieldset><address${cls}>A</address><table${cls}><tr><td>C</td></tr></table>`;

async function read(body: string, script: string): Promise<unknown> {
  const { css } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => SOURCE });
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.setContent(`<!doctype html><html lang="en"><head><title>T</title><style>${css!}</style></head><body>${body}</body></html>`);
    return await page.evaluate(script);
  } finally {
    await page.close();
  }
}

const LOOK = `[...document.querySelectorAll('ul, ol, dd, fieldset, legend, address, table')].map((e) => { const s = getComputedStyle(e);
  return [e.localName, s.paddingInlineStart, s.marginInlineStart, s.borderTopWidth, s.listStyleType, s.fontStyle, s.borderCollapse].join(' '); })`;

it('removes the look of the browser from the elements of the program only', async () => {
  expect(await read(ELEMENTS(' class="v-box"'), LOOK)).toEqual([
    'ul 0px 0px 0px none normal separate',
    'ol 0px 0px 0px none normal separate',
    'dd 0px 0px 0px disc normal separate',
    'fieldset 0px 0px 0px disc normal separate',
    'legend 0px 0px 0px disc normal separate',
    'address 0px 0px 0px disc normal separate',
    'table 0px 0px 0px disc normal collapse',
  ]);
  // Running text keeps its bullets, its indents and its frames.
  const bare = (await read(ELEMENTS(''), LOOK)) as string[];
  expect(bare[0]).toBe('ul 40px 0px 0px disc normal separate');
  expect(bare[2]).toMatch(/^dd 0px 40px /);
  expect(bare[3]).toMatch(/^fieldset \S+ 2px 2px /);
  expect(bare[5]).toContain(' italic ');
});

it('aligns a `th` of the program like a `td`, and keeps its weight (A-032)', async () => {
  const table = (cls: string, attr = '') => `<table ${attr}><tr><th${cls}>H</th></tr></table>`;
  const look = `[...document.querySelectorAll('th')].map((e) => { const s = getComputedStyle(e); return s.textAlign + ' ' + s.fontWeight; })`;
  expect(await read(table(' class="v-box"') + table(' class="v-box"', 'style="text-align: end"') + table(''), look)).toEqual(['start 700', 'end 700', 'center 700']);
});

it('lets the component decide: its padding wins over the reset', async () => {
  expect(await read('<ul class="v-padded"><li>One</li></ul>', `getComputedStyle(document.querySelector('ul')).paddingInlineStart`)).toBe('16px');
});

it('styles the current page or step with `state selected`', async () => {
  const link = (attr: string) => `<a class="v-nav-link" href="#" ${attr}>x</a>`;
  const weights = await read(['', 'aria-current="page"', 'aria-current="step"', 'aria-current="false"', 'aria-selected="true"'].map(link).join(''), `[...document.querySelectorAll('a')].map((e) => Number(getComputedStyle(e).fontWeight) > 400)`);
  expect(weights).toEqual([false, true, true, false, true]);
});
