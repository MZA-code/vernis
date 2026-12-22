// E2, repeated series: compares the cost of two arms with the test written in docs/experiences.md
// before the launch (exact two-sided permutation test, stratified by brief). Launches nothing.
// Usage: node experiments/e2-defects/compare.mjs <results.json> [--arms vernis,tailwind-audit]
import { readFileSync } from 'node:fs';
import { isMain, option } from '../lib.mjs';

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Every way to pick `k` of the indexes 0..n-1. */
function* choices(n, k, from = 0) {
  if (k === 0) yield [];
  else for (let i = from; i <= n - k; i++) for (const rest of choices(n, k - 1, i + 1)) yield [i, ...rest];
}

/**
 * `strata`: [valuesOfArmA, valuesOfArmB] for each brief. The statistic is the sum over the briefs of
 * the difference of means; the labels are permuted inside each brief only.
 */
export function permutationTest(strata) {
  const observed = strata.reduce((sum, [a, b]) => sum + mean(a) - mean(b), 0);
  const differences = strata.map(([a, b]) => {
    const all = [...a, ...b];
    return [...choices(all.length, a.length)].map((picked) => mean(picked.map((i) => all[i])) - mean(all.filter((_, i) => !picked.includes(i))));
  });
  const permutations = differences.reduce((product, list) => product * list.length, 1);
  const limit = Math.abs(observed) - 1e-12;
  if (limit <= 0) return { observed, p: 1, permutations };
  // Every sum of the other strata, completed by counting in the sorted last one: exact, and fast enough
  // for six sessions per case (789 million permutations).
  const last = Float64Array.from(differences.at(-1)).sort();
  /** Number of values of `last` below `x` (or equal to it). */
  const below = (x, orEqual) => {
    let [low, high] = [0, last.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (last[middle] < x || (orEqual && last[middle] === x)) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  let extreme = 0;
  const visit = (stratum, sum) => {
    if (stratum === differences.length - 1) extreme += last.length - below(limit - sum, false) + below(-limit - sum, true);
    else for (const d of differences[stratum]) visit(stratum + 1, sum + d);
  };
  visit(0, 0);
  return { observed, p: extreme / permutations, permutations };
}

/** True when every value of one arm is above every value of the other. */
export const separated = (a, b) => Math.min(...a) > Math.max(...b) || Math.min(...b) > Math.max(...a);

function main() {
  const args = process.argv.slice(2);
  const [a, b] = option(args, '--arms', 'vernis,tailwind-audit').split(',');
  const { runs } = JSON.parse(readFileSync(args[0], 'utf8'));
  const costs = (brief, tech) => runs.filter((r) => r.brief === brief && r.tech === tech).map((r) => r.agent.costUsd);
  const briefs = [...new Set(runs.map((r) => r.brief))].sort();
  const usd = (v) => v.toFixed(2);
  for (const brief of briefs) {
    const [x, y] = [costs(brief, a), costs(brief, b)];
    console.log(`${brief}: ${a} ${x.map(usd).join(' ')} (mean ${usd(mean(x))}) | ${b} ${y.map(usd).join(' ')} (mean ${usd(mean(y))}) | ${separated(x, y) ? 'separated' : 'overlap'}`);
  }
  const { observed, p, permutations } = permutationTest(briefs.map((brief) => [costs(brief, a), costs(brief, b)]));
  const [totalA, totalB] = [a, b].map((tech) => mean(briefs.map((brief) => mean(costs(brief, tech)))));
  console.log(`mean per session: ${a} $${usd(totalA)}, ${b} $${usd(totalB)} (${((totalA / totalB - 1) * 100).toFixed(1)} %); difference ${usd(observed / briefs.length)}; p = ${p.toFixed(4)} (${permutations} permutations)`);
}

if (isMain(import.meta.url)) main();
