/** `vernis audit` on pages it knows nothing about: no false alert, no missed defect (D-095, D-096). */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runCli } from '../../src/cli.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const LONG = 'A sentence that is much too long to hold on a single line of a phone, whatever its size';
const SCROLL = `<p style="width:1500px;margin:0">${LONG}</p>`;

interface Found {
  severity: string;
  code: string;
  measured?: string;
  where: { selector: string; schemes: string[] };
}

/** One page and one configuration; returns `severity code selector` per diagnostic, and the summary. */
async function audit(body: string, { args = [], config, head = '' }: { args?: string[]; config?: object; head?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'vernis-audit-'));
  temps.push(dir);
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>${head}<style>body{margin:0}</style></head><body>${body}</body></html>`);
  writeFileSync(join(dir, 'audit.json'), JSON.stringify({ pages: ['index.html'], viewports: [375, 1024], ...config }));
  let out = '';
  const io = { cwd: dir, out: (t: string) => void (out += t), err: (t: string) => void (out += t) };
  const exit = await runCli(['audit', '--config', 'audit.json', '--format', 'json', ...args], io);
  const report = JSON.parse(out) as { diagnostics: Found[]; summary: Record<string, unknown> };
  return { exit, summary: report.summary, diagnostics: report.diagnostics, found: report.diagnostics.map((d) => `${d.severity} ${d.code} ${d.where?.selector}`).sort() };
}

describe.concurrent('vernis audit: overflow', { timeout: 120_000 }, () => {
  it('accepts an area that scrolls, and warns when the keyboard cannot reach it', async () => {
    const { exit, found } = await audit(`<div id="a" style="overflow-x:auto">${SCROLL}</div><div id="b" tabindex="0" style="overflow-x:auto;height:20px;overflow-y:hidden">${SCROLL}</div>`);
    expect(found).toEqual(['warning VRN506 #a']);
    expect(exit).toBe(0);
  });

  it('still reports text cut off by `overflow: hidden`, beside an area that scrolls', async () => {
    const { exit, found } = await audit(`<div tabindex="0" style="overflow-x:auto">${SCROLL}</div><div id="cut" style="overflow:hidden;white-space:nowrap">${LONG}</div>`);
    expect(found).toEqual(['error VRN502 #cut']);
    expect(exit).toBe(1);
  });

  it('reports a control and a frame cut off, not a cropped image', async () => {
    const image = '<img alt="" style="width:600px;height:20px;max-width:none">';
    const { found } = await audit(`<div style="overflow:hidden">${image}</div><div id="frame" style="overflow:hidden"><iframe title="f" style="width:600px;height:20px"></iframe></div>`);
    expect(found).toEqual(['error VRN502 #frame']);
  });

  it('finds what widens the page beside another defect', async () => {
    const { found } = await audit(`<div id="cut" style="overflow:hidden;white-space:nowrap">${LONG}</div><main id="m"><div style="width:500px">Wide</div></main>`);
    expect(found).toEqual(['error VRN502 #cut', 'error VRN502 #m']);
  });

  it('ignores a negative margin, and reports text that leaves its box', async () => {
    const row = '<div style="padding:0 15px"><div style="width:200px"><div style="margin-right:-15px">Row</div></div></div>';
    const { found } = await audit(`${row}<div id="card" style="width:120px;background:#eee">Unbreakable-word-in-a-narrow-card</div><div id="tight" style="width:80px;background:#eee">Incomprehensibilities</div>`);
    expect(found).toContain('error VRN502 #tight');
    expect(found.filter((f) => !/#(tight|card)$/.test(f))).toEqual([]);
  });

  it('only warns about the slides of a carousel', async () => {
    const slides = `<div style="display:flex;transform:translate3d(-40px,0,0)">${'<div style="flex:none;width:300px">One slide with some text that fills it entirely</div>'.repeat(5)}</div>`;
    const { exit, found } = await audit(`<div id="car" style="overflow:hidden;max-width:375px">${slides}</div>`);
    expect(found).toEqual(['warning VRN502 #car']);
    expect(exit).toBe(0);
  });
});

describe.concurrent('vernis audit: tap targets and text', { timeout: 120_000 }, () => {
  const button = (id: string, size: number) => `<button id="${id}" style="width:${size}px;height:${size}px;padding:0;border:0;margin:0;display:block">x</button>`;

  it('requires 24px, advises 44px, and requires 44px with --strict', async () => {
    const body = `${button('b20', 20)}${button('b20b', 20)}<div style="height:60px"></div>${button('b30', 30)}<div style="height:60px"></div>${button('b44', 44)}`;
    const { exit, found } = await audit(body);
    expect(found).toEqual(['error VRN503 #b20', 'error VRN503 #b20b', 'warning VRN503 #b30']);
    expect(exit).toBe(1);
    expect((await audit(button('b30', 30))).exit).toBe(0);
    expect((await audit(button('b30', 30), { args: ['--strict'] })).exit).toBe(1);
  });

  it('knows the spacing exception of WCAG AA, but not for a size that was asked', async () => {
    const body = `<div style="padding:60px">${button('alone', 20)}</div>`;
    expect((await audit(body)).found).toEqual(['warning VRN503 #alone']);
    expect((await audit(body, { args: ['--tap', '24'] })).found).toEqual(['error VRN503 #alone']);
  });

  it('skips a scrolling area with a tabindex and a skip link out of the page', async () => {
    const skip = '<a href="#m" style="position:absolute;top:-60px;left:0;padding:2px;display:block">Skip</a>';
    expect((await audit(`${skip}<div id="m" tabindex="0" style="overflow-x:auto;height:20px;overflow-y:hidden">${SCROLL}</div>`)).found).toEqual([]);
    expect((await audit(`${button('n', 44)}<div id="r" role="button" tabindex="0" style="height:16px;width:16px"></div>${button('o', 44)}`)).found).toEqual(['error VRN503 #r']);
  });

  it('skips the text of an icon button that is cut off whole', async () => {
    const icon = '<button style="width:44px;height:44px;overflow:hidden;white-space:nowrap;padding:0;border:0;text-indent:60px;font-size:8px;text-align:left">Menu</button>';
    expect((await audit(`${icon}<p id="tiny" style="font-size:8px">Tiny</p>`)).found).toEqual(['error VRN504 #tiny']);
  });
});

describe.concurrent('vernis audit: modes, thresholds and exceptions', { timeout: 120_000 }, () => {
  const dark = '<style>:root{color-scheme:light dark}@media(prefers-color-scheme:dark){p{color:#333}}</style>';

  it('measures the dark mode by default', async () => {
    const { diagnostics, summary } = await audit('<p id="p">Text</p>', { head: dark });
    expect(summary['schemes']).toEqual(['light', 'dark']);
    expect(diagnostics.map((d) => [d.code, d.where.schemes])).toEqual([['VRN500', ['dark']]]);
    expect((await audit('<p>Text</p>', { head: dark, args: ['--schemes', 'light'] })).found).toEqual([]);
  });

  it('knows the dark background that the browser paints on its own', async () => {
    expect((await audit('<p>Text and <a href="#x">a link</a></p>', { head: '<meta name="color-scheme" content="light dark">' })).found).toEqual([]);
  });

  it('takes thresholds from the options, then from the configuration, without `entry`', async () => {
    const body = '<p id="p" style="font-size:13px">Text</p>';
    expect((await audit(body, { config: { text: 14 } })).found).toEqual(['error VRN504 #p']);
    const { found, summary } = await audit(body, { config: { text: 14 }, args: ['--text', '12', '--fits', '375..1440', '--contrast', 'AAA'] });
    expect(found).toEqual([]);
    expect(summary['thresholds']).toEqual({ contrast: 'AAA', fits: '375..1440', tap: 24, tapAdvised: 44, text: 12 });
  });

  it('counts the elements that an exception covers, for its rule only', async () => {
    const { found, summary } = await audit('<p class="legal" id="l" style="font-size:9px;color:#ccc">Fine print</p>', {
      config: { ignore: [{ selector: '.legal', rule: 'text', reason: 'imposed by law' }, { selector: '.gone', rule: 'tap', reason: 'old' }] },
    });
    expect(found).toEqual(['error VRN500 #l']);
    expect(summary['ignored']).toEqual([
      { selector: '.legal', rule: 'text', reason: 'imposed by law', count: 1 },
      { selector: '.gone', rule: 'tap', reason: 'old', count: 0 },
    ]);
  });
});
