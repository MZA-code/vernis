import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../../src/cli.js';
import { exitCode, formatJson, formatText, makeReport, sortDiagnostics } from '../../src/report/report.js';
import { diagnostic, type Diagnostic } from '../../src/schema/diagnostics.js';
import { buildFixture, FIXTURES } from '../fixtures.js';

/** Report formats of docs/04 §5: JSON object, deterministic order, truncation, text in three lines. */

const at = (file: string, line: number, col: number) => ({ span: { file, start: { line, col }, end: { line, col } } });

/** The diagnostic of the docs/04 §5 example, as the render checks build it. */
function contrastExample(): Diagnostic {
  const d = diagnostic('VRN500', 'Text contrast 3.8 of card.body is below 4.5 at 320px, 1440px in dark mode.', {
    ...at('style/main.vrn', 17, 18),
    component: 'card',
    part: 'body',
    variant: 'featured',
    fix: [
      {
        label: 'Use role fg instead of muted',
        result: 'contrast 7.1',
        edits: [{ file: 'style/main.vrn', range: { start: { line: 17, col: 25 }, end: { line: 17, col: 30 } }, newText: 'fg' }],
      },
    ],
  });
  d.where = { pages: ['index.html'], selector: '.v-card--featured .v-card__body', viewports: [320, 1440], schemes: ['dark'] };
  d.occurrences = 2;
  d.measured = 3.8;
  d.expected = '>= 4.5';
  return d;
}

const CHECK_SUMMARY = { out: 'dist/vernis.css', bytes: 12000, raw: { blocks: 0, lines: 0 }, relaxed: [], pages: 1, viewports: [320, 375, 768, 1024, 1440, 1920], schemes: ['light', 'dark'], outsideScope: 0 };

describe('text format', () => {
  it('prints the docs/04 §5 example in three lines', () => {
    const text = formatText(makeReport([contrastExample()], CHECK_SUMMARY));
    expect(text.split('\n').slice(0, 3)).toEqual([
      'error VRN500 contrast  card.body (variant featured)  style/main.vrn:17:18',
      '  measured 3.8, expected >= 4.5 — dark, 320px and 1440px',
      '  fix: Use role fg instead of muted (contrast 7.1)',
    ]);
  });

  it('never uses more than three lines per diagnostic', () => {
    const diagnostics = [
      contrastExample(),
      diagnostic('VRN400', 'Literal value `16px` in `pad` (card): use a theme value.', at('main.vrn', 3, 7)),
      diagnostic('VRN406', 'Raw CSS in hero (1 line).', { ...at('main.vrn', 9, 3), component: 'hero' }),
    ];
    const lines = formatText(makeReport(diagnostics, CHECK_SUMMARY)).split('\n');
    const headers = lines.map((line, i) => (/^(error|warning) VRN/.test(line) ? i : -1)).filter((i) => i >= 0);
    const ends = [...headers.slice(1), lines.findIndex((line) => line.startsWith('wrote '))];
    for (const [i, start] of headers.entries()) expect(ends[i]! - start).toBeLessThanOrEqual(3);
  });

  it('shows the whole message of a render diagnostic without fix when it is one sentence', () => {
    const d = contrastExample();
    d.fix = [];
    d.message = 'Contrast of card could not be measured (gradient, image or overlapping element) at 320px: check the screenshot.';
    const lines = formatText(makeReport([d], CHECK_SUMMARY)).split('\n');
    expect(lines[2]).toBe(`  ${d.message}`);
  });

  it('shows only the advice of a render diagnostic without fix, not the measurement again (R-027)', () => {
    const d = contrastExample();
    d.fix = [];
    d.message = 'Text contrast 3.8 of card.body is below 4.5 at 320px. Its background comes from the page CSS or an ancestor: give it a surface.';
    const lines = formatText(makeReport([d], CHECK_SUMMARY)).split('\n');
    expect(lines[2]).toBe('  Its background comes from the page CSS or an ancestor: give it a surface.');
  });

  it('names the pages when several were checked, and "every width" when all failed', () => {
    const d = contrastExample();
    d.where = { ...d.where!, pages: ['a.html', 'b.html'], viewports: [320, 375, 768, 1024, 1440, 1920], schemes: ['light', 'dark'] };
    const text = formatText(makeReport([d], { ...CHECK_SUMMARY, pages: 2 }));
    expect(text.split('\n')[1]).toBe('  measured 3.8, expected >= 4.5 — a.html, b.html, light and dark, every width');
  });
});

