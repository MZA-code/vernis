// E2: checks the pipeline (prepare → check.mjs → measure → aggregate) on two hand-written sample
// pages (samples/, the Tailwind one for both Tailwind arms), in a temporary folder. Launches no agent and costs nothing. The samples are not
// experiment results: they only show that the scripts work.
// Usage: node experiments/e2-defects/selftest.mjs [--keep]
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregate, markdown } from './aggregate.mjs';
import { permutationTest, separated } from './compare.mjs';
import { measureRun } from './measure.mjs';
import { prepareRun, TECHS } from './prepare.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const runsDir = mkdtempSync(join(tmpdir(), 'vernis-e2-selftest-'));
let failed = false;
try {
  for (const tech of TECHS) {
    const dir = join(runsDir, `${tech}-1`);
    prepareRun(dir, tech, 1);
    cpSync(join(here, 'samples', tech === 'vernis' ? 'vernis' : 'tailwind'), dir, { recursive: true });
    const check = spawnSync(process.execPath, ['check.mjs'], { cwd: dir, encoding: 'utf8' });
    console.log(`${tech}: check.mjs exit ${check.status}`);
    const measured = measureRun(dir);
    if (typeof measured.audit.violations !== 'number' || measured.iterations !== 1) {
      console.error(`${tech}: pipeline failure`, JSON.stringify(measured, null, 2));
      failed = true;
    }
  }
  // Fully separated 3 v 3: 2 of the 20 permutations are as extreme; identical arms: all of them.
  const apart = permutationTest([[[1, 2, 3], [7, 8, 9]]]);
  const same = permutationTest([[[1, 2, 3], [1, 2, 3]]]);
  if (apart.p !== 0.1 || apart.observed !== -6 || same.p !== 1 || !separated([1, 2], [3, 4]) || separated([1, 3], [2, 4])) {
    console.error('compare: wrong permutation test', apart, same);
    failed = true;
  }
  const result = aggregate(runsDir);
  process.stdout.write(markdown(result));
  for (const run of result.runs) {
    for (const d of run.audit.diagnostics ?? []) console.log(`  ${run.name}: ${d.code} ${d.rule} ${d.selector} measured ${d.measured}, expected ${d.expected}`);
  }
} finally {
  if (process.argv.includes('--keep')) console.log(`kept ${runsDir.split('\\').join('/')}`);
  else rmSync(runsDir, { recursive: true, force: true });
}
process.exitCode = failed ? 1 : 0;
