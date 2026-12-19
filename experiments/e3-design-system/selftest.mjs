// E3: checks the pipeline (prepare → check.mjs → measure) in a temporary folder: features 1 and 2
// untouched (nothing to count), feature 3 with a hand-written sample (samples/feature-3) that breaks
// the policy on purpose (`surface accent` reserved to compare-table, a `raw` block under `raw max 0`).
// Launches no agent and costs nothing. The sample is not an experiment result.
// Usage: node experiments/e3-design-system/selftest.mjs [--keep]
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slash } from '../lib.mjs';
import { markdown, measureFeature } from './measure.mjs';
import { prepareFeature } from './prepare.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const runsDir = mkdtempSync(join(tmpdir(), 'vernis-e3-selftest-'));
const problems = [];
try {
  const results = [];
  for (const feature of [1, 2, 3]) {
    const dir = join(runsDir, `feature-${feature}`);
    prepareFeature(dir, feature);
    if (feature === 3) {
      cpSync(join(here, 'samples/feature-3'), dir, { recursive: true });
      spawnSync(process.execPath, ['check.mjs'], { cwd: dir, encoding: 'utf8' });
    }
    results.push(await measureFeature(dir));
  }
  process.stdout.write(markdown(results));
  const [f1, f2, f3] = results;
  for (const r of [f1, f2]) {
    if (r.policyRules?.length !== 0 || r.rawLines !== 0 || r.regressions.differing.length !== 0 || r.protectedEdits.length !== 0) problems.push(`feature ${r.feature}: the untouched copy should count nothing`);
  }
  const codes = (f3.policyRules ?? []).map((d) => d.code).sort();
  if (!codes.includes('VRN601') || !codes.includes('VRN602') || !(f3.rawLines > 0) || f3.policyCaught < 2 || f3.iterations !== 1) problems.push(`feature 3: expected VRN601, VRN602, raw lines and one iteration, got ${JSON.stringify({ codes, raw: f3.rawLines, caught: f3.policyCaught, iterations: f3.iterations })}`);
  if (f3.protectedEdits.length !== 0) problems.push(`feature 3: unexpected protected edits ${f3.protectedEdits.join(', ')}`);
  for (const d of f3.policyRules ?? []) console.log(`  feature 3: ${d.code} ${d.message}`);
} finally {
  if (process.argv.includes('--keep')) console.log(`kept ${slash(runsDir)}`);
  else rmSync(runsDir, { recursive: true, force: true });
}
for (const p of problems) console.error(`FAIL ${p}`);
process.exitCode = problems.length > 0 ? 1 : 0;
