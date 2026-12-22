/** The largest spaces in a browser: today's value on a phone, larger on a wide window, no step in between (D-091). */
import { expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { sharedBrowser } from './helpers.js';

it('grow with the window, and the others do not', async () => {
  const { css, diagnostics } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => ['l', 'xl', '2xl', '3xl'].map((s) => `s-${s} { stack gap ${s} }`).join('\n') });
  expect(diagnostics).toEqual([]);
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.setContent(`<!doctype html><style>${css!}</style>${['l', 'xl', '2xl', '3xl'].map((s) => `<div class="v-s-${s}"></div>`).join('')}`);
    const at = async (width: number) => {
      await page.setViewportSize({ width, height: 800 });
      return page.evaluate(() => [...document.querySelectorAll('div')].map((e) => Math.round(parseFloat(getComputedStyle(e).rowGap) * 10) / 10));
    };
    expect(await at(320)).toEqual([24, 32, 48, 64]);
    expect(await at(375)).toEqual([24, 32, 48, 64]);
    expect(await at(1280)).toEqual([24, 40, 72, 104]);
    expect(await at(1920)).toEqual([24, 40, 72, 104]);
    const middle = await at(828);
    expect(middle[0]).toBe(24);
    expect(middle[3]).toBeGreaterThan(80);
    expect(middle[3]).toBeLessThan(88);
  } finally {
    await page.close();
  }
});
