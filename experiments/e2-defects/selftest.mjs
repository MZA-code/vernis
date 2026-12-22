// E2: checks the pipeline (prepare → check.mjs → measure → aggregate) on two hand-written sample
// pages (samples/, the Tailwind one for both Tailwind arms), in a temporary folder. Launches no agent and costs nothing. The samples are not
// experiment results: they only show that the scripts work.
// Usage: node experiments/e2-defects/selftest.mjs [--keep]
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregate, markdown } from './aggregate.mjs';
import { briefPath, briefProblems, briefText, requiredTexts } from './briefs.mjs';
import { permutationTest, separated } from './compare.mjs';
import { drawDuels, prepareRating, score } from './rating.mjs';
import { order } from './series.mjs';
import { measureRun } from './measure.mjs';
import { prepareRun, TECHS } from './prepare.mjs';

/** The plain version of `permutationTest`, for small series. */
function bruteForce(strata) {
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const observed = Math.abs(strata.reduce((sum, [a, b]) => sum + mean(a) - mean(b), 0));
  let sums = [0];
  for (const [a, b] of strata) {
    const all = [...a, ...b];
    const splits = Array.from({ length: 2 ** all.length }, (_, mask) => all.map((_, i) => (mask >> i) & 1)).filter((bits) => bits.filter(Boolean).length === a.length);
    const differences = splits.map((bits) => mean(all.filter((_, i) => bits[i])) - mean(all.filter((_, i) => !bits[i])));
    sums = sums.flatMap((s) => differences.map((d) => s + d));
  }
  return sums.filter((s) => Math.abs(s) >= observed - 1e-12).length / sums.length;
}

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
  // Three strata, counted one by one: the fast count must give the same p.
  const strata = [[[1, 2, 4], [2, 3, 5]], [[1, 1, 2], [2, 2, 3]], [[3, 1, 2], [2, 5, 4]]];
  if (Math.abs(permutationTest(strata).p - bruteForce(strata)) > 1e-12) {
    console.error('compare: the fast count differs from the plain one');
    failed = true;
  }

  const shop = requiredTexts(briefText(briefPath('shop')));
  const untouched = briefProblems('MODELE');
  if (shop.length < 15 || !untouched.some((p) => p.includes('placeholder')) || briefText(briefPath('MODELE')).includes('<!--')) {
    console.error('briefs: wrong check', shop.length, untouched);
    failed = true;
  }

  const cases = [1, 2].flatMap((run) => ['a', 'b'].flatMap((brief) => ['vernis', 'tailwind-audit'].map((tech) => ({ run, brief, tech }))));
  const firsts = order(cases).filter((_, i) => i % 2 === 0).map((r) => r.tech);
  if (order(cases).length !== 8 || firsts.filter((t) => t === 'vernis').length !== 2) {
    console.error('series: the arms do not alternate', order(cases));
    failed = true;
  }

  // Blind duels: no name of an arm in the page, each page once, and the right arm gets the points.
  const { page, key: keyFile, count } = await prepareRating(runsDir, ['vernis', 'tailwind-audit']);
  const key = JSON.parse(readFileSync(keyFile, 'utf8'));
  const answer = (choose) => ({ series: key.series, answers: Object.fromEntries(Object.entries(key.duels).map(([id, duel]) => [id, { choice: choose(duel) }])) });
  const wins = score([answer((d) => (d.left.tech === 'vernis' ? 'left' : 'right'))], key, 'vernis').total;
  const judges = score([answer((d) => (d.left.tech === 'vernis' ? 'right' : 'left')), answer(() => 'same')], key, 'vernis').total;
  const many = cases.flatMap((r) => [0, 1, 2].map((n) => ({ ...r, name: `${r.brief}-${r.tech}-${r.run}-${n}` })));
  const drawn = drawDuels(many, ['vernis', 'tailwind-audit']);
  const once = new Set(drawn.flatMap((d) => [d.left.name, d.right.name])).size;
  if (count !== 1 || wins !== 1 || judges !== 0.25 || once !== many.length || drawn.some((d) => d.left.tech === d.right.tech || d.left.brief !== d.right.brief) || /tailwind|"vernis"|vernis-1/i.test(readFileSync(page, 'utf8'))) {
    console.error('rating: wrong result', count, wins, judges, once);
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
