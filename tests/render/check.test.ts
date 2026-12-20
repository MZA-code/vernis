import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../../src/cli.js';
import { checkDir, checkFixture, copyToTemp } from './helpers.js';

const LANDING = fileURLToPath(new URL('../../examples/landing/', import.meta.url));

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function temp(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'vernis-check-'));
  temps.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const page = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title></head><body>${body}</body></html>`;

function capture(cwd: string): CliIo & { stdout: string } {
  const io = { stdout: '', cwd, out: (t: string) => void (io.stdout += t), err: (t: string) => void (io.stdout += t) };
  return io;
}

describe('vernis check', { timeout: 180_000 }, () => {
  it('passes on examples/landing at every width, in light and dark', async () => {
    const result = await checkDir(LANDING);
    expect(result.diagnostics).toEqual([]);
    expect(result.summary).toMatchObject({ pages: 1, viewports: [320, 375, 768, 1024, 1440, 1920], schemes: ['light', 'dark'], outsideScope: 0 });
  });

  it('writes one screenshot per page, width and scheme', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['pages/*.html'], viewports: [320, 1024] }),
      'main.vrn': 'page { surface base; text m }\ncard { pad m; surface raised }\n',
      'pages/home.html': page('<div class="v-card">Hello</div>'),
      'pages/about.html': page('<div class="v-card">About</div>'),
    });
    const shots = join(dir, 'shots');
    const result = await checkDir(dir, {}, { screenshots: shots });
    expect(result.diagnostics).toEqual([]);
    expect(readdirSync(shots).sort()).toEqual(
      ['pages_about', 'pages_home'].flatMap((p) => [320, 1024].flatMap((w) => ['dark', 'light'].map((s) => `${p}-${w}-${s}.png`))).sort(),
    );
  });

  it('reports a component that no page uses (VRN404)', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024] }),
      'main.vrn': 'page { surface base; text m }\ncard { pad m }\nbanner { pad l }\n',
      'index.html': page('<div class="v-card">Hello</div>'),
    });
    const { diagnostics } = await checkDir(dir);
    expect(diagnostics.map((d) => [d.code, d.severity, d.component, d.source?.line])).toEqual([['VRN404', 'warning', 'banner', 3]]);
  });

  it('serves the compiled CSS at the out path when the page links it', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [320], inject: false }),
      'main.vrn': 'page { surface base; text m }\nbutton { pad x l y s; text m; interactive }\n',
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><link rel="stylesheet" href="dist/vernis.css"></head><body><button class="v-button">Go</button></body></html>`,
    });
    // Nothing on disk: the server answers with the CSS in memory.
    expect(existsSync(join(dir, 'dist/vernis.css'))).toBe(false);
    expect((await checkDir(dir)).diagnostics).toEqual([]);
  });

  it('only reports elements in the Vernis scope, and counts the others (docs/03 §3.4)', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024] }),
      'main.vrn': 'page { surface base; text m }\ncard { pad m; text m }\n',
      'index.html': page('<div class="v-card">Hello</div><button style="padding:0;font-size:9px">x</button>'),
    });
    // Scope is the whole page in creation mode; with a limited scope (integrate mode, here with the
    // generated theme and the page block ignored, D-048), the button is outside.
    const scoped = await checkDir(dir, { mode: 'integrate' });
    expect(scoped.diagnostics.map((d) => d.code)).toEqual(['VRN212']);
    expect(scoped.summary).toMatchObject({ schemes: ['light'], outsideScope: 2 });
    const whole = await checkDir(dir);
    expect(whole.diagnostics.map((d) => d.code).sort()).toEqual(['VRN503', 'VRN504']);
  });

  it('reports pages that match nothing (VRN901) without starting a browser', async () => {
    const dir = temp({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['missing/*.html'] }), 'main.vrn': 'card { pad m }\n' });
    const { diagnostics } = await checkDir(dir);
    expect(diagnostics.map((d) => d.code)).toEqual(['VRN901']);
    expect(diagnostics[0]!.message).toContain('missing/*.html');
  });

  it('reports a page that answers with an HTTP error (VRN901)', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [320] }),
      'main.vrn': 'card { pad m }\n',
      'index.html': page('<div class="v-card">x</div>'),
    });
    const { runChecks } = await import('../../src/check/check.js');
    const { startServer } = await import('../../src/check/server.js');
    const server = await startServer(dir);
    try {
      const { build } = await import('../../src/build.js');
      const config = { ...(await import('../../src/config.js')).DEFAULT_CONFIG, entry: 'main.vrn', viewports: [320] };
      const built = build(config, { readFile: (p) => readFileSync(join(dir, p), 'utf8') });
      const result = await runChecks({
        config,
        configDir: dir,
        pages: [`${server.origin}/nowhere.html`],
        compiled: { css: built.css!, map: built.map!, nodes: built.nodes!, theme: built.theme!, guarantees: built.guarantees! },
      });
      expect(result.diagnostics.map((d) => [d.code, d.message])).toEqual([['VRN901', `Page ${server.origin}/nowhere.html could not be loaded: HTTP 404.`]]);
    } finally {
      await server.close();
    }
  });

  it('reports a browser that cannot start, with the install command (VRN902, R-019)', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [320] }),
      'main.vrn': 'card { pad m }\n',
      'index.html': page('<div class="v-card">x</div>'),
    });
    const { runChecks } = await import('../../src/check/check.js');
    const { build } = await import('../../src/build.js');
    const config = { ...(await import('../../src/config.js')).DEFAULT_CONFIG, entry: 'main.vrn', pages: ['index.html'], viewports: [320] };
    const built = build(config, { readFile: (p) => readFileSync(join(dir, p), 'utf8') });
    const result = await runChecks({
      config,
      configDir: dir,
      compiled: { css: built.css!, map: built.map!, nodes: built.nodes!, theme: built.theme!, guarantees: built.guarantees! },
      executablePath: join(dir, 'no-chromium-here'),
    });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['VRN902']);
    expect(result.diagnostics[0]!.message).toMatch(/^Chromium could not start \(.+\)\. Install it with "npx playwright install chromium"\.$/);
  });

  it('writes vernis-report.json next to out with the full report, through the CLI', async () => {
    const dir = copyToTemp(LANDING);
    temps.push(dir);
    const io = capture(dir);
    expect(await runCli(['check', '--format', 'json', '--max-errors', '0'], io)).toBe(0);
    const printed = JSON.parse(io.stdout) as { ok: boolean; summary: Record<string, unknown> };
    expect(printed).toMatchObject({ ok: true, summary: { pages: 1, schemes: ['light', 'dark'], outsideScope: 0, raw: { blocks: 0, lines: 0 } } });
    const saved = JSON.parse(readFileSync(join(dir, 'dist/vernis-report.json'), 'utf8')) as { ok: boolean };
    expect(saved.ok).toBe(true);
  });

  it('prints the report of a render failure in text and JSON (docs/04 §5)', async () => {
    const dir = copyToTemp(fileURLToPath(new URL('../../fixtures/contrast/muted-on-page-background/', import.meta.url)));
    temps.push(dir);
    const text = capture(dir);
    expect(await runCli(['check'], text)).toBe(1);
    expect(text.stdout).toMatchSnapshot('text');
    const json = capture(dir);
    expect(await runCli(['check', '--format', 'json'], json)).toBe(1);
    expect(json.stdout).toMatchSnapshot('json');
  });

  it('measures the stable state: the starter of vernis init, injected or linked, never gives a VRN500 (R-001)', async () => {
    const dir = temp({});
    expect(await runCli(['init'], capture(dir))).toBe(0);
    // `interactive` puts a transition on the colors of the accent button: the measures must not
    // depend on when the CSS arrives (injected without a link, or linked) nor on the run.
    writeFileSync(join(dir, 'injected.html'), page('<main class="v-shell"><button class="v-button">Buy now</button></main>'));
    writeFileSync(
      join(dir, 'linked.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><link rel="stylesheet" href="dist/vernis.css"></head><body><main class="v-shell"><button class="v-button">Buy now</button></main></body></html>`,
    );
    for (let run = 0; run < 5; run++) {
      const result = await checkDir(dir, { viewports: [320, 1024] });
      expect(result.diagnostics).toEqual([]);
      // The starter page written by `init` (index.html) is checked too.
      expect(result.summary).toMatchObject({ pages: 3, schemes: ['light', 'dark'] });
    }
  });

  it("finishes the page's own transitions and animations before measuring (R-001)", async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024] }),
      'main.vrn': 'page { surface base; text m }\nbutton { pad x l y s; text m medium; surface accent; interactive }\n',
      // A fade-in that starts transparent, and an infinite blink to a pale color: neither is the stable state.
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>
        @keyframes fade { from { opacity: 0.1 } }
        @keyframes blink { 50% { color: #f0f0f0 } }
        .v-button { animation: fade 3s, blink 0.4s infinite; }
      </style></head><body><button class="v-button">Buy now</button></body></html>`,
    });
    for (let run = 0; run < 3; run++) expect((await checkDir(dir)).diagnostics).toEqual([]);
  });

  it('does not tell an element that already has a surface to add one (R-001)', async () => {
    const [d] = await checkFixture(fileURLToPath(new URL('../../fixtures/contrast/surface-overridden-by-page-css/', import.meta.url)));
    expect(d).toMatchObject({ code: 'VRN500', fix: [] });
    expect(d!.message).toContain('It declares `surface accent`');
    expect(d!.message).toContain('page CSS that overrides its color or background');
    expect(d!.message).not.toContain('give it a surface');
  });

  it('answers 400 to a malformed URL of the page instead of crashing (R-005)', async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [320] }),
      'main.vrn': 'page { surface base; text m }\ncard { pad m }\n',
      'index.html': page('<div class="v-card">Hello<img src="/%E0%A4%A" alt=""><img src="/%zz" alt=""></div>'),
    });
    const io = capture(dir);
    expect(await runCli(['check', '--format', 'json'], io)).toBe(0);
    expect(JSON.parse(io.stdout)).toMatchObject({ ok: true, summary: { pages: 1 } });
  });

  it('stops before rendering on a syntax error (exit 2)', async () => {
    const dir = temp({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'] }), 'main.vrn': 'card {\n', 'index.html': page('') });
    const io = capture(dir);
    expect(await runCli(['check'], io)).toBe(2);
    expect(io.stdout).toContain('VRN102');
    expect(existsSync(join(dir, 'dist/vernis-report.json'))).toBe(false);
  });
});

describe('vernis audit', { timeout: 120_000 }, () => {
  it('checks pages without any .vrn source, every element in scope', async () => {
    const dir = temp({ 'legacy.html': page('<p style="font-size:9px">Tiny print</p><button style="padding:0">x</button>') });
    const io = capture(dir);
    expect(await runCli(['audit', '--pages', 'legacy.html', '--format', 'json'], io)).toBe(1);
    const report = JSON.parse(io.stdout) as { diagnostics: { code: string; source?: unknown; where: { pages: string[] } }[] };
    expect(report.diagnostics.map((d) => d.code).sort()).toEqual(['VRN503', 'VRN504']);
    expect(report.diagnostics.every((d) => d.source === undefined && d.where.pages[0] === 'legacy.html')).toBe(true);
  });

  it('applies the defaults and the measurable policy of the configuration, without injecting CSS', async () => {
    const legacy = page('<p style="font-size:13px">Small print</p><button class="v-unknown" style="width:30px;height:30px;padding:0;font-size:16px">x</button>');
    // Built-in set: 13px passes `text >= xs` (10.24px), the 30px button fails `tap >= 44px`.
    const bare = temp({ 'legacy.html': legacy });
    const builtin = capture(bare);
    expect(await runCli(['audit', '--pages', 'legacy.html', '--format', 'json'], builtin)).toBe(1);
    const before = JSON.parse(builtin.stdout) as { summary: { rules: string }; diagnostics: { code: string }[] };
    expect(before.summary.rules).toBe('built-in');
    expect(before.diagnostics.map((d) => d.code)).toEqual(['VRN503']);

    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'style/main.vrn', mode: 'integrate', pages: ['legacy.html'] }),
      'style/main.vrn': 'policy {\n  text >= 14px\n}\n\ndefaults {\n  ensures { tap >= 24px }\n}\n',
      'legacy.html': legacy,
    });
    const io = capture(dir);
    expect(await runCli(['audit', '--format', 'json'], io)).toBe(1);
    const report = JSON.parse(io.stdout) as { summary: { rules: string }; diagnostics: { code: string; expected: string; source?: unknown }[] };
    expect(report.summary.rules).toBe('style/main.vrn');
    // Policy floor `text >= 14px` applies; `tap >= 24px` from defaults replaces the built-in 44px; no VRN403 (no map).
    expect(report.diagnostics.map((d) => [d.code, d.expected])).toEqual([['VRN504', '>= 14px']]);
    expect(report.diagnostics[0]!.source).toBeUndefined();
  });

  it('falls back to the built-in set when the entry does not exist yet, and stops on a source error', async () => {
    const legacy = page('<p style="font-size:13px">Small print</p>');
    const missing = temp({ 'vernis.config.json': JSON.stringify({ entry: 'style/main.vrn', pages: ['legacy.html'] }), 'legacy.html': legacy });
    const io = capture(missing);
    expect(await runCli(['audit', '--format', 'json'], io)).toBe(0);
    expect((JSON.parse(io.stdout) as { summary: { rules: string } }).summary.rules).toBe('built-in');

    const broken = temp({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['legacy.html'] }), 'main.vrn': 'policy {\n', 'legacy.html': legacy });
    const stopped = capture(broken);
    expect(await runCli(['audit'], stopped)).toBe(2);
    expect(stopped.stdout).toContain('VRN102');
  });

  it('needs pages', async () => {
    const io = capture(temp({}));
    expect(await runCli(['audit'], io)).toBe(2);
    expect(io.stdout).toContain('needs pages');
  });
});
