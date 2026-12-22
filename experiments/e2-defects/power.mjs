// E2: how many sessions per case are needed to see a given difference of cost? Estimated by simulation
// from the spread measured in a previous series. Launches nothing, costs nothing.
// Usage: node experiments/e2-defects/power.mjs <results.json> <runs folder> [--briefs 3] [--arms vernis,tailwind-audit]
//   "power": the share of the simulated series whose permutation test gives p < 0.05.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain, option } from '../lib.mjs';
import { permutationTest } from './compare.mjs';
import { readContent } from './content.mjs';

const SERIES = 1000;

/** Seeded generator (mulberry32): the same table at every call. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Relative spread inside a case (same brief, same arm): the standard deviation over the mean, pooled. */
function spread(runs, value) {
  const cases = Map.groupBy(runs, (r) => `${r.brief} ${r.tech}`);
  const variances = [...cases.values()].map((list) => {
    const values = list.map(value);
    const m = mean(values);
    return values.reduce((sum, v) => sum + (v / m - 1) ** 2, 0) / (values.length - 1);
  });
  return Math.sqrt(mean(variances));
}

export function power(sigma, effect, sessions, briefs, next) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const draw = (center) => Array.from({ length: sessions }, () => center * (1 + sigma * normal()));
  let seen = 0;
  for (let i = 0; i < SERIES; i++) {
    const { p } = permutationTest(Array.from({ length: briefs }, () => [draw(1 - effect), draw(1)]));
    if (p < 0.05) seen++;
  }
  return seen / SERIES;
}

async function main() {
  const args = process.argv.slice(2);
  const arms = option(args, '--arms', 'vernis,tailwind-audit').split(',');
  const briefs = Number(option(args, '--briefs', '3'));
  const runs = JSON.parse(readFileSync(args[0], 'utf8')).runs.filter((r) => arms.includes(r.tech));
  await readContent(runs, resolve(args[1]));
  const cost = mean(runs.map((r) => r.agent.costUsd));
  const sigma = spread(runs, (r) => r.agent.costUsd / r.text);
  console.log(`spread of the cost per character inside a case: ${(sigma * 100).toFixed(1)} %; mean cost of a session: $${cost.toFixed(2)}\n`);
  const effects = [0.07, 0.11, 0.16];
  console.log(`| Sessions per case | Sessions (${briefs} briefs, 2 arms) | Cost | ${effects.map((e) => `Power for ${Math.round(e * 100)} %`).join(' | ')} |\n|---:|---:|---:|${effects.map(() => '---:|').join('')}`);
  for (const n of [3, 4, 5]) {
    const cells = effects.map((effect) => `${Math.round(power(sigma, effect, n, briefs, random(n * 100 + effect * 1000)) * 100)} %`);
    console.log(`| ${n} | ${n * briefs * 2} | $${(n * briefs * 2 * cost).toFixed(0)} | ${cells.join(' | ')} |`);
  }
}

if (isMain(import.meta.url)) await main();
