// E2 (docs/06 §8): scaffolds the run folders, outside the repository (refused inside), so that an
// agent cannot read Vernis' sources, examples or other runs (R-021): the runs only name
// `../.tools`, a copy of the built CLI and of Tailwind next to them. Launches nothing, costs nothing.
// Usage: node experiments/e2-defects/prepare.mjs [--out <dir>] [--runs 3] [--techs tailwind,tailwind-audit,vernis]
//          [--briefs event,shop,settings]   (or new ones, briefs/<name>.md, checked by briefs.mjs)
//   default out: <os temp>/vernis-e2; creates <tech>-1..N for the brief `event`, <brief>-<tech>-1..N for the others.
//   Three arms (A-022): Tailwind alone, Tailwind with `vernis audit` in the loop (the verifier without
//   the language), Vernis (both). One <out> per model: the model is chosen at launch (--model).
// Needs `npm run build` (repository root) and `npm install --prefix experiments`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { briefNames, briefPath, briefProblems, briefText, SEEN } from './briefs.mjs';
import { assertIsolated, checkScript, isMain, linkNodeModules, option, prepareTools, read, requireBuilt, RUN_DIR, SKILL, slash, TAILWIND, write } from '../lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const TECHS = ['tailwind', 'tailwind-audit', 'vernis'];

export const runName = (brief, tech, run) => `${brief === 'event' ? '' : `${brief}-`}${tech}-${run}`;
const usesTailwind = (tech) => tech !== 'vernis';

/** Creates one run folder: PROMPT.md (brief + technology), check.mjs and the starter files. */
export function prepareRun(dir, tech, run, brief = 'event') {
  if (!TECHS.includes(tech)) throw new Error(`unknown technology ${tech} (${TECHS.join(', ')})`);
  if (!briefNames().includes(brief)) throw new Error(`unknown brief ${brief} (${briefNames().join(', ')})`);
  const problems = SEEN.includes(brief) ? [] : briefProblems(brief);
  if (problems.length > 0) throw new Error(`brief ${brief} is not ready: ${problems.join('; ')}`);
  if (existsSync(join(dir, RUN_DIR, 'run.json'))) throw new Error(`${slash(dir)} is already prepared`);
  prepareTools(dirname(dir), { tailwind: usesTailwind(tech) });
  write(join(dir, 'PROMPT.md'), `${briefText(briefPath(brief))}\n${read(join(here, 'tech', `${tech}.md`))}`);
  write(join(dir, 'check.mjs'), checkScript(tech, { screenshots: true }));
  if (usesTailwind(tech)) {
    write(join(dir, 'input.css'), '@import "tailwindcss";\n');
    linkNodeModules(dir);
  } else {
    write(join(dir, 'vernis.config.json'), `${JSON.stringify({ entry: 'style/main.vrn', out: 'dist/vernis.css', mode: 'create', pages: ['index.html'] }, null, 2)}\n`);
    mkdirSync(join(dir, '.claude/skills/vernis-authoring'), { recursive: true });
    copyFileSync(SKILL, join(dir, '.claude/skills/vernis-authoring/SKILL.md'));
  }
  write(join(dir, RUN_DIR, 'run.json'), `${JSON.stringify({ experiment: 'E2', brief, tech, run }, null, 2)}\n`);
  assertIsolated(dir);
}

function main() {
  const args = process.argv.slice(2);
  const out = resolve(option(args, '--out', join(tmpdir(), 'vernis-e2')));
  const runs = Number(option(args, '--runs', '3'));
  const techs = option(args, '--techs', TECHS.join(',')).split(',');
  const briefs = option(args, '--briefs', SEEN.join(',')).split(',');
  requireBuilt(TAILWIND);
  // One run of each arm before the next: an interrupted batch stays balanced.
  for (let run = 1; run <= runs; run++) {
    for (const brief of briefs) {
      for (const tech of techs) {
        const dir = join(out, runName(brief, tech, run));
        prepareRun(dir, tech, run, brief);
        console.log(`prepared ${slash(dir)}`);
      }
    }
  }
  console.log(`${runs * briefs.length * techs.length} sessions per model`);
  console.log(`next: node experiments/launch.mjs ${slash(out)}   (dry run; --approved only once the human agrees)`);
}

if (isMain(import.meta.url)) main();
