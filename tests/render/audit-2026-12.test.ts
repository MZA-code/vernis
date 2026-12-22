/** Behaviour of `check` required by the audit of 2026-12-21, beyond the fixtures (A-002 to A-013). */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { afterAll, describe, expect, it } from 'vitest';
import type { FixAttempt } from '../../src/fix/loop.js';
import { runCli } from '../../src/cli.js';
import { atRest } from '../../src/check/visit.js';
import { formatText, makeReport } from '../../src/report/report.js';
import type { Diagnostic } from '../../src/schema/diagnostics.js';
import { checkDir, sharedBrowser } from './helpers.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const page = (body: string, head = '<link rel="stylesheet" href="/dist/vernis.css">') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>${head}</head><body>${body}</body></html>`;

const CARD = 'page { surface base; text m }\ncard { pad m }\n';

function project(vrn: string, pages: Record<string, string>, config: object = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'vernis-audit-'));
  temps.push(dir);
  const files = { 'main.vrn': vrn, 'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: Object.keys(pages), viewports: [1024], schemes: ['light'], ...config }), ...pages };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

describe.concurrent('audit of 2026-12-21', { timeout: 120_000 }, () => {
  it('counts the pages without the compiled CSS in integrate mode, and accepts bundled CSS (A-002)', async () => {
    const pages = { 'bare.html': page('<p>Site</p>', ''), 'bundled.html': page('<p>Site</p>', '<style>@layer vernis.components { .v-card { padding: 1rem } }</style>') };
    const vrn = 'card { pad m }\n';
    const integrate = await checkDir(project(vrn, pages, { mode: 'integrate' }));
    expect(integrate.diagnostics.map((d) => d.code)).toEqual(['VRN404']);
    expect(integrate.summary.injected).toBe(1);
    const create = await checkDir(project(vrn, pages));
    expect(create.diagnostics.filter((d) => d.code === 'VRN407').map((d) => d.source?.file)).toEqual(['bare.html']);
  });

  it('puts the link relative to the page (A-002)', async () => {
    const { diagnostics } = await checkDir(project(CARD, { 'blog/post.html': page('<div class="v-card">Hi</div>', '') }));
    expect(diagnostics.map((d) => [d.code, d.fix[0]?.label])).toEqual([['VRN407', 'Add <link rel="stylesheet" href="../dist/vernis.css">']]);
  });

  it('reports what the sweep finds once, and not again when a configured width fails too (A-003)', async () => {
    const body = '<div class="v-card"><div style="width: 700px">Wide</div></div>';
    const between = await checkDir(project(CARD, { 'index.html': page(body) }));
    expect(between.diagnostics.map((d) => d.code)).toEqual(['VRN502']);
    expect(between.diagnostics[0]!.message).toContain('at widths between 320px and');
    expect(between.summary.fitsWidths).toBeGreaterThan(20);
    const both = await checkDir(project(CARD, { 'index.html': page(body) }, { viewports: [320, 1024] }));
    expect(both.diagnostics.map((d) => d.where?.viewports)).toEqual([[320]]);
  });

  it('leaves :hover before measuring, and finishes the transition it starts (A-005)', async () => {
    const browser = await chromium.launch();
    try {
      for (const doctype of ['<!doctype html>', '']) {
      const tab = await browser.newPage();
      await tab.setContent(doctype + '<style>body{margin:0} button{color:rgb(0,0,0);transition:color 5s} button:hover{color:rgb(255,0,0)}</style><button>Corner</button>');
      await tab.mouse.move(2, 2);
      await tab.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
      const color = () => tab.evaluate(() => getComputedStyle(document.querySelector('button')!).color);
      expect(await color()).toBe('rgb(255, 0, 0)');
      await atRest(tab);
      expect(await color()).toBe('rgb(0, 0, 0)');
      }
    } finally {
      await browser.close();
    }
  });

  it('moves the mouse out without trusting a first look at :hover (A-024)', async () => {
    const tab = await (await sharedBrowser()).newPage();
    try {
      await tab.setContent('<!doctype html><style>body { margin: 0 } button { width: 200px; height: 80px }</style><button>Corner</button>');
      await tab.mouse.move(2, 2);
      const hovered = () => tab.evaluate(() => document.querySelector('html:hover') !== null);
      expect(await hovered()).toBe(true);
      // Chromium may apply the hover just after a script looked for it: the first script run in the
      // page answers as if nothing were hovered yet.
      let first = true;
      const stale = new Proxy(tab, {
        get(target, name) {
          const value = Reflect.get(target, name) as unknown;
          if (name === 'evaluate' && first) {
            first = false;
            return async () => false;
          }
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      await atRest(stale);
      expect(await hovered()).toBe(false);
    } finally {
      await tab.close();
    }
  });

  it('never finds a hovered corner button after `atRest`, over 30 loads (A-024)', async () => {
    const file = join(project(CARD, { 'corner.html': page('<style>body { margin: 0 } button { width: 200px; height: 80px }</style><button>Corner</button>', '') }), 'corner.html');
    const browser = await sharedBrowser();
    const load = async (): Promise<boolean> => {
      const tab = await browser.newPage();
      try {
        await tab.goto(pathToFileURL(file).href);
        await atRest(tab);
        return await tab.evaluate(() => document.querySelector('html:hover') !== null);
      } finally {
        await tab.close();
      }
    };
    const hovered: boolean[] = [];
    for (let i = 0; i < 6; i++) hovered.push(...(await Promise.all(Array.from({ length: 5 }, load))));
    expect(hovered).toEqual(Array(30).fill(false));
  });

  it('measures the parts of a component whose state changes its surface (A-005)', async () => {
    const vrn = 'page { surface base; text m }\ncard {\n  surface raised\n  pad m\n  ensures { relax only-theme-values "brand" }\n  part note { text m #555555 }\n  state hover { surface inverse }\n}\n';
    const { diagnostics } = await checkDir(project(vrn, { 'index.html': page('<div class="v-card"><p class="v-card__note">Note</p></div>') }));
    expect(diagnostics.map((d) => [d.code, d.part, d.source?.line, d.where?.state])).toEqual([['VRN500', 'note', 7, 'hover']]);
    expect(diagnostics[0]!.message).toContain('in the `hover` state of card');
  });

  it('counts the frames and shadow roots it cannot measure (A-006)', async () => {
    const body = '<div class="v-card">Hi</div><iframe title="f" srcdoc="<p>x</p>"></iframe><div id="host"></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML="<button style=\'width:10px;height:10px;padding:0\'></button>"</script>';
    const { diagnostics, summary } = await checkDir(project(CARD, { 'index.html': page(body) }));
    expect(diagnostics).toEqual([]);
    expect(summary.unmeasured).toEqual({ iframes: 1, shadowRoots: 1 });
    expect(formatText(makeReport([], { ...summary }))).toContain('not measured: 1 iframe, 1 shadow root\n');
  });

  it('reports JavaScript errors and failed requests, one warning per page (A-010)', async () => {
    const { diagnostics } = await checkDir(project(CARD, { 'index.html': page('<div class="v-card">Hi<img src="nope.png" alt=""></div><script>throw new Error("boom")</script>') }));
    expect(diagnostics.map((d) => [d.code, d.severity])).toEqual([['VRN904', 'warning']]);
    expect(diagnostics[0]!.message).toContain('/nope.png answered HTTP 404');
    expect(diagnostics[0]!.message).toContain('JavaScript error: boom');
    // No port of the local server: the report is the same at every run.
    expect(diagnostics[0]!.message).not.toContain('127.0.0.1');
  });

  it('warns once per page about content that arrives after the measure, without `waitFor` (A-027)', async () => {
    const insert = (html: string, when: (add: string) => string) => page(`<div class="v-card" id="app">Hi</div><script>${when(`document.getElementById("app").insertAdjacentHTML("beforeend", ${JSON.stringify(html).replace(/</g, '\\u003c')})`)}</script>`);
    const late4px = '<p style="font-size:4px">Late</p>';
    // `check` adds axe-core to the page after its first look: the content comes then, whatever the speed of the machine (A-030).
    const measured = (add: string) => `const timer = setInterval(() => { if (window.axe) { clearInterval(timer); ${add}; } }, 5)`;
    const files = { 'late.html': insert(late4px, measured), 'script.html': insert('<style>p { color: inherit }</style>', measured), 'still.html': page('<div class="v-card">Hi</div>') };
    const { diagnostics } = await checkDir(project(CARD, files, { viewports: [320, 1024], schemes: ['light', 'dark'] }));
    const late = diagnostics.filter((d) => d.code === 'VRN904');
    expect(late.map((d) => /Page (\S+)/.exec(d.message)?.[1])).toEqual(['late.html']);
    expect(late[0]!.message).toContain('"waitFor"');
    expect((await checkDir(project(CARD, { 'late.html': insert(late4px, (add) => `setTimeout(() => { ${add}; }, 300)`) }, { waitFor: 900 }))).diagnostics.map((d) => d.code)).toEqual(['VRN504']);
  });

  it('waits for the content rendered by JavaScript with `waitFor` (A-010)', async () => {
    const late = page('<div class="v-card" id="app"></div><script>setTimeout(() => { document.getElementById("app").innerHTML = "<p class=late style=font-size:4px>Late</p>"; }, 1200)</script>');
    const files = { 'index.html': late };
    for (const waitFor of ['.late', 1500]) {
      const { diagnostics } = await checkDir(project(CARD, files, { waitFor }));
      expect(diagnostics.map((d) => d.code), String(waitFor)).toEqual(['VRN504']);
    }
  });

  it('says so when `waitFor` matches nothing (A-010)', async () => {
    const { diagnostics } = await checkDir(project(CARD, { 'index.html': page('<div class="v-card">Hi</div>') }, { waitFor: '#never' }), {}, { waitForMs: 500 });
    expect(diagnostics.map((d) => d.code)).toEqual(['VRN901']);
    expect(diagnostics[0]!.message).toContain('"waitFor" (#never) matched no element');
  });

  it('writes one screenshot per page, even for pages of close names (A-012)', async () => {
    const card = page('<div class="v-card">Hi</div>');
    const dir = project(CARD, { 'a/b.html': card, 'a_b.html': card, 'index.html': card });
    await checkDir(dir, {}, { screenshots: join(dir, 'shots') });
    expect(readdirSync(join(dir, 'shots')).sort()).toEqual(['a_b-1024-light.png', 'a_b-2-1024-light.png', 'index-1024-light.png']);
  });

  it('keeps the variant with a prefix that contains `--` (A-013)', async () => {
    const vrn = 'page { surface base; text m }\ncard {\n  pad m\n  variant pale { raw { color: #ccc; } }\n}\n';
    const { diagnostics } = await checkDir(project(vrn, { 'index.html': page('<div class="ds--card ds--card--pale">Hi</div>') }, { prefix: 'ds--' }));
    expect(diagnostics.find((d) => d.code === 'VRN500')).toMatchObject({ component: 'card', variant: 'pale' });
  });

  it('fixes a project with `check --fix`, and the pages only with --fix-html (A-017)', async () => {
    const vrn = 'page { surface base; text m }\naction {\n  pad 3px\n  text m\n  interactive\n}\n';
    const dir = project(vrn, { 'index.html': page('<button class="v-acton">Go</button>') });
    const run = async (...args: string[]) => {
      let out = '';
      const code = await runCli(['check', '--format', 'json', ...args], { cwd: dir, out: (t) => void (out += t), err: (t) => void (out += t) });
      return { code, report: JSON.parse(out) as { diagnostics: Diagnostic[]; summary: { fixes: FixAttempt[] } } };
    };
    const source = await run('--fix');
    expect(source.code).toBe(1);
    expect(source.report.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code)).toEqual(['VRN503', 'VRN403']);
    expect(source.report.summary.fixes.map((f) => [f.code, f.kept])).toEqual([['VRN400', true]]);
    expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('v-acton');
    // Once its class is right, the button gets its styles: it is no longer too small either.
    const both = await run('--fix-html');
    expect(both.code).toBe(0);
    expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('class="v-action"');
    expect(both.report.summary.fixes.every((f) => f.kept)).toBe(true);
  });
});
