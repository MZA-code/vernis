import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll } from 'vitest';
import { build } from '../../src/build.js';
import { runChecks, type CheckResult } from '../../src/check/check.js';
import { parseConfig, type Config } from '../../src/config.js';
import { sortDiagnostics } from '../../src/report/report.js';
import type { Diagnostic } from '../../src/schema/diagnostics.js';

let shared: Promise<Browser> | undefined;

/** One Chromium per test file, closed after its tests: starting one per check was half of the time of the suite. */
export function sharedBrowser(): Promise<Browser> {
  shared ??= chromium.launch();
  return shared;
}
afterAll(async () => {
  await (await shared)?.close();
  shared = undefined;
});

/** `vernis check` without the CLI: build, then render checks; build diagnostics come first. */
export async function checkDir(dir: string, overrides: Partial<Config> = {}, options: { screenshots?: string; waitForMs?: number } = {}): Promise<CheckResult & { build: Diagnostic[] }> {
  const parsed = parseConfig(readFileSync(join(dir, 'vernis.config.json'), 'utf8'));
  if (!parsed.config) throw new Error(JSON.stringify(parsed.diagnostics));
  const config = { ...parsed.config, ...overrides };
  const result = build(config, { readFile: (path) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : undefined) });
  if (!result.css || !result.map || !result.nodes || !result.theme || !result.guarantees) {
    return { build: result.diagnostics, diagnostics: result.diagnostics, summary: { pages: 0, viewports: [], schemes: [], outsideScope: 0, fitsWidths: 0, injected: 0, unmeasured: { iframes: 0, shadowRoots: 0 } } };
  }
  if (options.screenshots) mkdirSync(options.screenshots, { recursive: true });
  const checked = await runChecks({
    config,
    configDir: dir,
    browser: await sharedBrowser(),
    compiled: { css: result.css, map: result.map, nodes: result.nodes, theme: result.theme, guarantees: result.guarantees },
    ...options,
  });
  return { ...checked, build: result.diagnostics, diagnostics: [...result.diagnostics, ...checked.diagnostics] };
}

/** A copy of a directory in the temp folder, so that fixes can be applied without touching the repository. */
export function copyToTemp(dir: string): string {
  const copy = mkdtempSync(join(tmpdir(), 'vernis-render-'));
  cpSync(dir, copy, { recursive: true });
  return copy;
}

/**
 * `vernis check` on a render fixture, in report order. With `files`, runs on a temporary copy
 * where these files are replaced (the browser needs the files on disk).
 */
export async function checkFixture(dir: string, files: Readonly<Record<string, string>> = {}): Promise<Diagnostic[]> {
  if (Object.keys(files).length === 0) return sortDiagnostics((await checkDir(dir)).diagnostics);
  const copy = copyToTemp(dir);
  try {
    for (const [file, text] of Object.entries(files)) writeFileSync(join(copy, file), text);
    return sortDiagnostics((await checkDir(copy)).diagnostics);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
