/** Checkboxes and radio buttons: their own size, and a target that includes their label (A-029, D-084). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { checkDir, sharedBrowser } from './helpers.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const PAGE = 'page { surface base; text m }\n';
const html = (body: string, head = '<link rel="stylesheet" href="/dist/vernis.css">') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>${head}</head><body>${body}</body></html>`;

async function check(vrn: string, body: string) {
  const dir = mkdtempSync(join(tmpdir(), 'vernis-checkbox-'));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'main.vrn'), PAGE + vrn);
  writeFileSync(join(dir, 'index.html'), html(body));
  writeFileSync(join(dir, 'vernis.config.json'), JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024], schemes: ['light'] }));
  return (await checkDir(dir)).diagnostics;
}

describe.concurrent('checkboxes and radio buttons', { timeout: 60_000 }, () => {
  it.each(['checkbox', 'radio'])('leaves a %s next to its text', async (type) => {
    const { css } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => `${PAGE}check { interactive }\nfield { row align center gap s }` });
    const page = await (await sharedBrowser()).newPage();
    try {
      await page.setContent(html(['', ' class="v-field"'].map((label) => `<p><label${label}><input type="${type}" class="v-check"><span>Check me</span></label></p>`).join(''), `<style>${css!}</style>`));
      const offsets = await page.evaluate(() => [...document.querySelectorAll('label')].map((l) => {
        const [a, b] = [...l.children].map((e) => e.getBoundingClientRect());
        return Math.abs(a!.top + a!.height / 2 - (b!.top + b!.height / 2));
      }));
      expect(offsets).toHaveLength(2);
      for (const offset of offsets) expect(offset).toBeLessThanOrEqual(2);
    } finally {
      await page.close();
    }
  });

  it('counts the label as part of the target, around the box or linked with `for`', async () => {
    const vrn = 'check { interactive }\nfield { row align center gap s; interactive }\n';
    const wrapped = '<label class="v-field"><input type="checkbox" class="v-check"> Weekly report</label>';
    const linked = '<div style="display:flex"><input type="radio" class="v-check" id="r"><label class="v-field" for="r">Weekly report</label></div>';
    expect(await check(vrn, wrapped + linked)).toEqual([]);
  });

  it('does not count the space between the box and a label away from it', async () => {
    const stacked = '<input type="checkbox" class="v-check" id="c"><div style="height:60px"></div><div><label class="v-field" for="c">Weekly report</label></div>';
    expect((await check('check { interactive }\nfield { text m }\n', stacked)).map((d) => d.code)).toEqual(['VRN503']);
  });

  it('asks for a label when there is none, and proposes no padding, without effect on a native box', async () => {
    const [d, ...rest] = await check('check { interactive }\n', '<input type="checkbox" class="v-check" aria-label="Weekly">');
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ code: 'VRN503', component: 'check' });
    expect(d!.message).toContain('<label>');
    expect(d!.fix ?? []).toEqual([]);
  });

  it('accepts `relax tap` on the box or on the label', async () => {
    const body = '<label class="v-field"><input type="checkbox" class="v-check"> Weekly</label>';
    const relax = 'ensures { relax tap "dense table, wanted by the design" }';
    expect(await check(`check { interactive; ${relax} }\nfield { text s }\n`, body)).toEqual([]);
    expect(await check(`check { interactive }\nfield { text s; ${relax} }\n`, body)).toEqual([]);
  });
});
