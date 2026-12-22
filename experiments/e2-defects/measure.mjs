// E2 (docs/06 §8): measures the delivered result of each run. Costs nothing (no agent).
// Usage: node experiments/e2-defects/measure.mjs <runsDir | runDir>…
// For each run: rebuilds the CSS from the delivered sources (Tailwind CLI or `vernis build`), then
// runs `vernis audit` with the SAME neutral rules for both technologies: the built-in set (default
// theme), every element in scope, 6 widths, light and dark (the brief requires both). The run's own
// vernis.config.json is not used, so that a `relax` or a `defaults` of the agent cannot hide a
// defect. Writes .exp/measure.json in the run folder.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { agentSummary, CLI, isMain, iterations, requireBuilt, RUN_DIR, runFolders, TAILWIND } from '../lib.mjs';

const AUDIT_CONFIG = 'e2-audit.config.json';

const node = (args, cwd) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** Files of the run with the given extension, outside generated and private folders. */
function sources(dir, ext, sub = '') {
  const result = [];
  for (const entry of readdirSync(join(dir, sub), { withFileTypes: true })) {
    if ([RUN_DIR, '.claude', 'dist', 'node_modules', 'screenshots'].includes(entry.name)) continue;
    const path = sub ? `${sub}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...sources(dir, ext, path));
    else if (entry.name.endsWith(ext)) result.push(path);
  }
  return result.sort();
}

export function measureRun(dir) {
  const { tech, run, brief = 'event' } = JSON.parse(readFileSync(join(dir, RUN_DIR, 'run.json'), 'utf8'));
  const result = { brief, tech, run, delivered: existsSync(join(dir, 'index.html')) };

  // 1. Rebuild the CSS from the delivered sources.
  const build = tech !== 'vernis' ? node([TAILWIND, '--input', 'input.css', '--output', 'dist/tailwind.css'], dir) : node([CLI, 'build', '--format', 'json'], dir);
  result.build = { exit: build.status };
  if (tech === 'vernis') {
    try {
      const report = JSON.parse(build.stdout);
      result.build.errors = report.summary.errors;
      result.build.codes = report.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
    } catch {
      result.build.output = build.stdout.slice(0, 2000);
    }
    const vrn = sources(dir, '.vrn').map((p) => readFileSync(join(dir, p), 'utf8')).join('\n');
    result.relax = (vrn.match(/\brelax\s+[a-z-]+/g) ?? []).length;
    const mapPath = join(dir, 'dist/vernis.map.json');
    result.rawLines = existsSync(mapPath) ? JSON.parse(readFileSync(mapPath, 'utf8')).raw.reduce((sum, r) => sum + r.lines, 0) : null;
  }

  // 2. Audit the rendered page with neutral rules.
  writeFileSync(join(dir, AUDIT_CONFIG), `${JSON.stringify({ entry: 'e2-no-source.vrn', pages: ['index.html'], schemes: ['light', 'dark'] }, null, 2)}\n`);
  const audit = node([CLI, 'audit', '--config', AUDIT_CONFIG, '--format', 'json', '--max-errors', '10000'], dir);
  result.audit = { exit: audit.status };
  try {
    const report = JSON.parse(audit.stdout);
    const errors = report.diagnostics.filter((d) => d.severity === 'error');
    const byRule = {};
    for (const d of errors) byRule[d.rule] = (byRule[d.rule] ?? 0) + 1;
    Object.assign(result.audit, {
      rules: report.summary.rules,
      violations: errors.length,
      occurrences: errors.reduce((sum, d) => sum + (d.occurrences ?? 1), 0),
      warnings: report.summary.warnings,
      byRule,
      diagnostics: errors.map((d) => ({ code: d.code, rule: d.rule, selector: d.where?.selector, measured: d.measured, expected: d.expected, schemes: d.where?.schemes, viewports: d.where?.viewports })),
    });
  } catch {
    result.audit.output = (audit.stdout + audit.stderr).slice(0, 2000);
  }

  // 3. Iterations: calls of check.mjs logged by the run; agent turns and cost if launched.
  const log = iterations(dir);
  result.iterations = log.length;
  result.lastCheckExit = log.at(-1)?.exit ?? null;
  const agent = agentSummary(dir);
  if (agent) result.agent = agent;
  writeFileSync(join(dir, RUN_DIR, 'measure.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

function main() {
  const targets = process.argv.slice(2).map((p) => resolve(p));
  if (targets.length === 0) throw new Error('usage: measure.mjs <runsDir | runDir>…');
  requireBuilt(TAILWIND);
  const dirs = targets.flatMap((t) => (existsSync(join(t, RUN_DIR, 'run.json')) ? [t] : runFolders(t).map((name) => join(t, name))));
  for (const dir of dirs) {
    const r = measureRun(dir);
    console.log(`${r.brief} ${r.tech}-${r.run}: delivered ${r.delivered}, build exit ${r.build.exit}, violations ${r.audit.violations ?? '?'} (${JSON.stringify(r.audit.byRule ?? {})}), iterations ${r.iterations}`);
  }
}

if (isMain(import.meta.url)) main();
