// Shared by the experiment scripts (docs/06 §8). Nothing here launches an agent.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const EXPERIMENTS = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(EXPERIMENTS, '..');
export const CLI = join(ROOT, 'dist/cli.js');
export const TAILWIND = join(EXPERIMENTS, 'node_modules/@tailwindcss/cli/dist/index.mjs');
export const SKILL = join(ROOT, 'skill/vernis-authoring/SKILL.md');
/** What an existing site or a design system adds (D-073): only for E3. */
export const INTEGRATION_SKILL = join(ROOT, 'skill/vernis-integration/SKILL.md');

/** Per-run folder written by the scripts: run.json, iterations.jsonl, agent.json, measure.json. */
export const RUN_DIR = '.exp';

/**
 * Folder next to the run folders (`<runsDir>/.tools`), with what the runs execute: a copy of the
 * built Vernis CLI and of its production dependencies (`vernis/`), and Tailwind (`tailwind/`).
 * A run folder only refers to it by the relative path `../.tools/…`, never to the repository, and
 * the agent's file tools cannot read it (launch.mjs confines them to the run folder, R-021).
 */
export const TOOLS_DIR = '.tools';

export const read = (path) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
export function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
export const slash = (path) => path.split('\\').join('/');
export const isMain = (url) => process.argv[1] !== undefined && url === pathToFileURL(realpathSync(process.argv[1])).href;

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

/** Refuses a runs folder inside the repository: the agent must not be able to reach Vernis' sources. */
export function outsideRepository(runsDir) {
  const rel = relative(ROOT, resolve(runsDir));
  if (rel === '' || (rel.split(sep)[0] !== '..' && !isAbsolute(rel))) {
    throw new Error(`${slash(runsDir)} is inside the repository: choose a folder outside it (default: the system temp folder)`);
  }
}

/** Production dependencies of Vernis (package-lock.json), as installed: what dist/cli.js imports at run time. */
function productionPackages() {
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  return Object.entries(lock.packages)
    .filter(([path, entry]) => path.startsWith('node_modules/') && !entry.dev && !path.includes('/node_modules/', 'node_modules/'.length))
    .map(([path]) => path)
    .filter((path) => existsSync(join(ROOT, path)))
    .sort();
}

/**
 * Creates `<runsDir>/.tools` once (later calls reuse it): the Vernis CLI (dist/ without source
 * maps, which point at the sources) with its production dependencies, and Tailwind if asked.
 */
export function prepareTools(runsDir, { tailwind = false } = {}) {
  outsideRepository(runsDir);
  const tools = join(runsDir, TOOLS_DIR);
  const vernis = join(tools, 'vernis');
  if (!existsSync(join(vernis, 'dist/cli.js'))) {
    cpSync(join(ROOT, 'dist'), join(vernis, 'dist'), { recursive: true, filter: (src) => !src.endsWith('.map') });
    write(join(vernis, 'package.json'), `${JSON.stringify({ name: 'vernis-runtime', private: true, type: 'module' }, null, 2)}\n`);
    for (const path of productionPackages()) cpSync(join(ROOT, path), join(vernis, path), { recursive: true, dereference: true });
  }
  if (tailwind && !existsSync(join(tools, 'tailwind/node_modules/@tailwindcss/cli'))) {
    cpSync(join(EXPERIMENTS, 'node_modules'), join(tools, 'tailwind/node_modules'), { recursive: true, dereference: true, filter: (src) => !src.endsWith(`${sep}.bin`) });
  }
  return tools;
}

/** `@import "tailwindcss"` resolves from the run folder: link the Tailwind copy of `.tools` (a junction on Windows). */
export function linkNodeModules(dir) {
  symlinkSync(join(dir, '..', TOOLS_DIR, 'tailwind/node_modules'), join(dir, 'node_modules'), 'junction');
}

/**
 * Checks that no file of a run folder names the repository (absolute path, with / or \\): throws
 * otherwise. Links (node_modules) are not followed.
 */
