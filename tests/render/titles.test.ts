/** Titles in a browser: size by window width, tight letters that small texts inside do not inherit (D-092). */
import { expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { sharedBrowser } from './helpers.js';

it('grow with the window, and keep their tight letters to themselves', async () => {
  const { css, diagnostics } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => 'theme { fonts { display serif } }\nbig { text 4xl strong font display }\nmid { text xl }\nsmall { text s }' });
  expect(diagnostics).toEqual([]);
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.setContent(`<!doctype html><style>${css!}</style><h1 class="v-big">Title <span class="v-small">note</span></h1><h2 class="v-mid">Part</h2>`);
    const at = async (width: number) => {
      await page.setViewportSize({ width, height: 800 });
      return page.evaluate(() => ['.v-big', '.v-mid', '.v-small'].map((s) => { const c = getComputedStyle(document.querySelector(s)!); return [Math.round(parseFloat(c.fontSize)), c.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(c.letterSpacing) * 100) / 100]; }));
    };
    expect(await at(320)).toEqual([[38, -0.76], [25, -0.5], [13, 0]]);
    expect(await at(1280)).toEqual([[60, -1.19], [25, -0.5], [13, 0]]);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).toContain('ui-serif');
  } finally {
    await page.close();
  }
});
