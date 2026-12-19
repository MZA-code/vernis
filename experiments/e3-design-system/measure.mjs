// E3 (docs/06 §8): measures each delivered feature. Costs nothing (no agent).
// Usage: node experiments/e3-design-system/measure.mjs <runsDir | runDir>… [--out <results.json>]
// For each run:
//   - policy violations: errors of the final `vernis check` (every page of the site) from the policy
//     rules (VRN600–602, and VRN211 for a `relax` of a policy rule), the render guarantees whose
//     floor the policy sets (contrast, tap, text, VRN5xx) and the other errors, counted apart; plus
//     the policy diagnostics met during the iterations (caught, then fixed or not);
//   - raw lines: `summary.raw.lines` of the final check (the baseline has none);
//   - visual regressions: the J7 comparison (src/check/regression.ts) on every page that existed
//     before the feature, at every width of the configuration: (page, width) pairs that differ;
//   - edits of protected files (context.md) against the hashes taken by prepare.mjs.
// Writes .exp/measure.json in each run folder and prints a table.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { agentSummary, CLI, isMain, iterations, option, requireBuilt, ROOT, RUN_DIR, runFolders } from '../lib.mjs';
import { sha256 } from './prepare.mjs';

const dist = (path) => import(pathToFileURL(join(ROOT, 'dist', path)).href);
const POLICY_CODES = new Set(['VRN600', 'VRN601', 'VRN602', 'VRN211']);
const isRender = (code) => /^VRN5\d\d$/.test(code);

export async function measureFeature(dir) {
  const run = JSON.parse(readFileSync(join(dir, RUN_DIR, 'run.json'), 'utf8'));
  const result = { feature: run.feature, brief: run.brief };

  // 1. Final check: every page of the site, as the agent ran it.
  const check = spawnSync(process.execPath, [CLI, 'check', '--format', 'json', '--max-errors', '10000'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  result.check = { exit: check.status };
  let report;
  try {
    report = JSON.parse(check.stdout);
  } catch {
    result.check.output = (check.stdout + check.stderr).slice(0, 2000);
  }
  if (report) {
    const errors = report.diagnostics.filter((d) => d.severity === 'error');
    result.policyRules = errors.filter((d) => POLICY_CODES.has(d.code)).map((d) => ({ code: d.code, message: d.message, source: d.source }));
    result.renderErrors = errors.filter((d) => isRender(d.code)).map((d) => ({ code: d.code, rule: d.rule, selector: d.where?.selector, measured: d.measured, expected: d.expected }));
    result.otherErrors = errors.filter((d) => !POLICY_CODES.has(d.code) && !isRender(d.code)).map((d) => ({ code: d.code, message: d.message }));
    result.warnings = report.summary.warnings;
    result.rawLines = report.summary.raw?.lines ?? null;
    result.relaxed = report.summary.relaxed ?? [];
    result.outsideScope = report.summary.outsideScope ?? null;
  }

  // 2. Visual regressions of the existing pages (J7 criterion).
  const { parseConfig } = await dist('config.js');
  const { build } = await dist('build.js');
  const { regressionChecker } = await dist('check/regression.js');
  const { config } = parseConfig(readFileSync(join(dir, 'vernis.config.json'), 'utf8'));
  const built = build(config, { readFile: (p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), 'utf8') : undefined) });
  result.regressions = { compared: 0, differing: [] };
  if (built.css !== undefined && built.map) {
    const checker = await regressionChecker(dir, config, built.map, built.css);
    try {
      for (const page of run.pages) {
        for (const width of config.viewports) {
          const comparison = await checker.compare(page, width, built.css);
          result.regressions.compared++;
          if (!comparison.sameSize || comparison.differing > 0) result.regressions.differing.push({ page, width, ...comparison });
        }
      }
    } finally {
      await checker.close();
    }
  } else {
    result.regressions.error = 'build failed: no CSS to compare';
  }

  // 3. Protected files, iterations, agent.
  result.protectedEdits = Object.entries(run.hashes).filter(([p, hash]) => !existsSync(join(dir, p)) || sha256(join(dir, p)) !== hash).map(([p]) => p);
  const log = iterations(dir);
  result.iterations = log.length;
  result.policyCaught = log.reduce((sum, entry) => sum + (entry.codes ?? []).filter((c) => POLICY_CODES.has(c)).length, 0);
  const agent = agentSummary(dir);
  if (agent) result.agent = agent;
  writeFileSync(join(dir, RUN_DIR, 'measure.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

export function markdown(results) {
  const rows = results.map((r) => {
    const policy = r.policyRules ? `${r.policyRules.length} (+ ${r.renderErrors.length} render, ${r.otherErrors.length} other)` : '? (check failed)';
    const regressions = r.regressions.error ? r.regressions.error : `${r.regressions.differing.length} / ${r.regressions.compared}`;
    return `| ${r.feature} | ${policy} | ${r.policyCaught} | ${r.rawLines ?? '?'} | ${regressions} | ${r.protectedEdits.join(', ') || '—'} | ${r.iterations} | ${r.agent?.turns ?? '—'} |`;
  });
  return [
    '| Feature | Policy violations delivered (VRN600–602, 211) | Policy diagnostics met while iterating | Raw lines | Visual regressions (page × width) | Protected files edited | Iterations | Agent turns |',
    '|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const out = option(args, '--out', undefined);
  const targets = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out').map((p) => resolve(p));
  if (targets.length === 0) throw new Error('usage: measure.mjs <runsDir | runDir>… [--out <results.json>]');
  requireBuilt();
  const dirs = targets.flatMap((t) => (existsSync(join(t, RUN_DIR, 'run.json')) ? [t] : runFolders(t).map((name) => join(t, name))));
  const results = [];
  for (const dir of dirs) results.push(await measureFeature(dir));
  process.stdout.write(markdown(results));
  if (out) writeFileSync(resolve(out), `${JSON.stringify(results, null, 2)}\n`);
}

if (isMain(import.meta.url)) await main();
