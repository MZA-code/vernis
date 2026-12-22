/** The size given by `interactive`, in a browser: large enough, centered, and no effect on a link in a sentence (D-082). */
import { expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { sharedBrowser } from './helpers.js';

const SOURCE = `theme { hue 250 }
page { surface base; text m }
row-link { row align center; pad x s; interactive }
icon { row align center justify center; interactive }
plain { pad x s; interactive }
area { pad s; border strong; interactive }
`;
const BODY = `<div style="display:flex">
<a class="v-row-link" id="row" href="#"><span>Docs</span></a>
<button class="v-icon" id="icon"><span style="width:10px;height:10px"></span></button>
<a class="v-plain" id="block" href="#"><span>Docs</span></a>
<button class="v-plain" id="button"><span>Docs</span></button>
</div>
<p id="p">Read the <a class="v-plain" id="inline" href="#"><span>terms</span></a> first.</p><p id="p0">Read the terms first.</p>
<textarea class="v-area" id="area" rows="4"></textarea>`;

it('is reached by construction, with a centered content', async () => {
  const { css } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => SOURCE });
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.setContent(`<!doctype html><html lang="en"><head><title>T</title><style>${css!}</style></head><body>${BODY}</body></html>`);
    const boxes = await page.evaluate(() =>
      ['row', 'icon', 'block', 'button'].map((id) => {
        const e = document.getElementById(id)!;
        const [outer, inner] = [e.getBoundingClientRect(), e.firstElementChild!.getBoundingClientRect()];
        return { id, height: outer.height, width: outer.width, offCenter: Math.abs(inner.top - outer.top - (outer.bottom - inner.bottom)) };
      }),
    );
    for (const box of boxes) {
      expect(box.height, box.id).toBe(44);
      expect(box.offCenter, box.id).toBeLessThanOrEqual(2);
    }
    expect(boxes.find((b) => b.id === 'icon')!.width).toBe(44);
    const height = (id: string) => page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().height, id);
    expect(await height('p')).toBe(await height('p0'));
    expect(await page.evaluate(() => getComputedStyle(document.getElementById('area')!).alignContent)).toBe('normal');
  } finally {
    await page.close();
  }
});