describe('JSON format', () => {
  it('is an object with version, ok, summary and diagnostics, keys in the order of docs/04 §5', () => {
    const report = JSON.parse(formatJson(makeReport([contrastExample()], CHECK_SUMMARY))) as Record<string, unknown> & { diagnostics: Record<string, unknown>[] };
    expect(Object.keys(report)).toEqual(['version', 'ok', 'summary', 'diagnostics']);
    expect(report).toMatchObject({ version: 1, ok: false, summary: { errors: 1, warnings: 0, truncated: false } });
    expect(Object.keys(report.diagnostics[0]!)).toEqual([
      'code', 'severity', 'rule', 'message', 'component', 'part', 'variant', 'source', 'where', 'occurrences', 'measured', 'expected', 'fix',
    ]);
  });

  it('sorts errors, then occurrences, file, line, column and code, whatever the input order', () => {
    const many = (code: 'VRN502' | 'VRN503', occurrences: number) => {
      const d = diagnostic(code, 'm', at('b.vrn', 1, 1));
      d.occurrences = occurrences;
      return d;
    };
    const diagnostics = [
      diagnostic('VRN406', 'w', at('a.vrn', 1, 1)),
      diagnostic('VRN600', 'e', at('b.vrn', 2, 1)),
      diagnostic('VRN400', 'e', at('b.vrn', 1, 9)),
      diagnostic('VRN401', 'e', at('b.vrn', 1, 9)),
      diagnostic('VRN400', 'e', at('B.vrn', 5, 1)),
      many('VRN502', 2),
      many('VRN503', 6),
    ];
    const order = (list: Diagnostic[]) => sortDiagnostics(list).map((d) => `${d.code} ${d.source!.file}:${d.source!.line}:${d.source!.col}`);
    const expected = ['VRN503 b.vrn:1:1', 'VRN502 b.vrn:1:1', 'VRN400 B.vrn:5:1', 'VRN400 b.vrn:1:9', 'VRN401 b.vrn:1:9', 'VRN600 b.vrn:2:1', 'VRN406 a.vrn:1:1'];
    expect(order(diagnostics)).toEqual(expected);
    expect(order([...diagnostics].reverse())).toEqual(expected);
  });

  it('lists at most maxErrors diagnostics and says so in summary.truncated', () => {
    const diagnostics = Array.from({ length: 25 }, (_, i) => diagnostic('VRN400', 'e', at('main.vrn', i + 1, 1)));
    const report = makeReport(diagnostics, {}, 20);
    expect(report.diagnostics).toHaveLength(20);
    expect(report.summary).toMatchObject({ errors: 25, truncated: true });
    expect(formatText(report)).toContain('✗ 25 errors, 0 warnings (5 not shown: raise --max-errors)');
    expect(makeReport(diagnostics, {}, 25).summary.truncated).toBe(false);
  });

  it('fails on warnings with --strict', () => {
    const warnings = [diagnostic('VRN406', 'w', at('main.vrn', 1, 1))];
    expect(exitCode(warnings)).toBe(0);
    expect(exitCode(warnings, true)).toBe(1);
    expect(makeReport(warnings, {}, 20, true).ok).toBe(false);
  });
});

describe('reports of fixtures (snapshots)', () => {
  it.each(['syntax/unknown-keyword', 'syntax/unclosed-raw', 'relax/weaker-without-relax', 'policy/scale-restriction', 'reduced-motion/raw-transition', 'css-budget/over-budget'])('%s', (name) => {
    const report = makeReport(buildFixture(join(FIXTURES, name)));
    expect(formatText(report)).toMatchSnapshot('text');
    expect(formatJson(report)).toMatchSnapshot('json');
  });
});

describe('cli report options', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function project(files: Record<string, string>): CliIo & { stdout: string; stderr: string } {
    const dir = mkdtempSync(join(tmpdir(), 'vernis-report-'));
    dirs.push(dir);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    const io = { stdout: '', stderr: '', cwd: dir, out: (t: string) => void (io.stdout += t), err: (t: string) => void (io.stderr += t) };
    return io;
  }

  it('rejects an invalid --max-errors with exit code 2', async () => {
    const io = project({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn' }), 'main.vrn': 'card { pad m }\n' });
    expect(await runCli(['build', '--max-errors', 'ten'], io)).toBe(2);
    expect(io.stderr).toContain('--max-errors');
  });

  it('truncates with --max-errors and fails on warnings with --strict', async () => {
    const io = project({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn' }), 'main.vrn': 'card { pad 16px; radius 3px }\nhero { raw { color: red; } }\n' });
    expect(await runCli(['build', '--format', 'json', '--max-errors', '1'], io)).toBe(1);
    const report = JSON.parse(io.stdout) as { summary: { errors: number; warnings: number; truncated: boolean }; diagnostics: unknown[] };
    expect(report.summary).toMatchObject({ errors: 2, warnings: 1, truncated: true });
    expect(report.diagnostics).toHaveLength(1);

    const warningsOnly = project({ 'vernis.config.json': JSON.stringify({ entry: 'main.vrn' }), 'main.vrn': 'hero { raw { color: red; } }\n' });
    expect(await runCli(['build'], warningsOnly)).toBe(0);
    warningsOnly.stdout = '';
    expect(await runCli(['build', '--strict', '--format', 'json'], warningsOnly)).toBe(1);
    expect(JSON.parse(warningsOnly.stdout).ok).toBe(false);
  });

  it('reports relaxed guarantees with their reason (docs/03 §1)', async () => {
    const io = project({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn' }),
      'main.vrn': 'carousel {\n  row gap m\n  ensures { relax fits "intentional horizontal scroll" }\n}\n',
    });
    expect(await runCli(['build', '--format', 'json'], io)).toBe(0);
    expect(JSON.parse(io.stdout).summary.relaxed).toEqual([
      { rule: 'fits', owner: 'carousel', reason: 'intentional horizontal scroll', source: { file: 'main.vrn', line: 3, col: 13 } },
    ]);
    const text = project({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn' }),
      'main.vrn': 'carousel {\n  row gap m\n  ensures { relax fits "intentional horizontal scroll" }\n}\n',
    });
    await runCli(['build'], text);
    expect(text.stdout).toContain('relaxed fits in carousel: "intentional horizontal scroll"  main.vrn:3:13');
  });
});
