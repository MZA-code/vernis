// E3 (docs/06 §8): scaffolds one run folder per feature, each a copy of examples/ds-integration,
// outside the repository (refused inside); the runs only name `../.tools`, a copy of the built CLI
// next to them (R-021). Launches nothing and costs nothing.
// Usage: node experiments/e3-design-system/prepare.mjs [--out <dir>] [--features 1,2,3]
//   default out: <os temp>/vernis-e3; creates feature-1, feature-2, feature-3.
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertIsolated, checkScript, isMain, option, prepareTools, read, requireBuilt, ROOT, RUN_DIR, INTEGRATION_SKILL, SKILL, slash, write } from '../lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const DS = join(ROOT, 'examples/ds-integration');

/** Feature number → brief file, and the existing pages that the feature may modify. */
export const FEATURES = {
  1: { brief: '1-reviews.md', editable: [] },
  2: { brief: '2-cart-summary.md', editable: [], fixtures: { 'site/cart.html': 'cart.html' } },
  3: { brief: '3-promo-banner.md', editable: ['site/index.html'] },
};

/** Files the agent must not modify (context.md), besides the existing pages it is not allowed to edit. */
const PROTECTED = ['style/theme.vrn', 'tokens.json', 'site/site.css', 'vernis.config.json'];

export const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

export function prepareFeature(dir, feature) {
  const spec = FEATURES[feature];
  if (!spec) throw new Error(`unknown feature ${feature}`);
  if (existsSync(join(dir, RUN_DIR, 'run.json'))) throw new Error(`${slash(dir)} is already prepared`);
  prepareTools(dirname(dir));
  mkdirSync(dir, { recursive: true });
  cpSync(DS, dir, { recursive: true, filter: (src) => !/[\\/]dist([\\/]|$)/.test(src.slice(DS.length)) });
  for (const [to, from] of Object.entries(spec.fixtures ?? {})) copyFileSync(join(here, 'fixtures', from), join(dir, to));
  write(join(dir, 'PROMPT.md'), `${read(join(here, 'context.md'))}\n${read(join(here, 'features', spec.brief))}`);
  write(join(dir, 'check.mjs'), checkScript('vernis'));
  mkdirSync(join(dir, '.claude/skills/vernis-authoring'), { recursive: true });
  copyFileSync(SKILL, join(dir, '.claude/skills/vernis-authoring/SKILL.md'));
  mkdirSync(join(dir, '.claude/skills/vernis-integration'), { recursive: true });
  copyFileSync(INTEGRATION_SKILL, join(dir, '.claude/skills/vernis-integration/SKILL.md'));
  // Baseline: the existing pages (compared for visual regressions) and the hashes of protected files.
  const pages = readdirSync(join(dir, 'site')).filter((f) => f.endsWith('.html')).sort().map((f) => `site/${f}`);
  const locked = [...PROTECTED, ...pages.filter((p) => !spec.editable.includes(p)), 'style/compare-table.vrn'];
  const hashes = Object.fromEntries(locked.map((p) => [p, sha256(join(dir, p))]));
  write(join(dir, RUN_DIR, 'run.json'), `${JSON.stringify({ experiment: 'E3', feature: Number(feature), brief: spec.brief, pages, hashes }, null, 2)}\n`);
  assertIsolated(dir);
}

function main() {
  const args = process.argv.slice(2);
  const out = resolve(option(args, '--out', join(tmpdir(), 'vernis-e3')));
  const features = option(args, '--features', '1,2,3').split(',');
  requireBuilt();
  for (const feature of features) {
    const dir = join(out, `feature-${feature}`);
    prepareFeature(dir, feature);
    console.log(`prepared ${slash(dir)}`);
  }
  console.log(`next: node experiments/launch.mjs ${slash(out)}   (dry run; --approved only once the human agrees)`);
}

if (isMain(import.meta.url)) main();
