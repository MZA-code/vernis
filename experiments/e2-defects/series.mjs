// E2: launches the prepared sessions of a repeated series one after the other, arms alternated, and stops above
// a spending limit. THIS CONSUMES API with --approved, only once the human has agreed (see launch.mjs).
// Usage: node experiments/e2-defects/series.mjs <runsDir> --model <id> --max-total-usd <amount> [--approved]
// A session is never launched again because of its result; one already done is skipped.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, option, ROOT, RUN_DIR, runFolders } from '../lib.mjs';

const LAUNCH = join(dirname(fileURLToPath(import.meta.url)), '../launch.mjs');
/** What the freeze covers (D-087). */
const FROZEN = ['src', 'skill', 'package.json', 'package-lock.json'];

/** Run 1 of every brief and arm, then run 2…: an interrupted series stays balanced. The arm that goes first changes. */
export function order(runs) {
  const briefs = [...new Set(runs.map((r) => r.brief))].sort();
  const techs = [...new Set(runs.map((r) => r.tech))].sort();
  const last = Math.max(...runs.map((r) => r.run));
  const result = [];
  for (let run = 1; run <= last; run++) {
    briefs.forEach((brief, i) => {
      for (const tech of (run + i) % 2 ? techs : [...techs].reverse()) result.push(...runs.filter((r) => r.run === run && r.brief === brief && r.tech === tech));
    });
  }
  return result;
}

function main() {
  const args = process.argv.slice(2);
  const runsDir = resolve(args[0] ?? '');
  const model = option(args, '--model', undefined);
  const limit = Number(option(args, '--max-total-usd', NaN));
  if (!model || !(limit > 0)) throw new Error('usage: series.mjs <runsDir> --model <id> --max-total-usd <amount> [--approved]');
  const changed = spawnSync('git', ['diff', '--stat', 'v0.1.0', '--', ...FROZEN], { cwd: ROOT, encoding: 'utf8' });
  if (changed.status !== 0 || changed.stdout.trim() !== '') throw new Error(`Vernis is not the frozen version v0.1.0 (D-087):\n${changed.stdout || changed.stderr}`);
  const runs = order(runFolders(runsDir).map((name) => ({ name, ...JSON.parse(readFileSync(join(runsDir, name, RUN_DIR, 'run.json'), 'utf8')) })));
  const approved = args.includes('--approved');
  let spent = 0;
  for (const { name } of runs) {
    const file = join(runsDir, name, RUN_DIR, 'agent.json');
    const already = existsSync(file);
    if (!already) {
      if (!approved) {
        console.log(`[dry run] ${name}`);
        continue;
      }
      if (spent >= limit) {
        console.log(`STOP: $${spent.toFixed(2)} spent, limit $${limit}`);
        process.exit(3);
      }
      spawnSync(process.execPath, [LAUNCH, runsDir, '--approved', '--only', name, '--model', model, '--max-budget-usd', '5'], { encoding: 'utf8' });
    }
    let agent = {};
    try {
      agent = JSON.parse(readFileSync(file, 'utf8'));
    } catch {}
    // The sessions of an earlier, interrupted launch count in the limit.
    spent += agent.total_cost_usd ?? 0;
    console.log(`${name}: ${already ? 'already run' : (agent.subtype ?? 'FAILED')} $${(agent.total_cost_usd ?? 0).toFixed(2)}, total $${spent.toFixed(2)}`);
    if (agent.subtype === undefined) {
      console.log('STOP: a session did not return a result');
      process.exit(4);
    }
  }
  if (!approved) console.log('dry run: nothing was launched. This consumes API: add --approved only after the human has agreed.');
}

if (isMain(import.meta.url)) main();
