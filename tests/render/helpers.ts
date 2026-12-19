import { cpSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../../src/build.js';
import { runChecks, type CheckResult } from '../../src/check/check.js';
import { parseConfig, type Config } from '../../src/config.js';
import type { Diagnostic } from '../../src/schema/diagnostics.js';

/** `vernis check` without the CLI: build, then render checks; build diagnostics come first. */
export async function checkDir(dir: string, overrides: Partial<Config> = {}, options: { screenshots?: string } = {}): Promise<CheckResult & { build: Diagnostic[] }> {
  const parsed = parseConfig(readFileSync(join(dir, 'vernis.config.json'), 'utf8'));
  if (!parsed.config) throw new Error(JSON.stringify(parsed.diagnostics));
  const config = { ...parsed.config, ...overrides };
  const result = build(config, { readFile: (path) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : undefined) });
  if (!result.css || !result.map || !result.nodes || !result.theme || !result.guarantees) {
    return { build: result.diagnostics, diagnostics: result.diagnostics, summary: { pages: 0, viewports: [], schemes: [], outsideScope: 0 } };
  }
  const checked = await runChecks({
    config,
    configDir: dir,
    compiled: { css: result.css, map: result.map, nodes: result.nodes, theme: result.theme, guarantees: result.guarantees },
    ...(options.screenshots ? { screenshots: options.screenshots } : {}),
  });
  return { ...checked, build: result.diagnostics, diagnostics: [...result.diagnostics, ...checked.diagnostics] };
}

/** A copy of a directory in the temp folder, so that fixes can be applied without touching the repository. */
export function copyToTemp(dir: string): string {
  const copy = mkdtempSync(join(tmpdir(), 'vernis-render-'));
  cpSync(dir, copy, { recursive: true });
  return copy;
}