export function assertIsolated(dir) {
  const needles = [...new Set([ROOT, slash(ROOT), JSON.stringify(ROOT).slice(1, -1)])];
  const walk = (sub) => {
    for (const entry of readdirSync(join(dir, sub), { withFileTypes: true })) {
      const path = join(dir, sub, entry.name);
      if (lstatSync(path).isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(join(sub, entry.name));
      else {
        const text = readFileSync(path, 'utf8');
        // The repository itself, not a sibling folder whose name starts with its own (`vernis-runs`).
        const found = needles.find((needle) => text.toLowerCase().split(needle.toLowerCase()).slice(1).some((rest) => !/^[\w-]/.test(rest)));
        if (found) throw new Error(`${slash(path)} names the repository (${found}): the run would not be isolated`);
      }
    }
  };
  walk('');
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

/** End of the `check.mjs` of `tailwind-audit`: its configuration is written at each call, so the agent cannot relax it. */
const AUDIT_STEP = `if (result.status !== 0) {
  log({ tool: 'tailwind build + audit', exit: result.status });
  process.exit(result.status ?? 1);
}
const { writeFileSync } = await import('node:fs');
writeFileSync('audit.config.json', JSON.stringify({ entry: 'no-source.vrn', pages: ['index.html'], schemes: ['light', 'dark'] }));
const audit = spawnSync(process.execPath, [fileURLToPath(new URL('../${TOOLS_DIR}/vernis/dist/cli.js', import.meta.url)), 'audit', '--config', 'audit.config.json', '--format', 'json'], { encoding: 'utf8' });
process.stdout.write(audit.stdout);
process.stderr.write(audit.stderr);
let report = {};
try { report = JSON.parse(audit.stdout); } catch {}
log({ tool: 'tailwind build + audit', exit: audit.status, errors: report.summary?.errors ?? null, warnings: report.summary?.warnings ?? null, codes: (report.diagnostics ?? []).map((d) => d.code) });
process.exitCode = audit.status ?? 1;
`;

/**
 * The `check.mjs` of a run: the agent's only feedback loop, which logs every call in
 * .exp/iterations.jsonl. It only names `../.tools` (relative), never the repository (R-021). `vernis`: `vernis check --format json` (exit code and diagnostic codes
 * logged); with `screenshots`, it also takes them, as the other arms of E2 do (D-081). `tailwind`: Tailwind build and screenshots at 375 and 1440 px, light and dark.
 * `tailwind-audit`: the same, then `vernis audit --format json` on the page, with the built-in rules:
 * the verifier without the language (A-022).
 */
export function checkScript(kind, { screenshots = false } = {}) {
  const head = `// Feedback loop of this run (Vernis experiments). Every call is logged in ${RUN_DIR}/iterations.jsonl.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
mkdirSync('${RUN_DIR}', { recursive: true });
const log = (entry) => appendFileSync('${RUN_DIR}/iterations.jsonl', JSON.stringify(entry) + '\\n');
`;
  if (kind === 'vernis') {
    return `${head}const result = spawnSync(process.execPath, [fileURLToPath(new URL('../${TOOLS_DIR}/vernis/dist/cli.js', import.meta.url)), 'check', '--format', 'json', ${screenshots ? "'--screenshots', 'screenshots', " : ''}...process.argv.slice(2)], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
let report = {};
try { report = JSON.parse(result.stdout); } catch {}
log({ tool: 'vernis check', exit: result.status, errors: report.summary?.errors ?? null, warnings: report.summary?.warnings ?? null, codes: (report.diagnostics ?? []).map((d) => d.code) });
process.exitCode = result.status ?? 1;
`;
  }
  return `${head}const result = spawnSync(process.execPath, [fileURLToPath(new URL('../${TOOLS_DIR}/tailwind/node_modules/@tailwindcss/cli/dist/index.mjs', import.meta.url)), '--input', 'input.css', '--output', 'dist/tailwind.css'], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
const shots = [];
if (result.status === 0) {
  const { chromium } = await import('../${TOOLS_DIR}/vernis/node_modules/playwright/index.mjs');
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
${kind === 'tailwind-audit' ? AUDIT_STEP : `log({ tool: 'tailwind build + screenshots', exit: result.status });
process.exitCode = result.status ?? 1;
`}`;
}
