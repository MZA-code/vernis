/** Tones and extra accents measured in the browser (D-089, D-090): every text role stays readable, light and dark. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { parseConfig } from '../../src/config.js';
import { checkDir, sharedBrowser } from './helpers.js';

const TONES = ['success', 'warning', 'danger'];
const ROLES = ['fg', 'muted', 'accent', ...TONES];
const EXTRA = ['accent2', 'accent3', 'accent4', 'accent5'];
const COMPONENTS = `${TONES.map((t) => `box-${t} { stack gap s; pad m; surface ${t}; border strong }`).join('\n')}
${ROLES.map((r) => `t-${r} { text s ${r} }`).join('\n')}
field { pad m; border danger }
`;
const COVERS = `${EXTRA.map((e) => `cover-${e} { pad m; surface ${e} }`).join('\n')}\n`;
const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tones</title><link rel="stylesheet" href="vernis.css"></head><body><main>
${TONES.map((t) => `<div class="v-box-${t}">${ROLES.map((r) => `<p class="v-t-${r}">Text ${r}</p>`).join('')}</div>`).join('\n')}
<div class="v-field" id="field">Field</div>
${EXTRA.map((e) => `<div class="v-cover-${e}"><p>AB</p>${ROLES.map((r) => `<p class="v-t-${r}">Text ${r}</p>`).join('')}</div>`).join('\n')}</main></body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'vernis-tones-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const project = (source: string, mode: 'create' | 'integrate') => {
  writeFileSync(join(dir, 'main.vrn'), source);
  writeFileSync(join(dir, 'index.html'), HTML);
  writeFileSync(join(dir, 'vernis.config.json'), JSON.stringify({ entry: 'main.vrn', out: 'vernis.css', mode, pages: ['index.html'] }));
};

describe('tone surfaces', { timeout: 120_000 }, () => {
  it.each([
    ['AA', 'theme { hue 200; mood cool }\npage { surface base; text m }\n'],
    ['AAA', 'theme { hue 60; mood warm; contrast AAA }\ndefaults { ensures { contrast AAA } }\npage { surface base; text m }\n'],
  ])('keep every role readable in the generated theme (%s)', async (_, head) => {
    project(head + COMPONENTS + COVERS, 'create');
    expect((await checkDir(dir)).diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([]);
  });

  it('keep every role readable, and red, with an imported design system on a tinted background', async () => {
    const color = { $type: 'color', bg: { $value: '#f7f9fc' }, ink: { $value: '#1b1f24' }, brand: { $value: '#0b5cad' }, ok: { $value: '#1a7f37' }, warn: { $value: '#8a5a00' }, error: { $value: '#b42318' }, a: { $value: '#7a2e6b' }, b: { $value: '#ffd60a' }, c: { $value: '#1f6f5c' }, d: { $value: '#a34100' } };
    writeFileSync(join(dir, 't.json'), JSON.stringify({ color, space: { $type: 'dimension', s: { $value: '8px' }, m: { $value: '16px' } }, size: { $type: 'dimension', s: { $value: '14px' } } }));
    const maps = ['bg -> bg', 'ink -> fg', 'brand -> accent', 'ok -> success', 'warn -> warning', 'error -> danger', 'a -> accent2', 'b -> accent3', 'c -> accent4', 'd -> accent5'].map((m) => `  map color.${m}`).join('\n');
    project(`theme from "t.json" format dtcg {\n${maps}\n  map space.* -> space\n  map size.* -> text\n}\n${COMPONENTS}${COVERS}`, 'integrate');
    const result = await checkDir(dir);
    expect(result.diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([]);

    // The browser resolves `color-mix()` as the import does: a pink, not a blue pulled by the background.
    const read = (path: string) => readFileSync(join(dir, path), 'utf8');
    writeFileSync(join(dir, 'vernis.css'), build(parseConfig(read('vernis.config.json')).config!, { readFile: read }).css!);
    const page = await (await sharedBrowser()).newPage();
    try {
      await page.setContent(HTML.replace(/<link[^>]*>/, `<style>${read('vernis.css')}</style>`));
      const [r, g, b] = await page.evaluate(() => {
        const context = document.createElement('canvas').getContext('2d')!;
        context.fillStyle = getComputedStyle(document.querySelector('.v-box-danger')!).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      });
      expect(r).toBeGreaterThan(g! + 10);
      expect(r).toBeGreaterThan(b! + 5);
    } finally {
      await page.close();
    }
  });
});
