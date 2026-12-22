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
