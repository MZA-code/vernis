// Shared by the experiment scripts (docs/06 §8). Nothing here launches an agent.
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const EXPERIMENTS = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(EXPERIMENTS, '..');
export const CLI = join(ROOT, 'dist/cli.js');
export const TAILWIND = join(EXPERIMENTS, 'node_modules/@tailwindcss/cli/dist/index.mjs');
export const PLAYWRIGHT = pathToFileURL(join(ROOT, 'node_modules/playwright/index.mjs')).href;
export const SKILL = join(ROOT, 'skill/vernis-authoring/SKILL.md');

/** Per-run folder written by the scripts: run.json, iterations.jsonl, agent.json, measure.json. */
export const RUN_DIR = '.exp';

export const read = (path) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
export function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
export const slash = (path) => path.split('\\').join('/');
export const isMain = (url) => process.argv[1] !== undefined && url === pathToFileURL(process.argv[1]).href;

export function option(args, name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
}

export function requireBuilt(...extra) {
  for (const path of [CLI, ...extra]) {
    if (!existsSync(path)) throw new Error(`missing ${slash(path)}: run "npm run build" and "npm install --prefix experiments"`);
  }
}

/** Prepared run folders of `runsDir`, in a fixed order (name, numbers compared as numbers). */
export function runFolders(runsDir) {
  return readdirSync(runsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(runsDir, e.name, RUN_DIR, 'run.json')))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** `@import "tailwindcss"` resolves from the run folder: link the experiments' node_modules (a junction on Windows). */
export function linkNodeModules(dir) {
  symlinkSync(join(EXPERIMENTS, 'node_modules'), join(dir, 'node_modules'), 'junction');
}

/** Iteration log lines of a run. */
export function iterations(dir) {
  const path = join(dir, RUN_DIR, 'iterations.jsonl');
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l)) : [];
}

/** Turns, cost and duration from the JSON result of `claude -p`, if the run was launched. */
export function agentSummary(dir) {
  const path = join(dir, RUN_DIR, 'agent.json');
  if (!existsSync(path)) return undefined;
  try {
    const agent = JSON.parse(readFileSync(path, 'utf8'));
    return { turns: agent.num_turns ?? null, costUsd: agent.total_cost_usd ?? null, durationMs: agent.duration_ms ?? null, isError: agent.is_error ?? null };
  } catch {
    return { unreadable: true };
  }
}

/**
 * The `check.mjs` of a run: the agent's only feedback loop, which logs every call in
 * .exp/iterations.jsonl. `vernis`: `vernis check --format json` (exit code and diagnostic codes
 * logged). `tailwind`: Tailwind build and screenshots at 375 and 1440 px, light and dark.
 */
export function checkScript(kind) {
  const head = `// Feedback loop of this run (Vernis experiments). Every call is logged in ${RUN_DIR}/iterations.jsonl.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
mkdirSync('${RUN_DIR}', { recursive: true });
const log = (entry) => appendFileSync('${RUN_DIR}/iterations.jsonl', JSON.stringify(entry) + '\\n');
`;
  if (kind === 'vernis') {
    return `${head}const result = spawnSync(process.execPath, [${JSON.stringify(CLI)}, 'check', '--format', 'json', ...process.argv.slice(2)], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
let report = {};
try { report = JSON.parse(result.stdout); } catch {}
log({ tool: 'vernis check', exit: result.status, errors: report.summary?.errors ?? null, warnings: report.summary?.warnings ?? null, codes: (report.diagnostics ?? []).map((d) => d.code) });
process.exitCode = result.status ?? 1;
`;
  }
  return `${head}const result = spawnSync(process.execPath, [${JSON.stringify(TAILWIND)}, '--input', 'input.css', '--output', 'dist/tailwind.css'], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
const shots = [];
if (result.status === 0) {
  const { chromium } = await import(${JSON.stringify(PLAYWRIGHT)});
  const browser = await chromium.launch();
  mkdirSync('screenshots', { recursive: true });
  for (const width of [375, 1440]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(pathToFileURL(join(process.cwd(), 'index.html')).href);
      const path = \`screenshots/\${width}-\${scheme}.png\`;
      await page.screenshot({ path, fullPage: true });
      shots.push(path);
      await context.close();
    }
  }
  await browser.close();
  console.log(\`built dist/tailwind.css; screenshots: \${shots.join(', ')}\`);
}
log({ tool: 'tailwind build + screenshots', exit: result.status });
process.exitCode = result.status ?? 1;
`;
}
