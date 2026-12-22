// E2 (docs/06 §8): aggregates the .exp/measure.json of every run into the table of docs/experiences.md.
// Usage: node experiments/e2-defects/aggregate.mjs <runsDir> [--out <results.json>] [--collect <dir>]
//   --collect copies each run's sources and logs (not dist/ nor screenshots/) to <dir>/<run>/,
//   e.g. experiments/e2-defects/runs, so that the delivered results can be committed.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain, RUN_DIR, runFolders } from '../lib.mjs';
import { TECHS } from './prepare.mjs';

/** Identifiers of the session and the account, not needed to read a run. */
const PRIVATE_KEYS = ['session_id', 'uuid', 'credential_expires_at'];

/**
 * The collected agent result is committed: drop the session and account identifiers, and replace
 * the local runs folder (in any of its spellings) with `<runs>`.
 */
export function sanitizeAgent(file, runsDir) {
  if (!existsSync(file)) return;
  const agent = JSON.parse(readFileSync(file, 'utf8'));
  for (const key of PRIVATE_KEYS) delete agent[key];
  const forward = runsDir.replace(/\\/g, '/');
  const spellings = [forward, forward.replace(/\//g, '\\'), forward.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)];
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let text = JSON.stringify(agent, null, 2);
  for (const spelling of spellings) {
    // As it appears inside a JSON string (backslashes doubled); drive letters vary in case.
    text = text.replace(new RegExp(escape(JSON.stringify(spelling).slice(1, -1)), 'gi'), '<runs>');
  }
  writeFileSync(file, `${text}\n`);
}

const mean = (xs, unit = 10) => (xs.length === 0 ? null : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * unit) / unit);
const median = (xs) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function aggregate(runsDir) {
  const runs = runFolders(runsDir)
    .filter((name) => existsSync(join(runsDir, name, RUN_DIR, 'measure.json')))
    .map((name) => ({ name, ...JSON.parse(readFileSync(join(runsDir, name, RUN_DIR, 'measure.json'), 'utf8')) }));
  const byTech = Object.fromEntries(TECHS.map((tech) => [tech, summarize(runs.filter((r) => r.tech === tech))]).filter(([, s]) => s.runs > 0));
  const byBrief = {};
  for (const brief of new Set(runs.map((r) => r.brief ?? 'event'))) {
    byBrief[brief] = Object.fromEntries(TECHS.map((tech) => [tech, summarize(runs.filter((r) => r.tech === tech && (r.brief ?? 'event') === brief))]).filter(([, s]) => s.runs > 0));
  }
  return { runs, byTech, byBrief };
}

function summarize(own) {
  const violations = own.map((r) => r.audit.violations).filter((v) => typeof v === 'number');
  const occurrences = own.map((r) => r.audit.occurrences).filter((v) => typeof v === 'number');
  const iterations = own.map((r) => r.iterations);
  const rules = {};
  for (const r of own) for (const [rule, n] of Object.entries(r.audit.byRule ?? {})) rules[rule] = (rules[rule] ?? 0) + n;
  return {
    runs: own.length,
    delivered: own.filter((r) => r.delivered).length,
    violations: { total: violations.reduce((a, b) => a + b, 0), mean: mean(violations), median: median(violations), cleanRuns: violations.filter((v) => v === 0).length },
    occurrences: { total: occurrences.reduce((a, b) => a + b, 0), mean: mean(occurrences), median: median(occurrences) },
    byRule: rules,
    iterations: { mean: mean(iterations), median: median(iterations) },
    turns: mean(own.map((r) => r.agent?.turns).filter((t) => typeof t === 'number')),
    costUsd: mean(own.map((r) => r.agent?.costUsd).filter((t) => typeof t === 'number'), 100),
    relax: own.reduce((sum, r) => sum + (r.relax ?? 0), 0),
    rawLines: own.reduce((sum, r) => sum + (r.rawLines ?? 0), 0),
  };
}

export function markdown({ runs, byTech, byBrief }) {
  const rules = (o) => Object.entries(o ?? {}).map(([k, v]) => `${k} ${v}`).join(', ') || '—';
  const rows = runs.map(
    (r) => `| ${r.brief ?? 'event'} ${r.run} | ${r.tech} | ${r.delivered ? (r.audit.violations ?? '?') : 'not delivered'}${r.build.exit === 0 ? '' : ' (build failed: unstyled page)'} | ${r.audit.occurrences ?? '—'} | ${rules(r.audit.byRule)} | ${r.iterations} | ${r.agent?.turns ?? '—'} |`,
  );
  const total = (t, s) => {
    return `| **${t}** (${s.runs} runs) | violations: total ${s.violations.total}, mean ${s.violations.mean ?? '—'}, median ${s.violations.median ?? '—'}, clean runs ${s.violations.cleanRuns} | total ${s.occurrences.total}, mean ${s.occurrences.mean ?? '—'}, median ${s.occurrences.median ?? '—'} | ${rules(s.byRule)} | iterations: mean ${s.iterations.mean ?? '—'} | turns: mean ${s.turns ?? '—'}, cost ${s.costUsd ?? '—'} $ |`;
  };
  const totals = Object.entries(byTech).map(([t, s]) => total(t, s));
  const perBrief = Object.entries(byBrief).flatMap(([brief, techs]) => Object.entries(techs).map(([t, s]) => total(`${brief} · ${t}`, s)));
  return [
    '| Run | Tech | Violations (`vernis audit`, grouped) | Occurrences (element × width × scheme) | By rule (grouped) | Iterations (`check.mjs`) | Agent turns |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
    '| Tech | Violations (grouped) | Occurrences | By rule | Iterations | Turns |',
    '|---|---|---|---|---|---|',
    ...totals,
    ...(Object.keys(byBrief).length > 1 ? perBrief : []),
    '',
  ].join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const runsDir = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : undefined;
  if (!runsDir) throw new Error('usage: aggregate.mjs <runsDir> [--out <results.json>] [--collect <dir>]');
  const option = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const result = aggregate(runsDir);
  process.stdout.write(markdown(result));
  const out = option('--out');
  if (out) writeFileSync(resolve(out), `${JSON.stringify(result, null, 2)}\n`);
  const collect = option('--collect');
  if (collect) {
    for (const r of result.runs) {
      const to = join(resolve(collect), r.name);
      mkdirSync(to, { recursive: true });
      cpSync(join(runsDir, r.name), to, {
        recursive: true,
        filter: (src) => !/[\\/](dist|screenshots|node_modules|\.claude)([\\/]|$)/.test(src.slice(join(runsDir, r.name).length)),
      });
      sanitizeAgent(join(to, RUN_DIR, 'agent.json'), resolve(runsDir));
    }
  }
}

if (isMain(import.meta.url)) main();
