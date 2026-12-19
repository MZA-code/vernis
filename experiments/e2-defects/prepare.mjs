// E2 (docs/06 §8): scaffolds the run folders, outside the repository (refused inside), so that an
// agent cannot read Vernis' sources, examples or other runs (R-021): the runs only name
// `../.tools`, a copy of the built CLI and of Tailwind next to them. Launches nothing, costs nothing.
// Usage: node experiments/e2-defects/prepare.mjs [--out <dir>] [--runs 5]
//   default out: <os temp>/vernis-e2; creates tailwind-1..N and vernis-1..N.
// Needs `npm run build` (repository root) and `npm install --prefix experiments`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertIsolated, checkScript, isMain, linkNodeModules, option, prepareTools, read, requireBuilt, RUN_DIR, SKILL, slash, TAILWIND, write } from '../lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const TECHS = ['tailwind', 'vernis'];

/** Creates one run folder: PROMPT.md (brief + technology), check.mjs and the starter files. */
export function prepareRun(dir, tech, run) {
  if (existsSync(join(dir, RUN_DIR, 'run.json'))) throw new Error(`${slash(dir)} is already prepared`);
  prepareTools(dirname(dir), { tailwind: tech === 'tailwind' });
  write(join(dir, 'PROMPT.md'), `${read(join(here, 'brief.md'))}\n${read(join(here, 'tech', `${tech}.md`))}`);
  write(join(dir, 'check.mjs'), checkScript(tech));
  if (tech === 'tailwind') {
    write(join(dir, 'input.css'), '@import "tailwindcss";\n');
    linkNodeModules(dir);
  } else {
    write(join(dir, 'vernis.config.json'), `${JSON.stringify({ entry: 'style/main.vrn', out: 'dist/vernis.css', mode: 'create', pages: ['index.html'] }, null, 2)}\n`);
    mkdirSync(join(dir, '.claude/skills/vernis-authoring'), { recursive: true });
    copyFileSync(SKILL, join(dir, '.claude/skills/vernis-authoring/SKILL.md'));
  }
  write(join(dir, RUN_DIR, 'run.json'), `${JSON.stringify({ experiment: 'E2', tech, run }, null, 2)}\n`);
  assertIsolated(dir);
}

function main() {
  const args = process.argv.slice(2);
  const out = resolve(option(args, '--out', join(tmpdir(), 'vernis-e2')));
  const runs = Number(option(args, '--runs', '5'));
  requireBuilt(TAILWIND);
  for (const tech of TECHS) {
    for (let run = 1; run <= runs; run++) {
      const dir = join(out, `${tech}-${run}`);
      prepareRun(dir, tech, run);
      console.log(`prepared ${slash(dir)}`);
    }
  }
  console.log(`next: node experiments/launch.mjs ${slash(out)}   (dry run; --approved only once the human agrees)`);
}

if (isMain(import.meta.url)) main();
