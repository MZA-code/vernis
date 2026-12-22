// Launches one agent per prepared run folder (experiments E2 and E3, docs/06 §8).
// THIS CONSUMES API. Without --approved it only prints the commands (dry run). Pass --approved
// only once the human has agreed (CLAUDE.md, D-036), and note the date of that agreement in
// docs/experiences.md.
// Usage: node experiments/launch.mjs <runsDir> [--approved] [--only <run>] [--model <id>] [--max-turns 40]
//          [--max-budget-usd <amount>] [--claude <command>]
// Each run: `claude -p` (Claude Code, non-interactive) with the run folder as working directory,
// which contains PROMPT.md; its JSON result is saved to .exp/agent.json (turns, cost, duration).
// Runs that already have .exp/agent.json are skipped, so an interrupted batch can be resumed.
// Isolation (R-021): every run folder is checked not to name the repository, and the agent is
// confined to it: `--restricted` (file tools limited to the working directory, settings files and
// command tools off), only the tools of `--tools`, Bash limited to `node check.mjs` (any other
// command, which would need a permission prompt, is denied: `--permission-prompts none`), no MCP
// server (`--strict-mcp-config`), and no access to the experiment's own files (.exp, check.mjs).
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assertIsolated, isMain, option, RUN_DIR, runFolders, slash, TOOLS_DIR } from './lib.mjs';

export const PROMPT = 'Read PROMPT.md in the current folder and do exactly what it asks. Work only in this folder.';

/** Tools the agent can use: files of its folder, and Bash for its feedback loop only. */
export const TOOLS = 'Read,Write,Edit,Glob,Grep,Bash';
/** Pre-approved: the file tools (in the run folder) and the feedback loop, exactly. */
export const ALLOWED = 'Read,Write,Edit,Glob,Grep,Bash(node check.mjs),Bash(node check.mjs --fix)';
/** The experiment's files: the iteration log, the run metadata and the feedback loop itself. */
export const DENIED = `Read(./${RUN_DIR}/**),Edit(./${RUN_DIR}/**),Write(./${RUN_DIR}/**),Edit(./check.mjs),Write(./check.mjs)`;

/** Arguments of `claude` for one run. If they must change, note it in docs/experiences.md. */
export function claudeArgs({ model, maxTurns, maxBudgetUsd }) {
  return [
    '-p',
    PROMPT,
    '--output-format',
    'json',
    '--max-turns',
    String(maxTurns),
    '--restricted',
    '--strict-mcp-config',
    '--permission-mode',
    'acceptEdits',
    '--permission-prompts',
    'none',
    '--tools',
    TOOLS,
    '--allowedTools',
    ALLOWED,
    '--disallowedTools',
    DENIED,
    ...(maxBudgetUsd ? ['--max-budget-usd', String(maxBudgetUsd)] : []),
    ...(model ? ['--model', model] : []),
  ];
}

function main() {
  const args = process.argv.slice(2);
  const runsDir = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : undefined;
  if (!runsDir) throw new Error('usage: launch.mjs <runsDir> [--approved] [--only <run>] [--model <id>] [--max-turns 40] [--max-budget-usd <amount>] [--claude <command>]');
  const approved = args.includes('--approved');
  const only = option(args, '--only', undefined);
  const model = option(args, '--model', undefined);
  const maxTurns = Number(option(args, '--max-turns', '40'));
  const maxBudgetUsd = option(args, '--max-budget-usd', undefined);
  if (!existsSync(join(runsDir, TOOLS_DIR, 'vernis/dist/cli.js'))) throw new Error(`${slash(runsDir)} has no ${TOOLS_DIR}/: prepare it with e2-defects/prepare.mjs or e3-design-system/prepare.mjs`);
  const claude = option(args, '--claude', 'claude');
  const quote = (a) => (/[\s"(),*]/.test(a) ? JSON.stringify(a) : a);

  const names = runFolders(runsDir).filter((name) => only === undefined || name === only);
  if (names.length === 0) throw new Error(`no prepared run folder${only ? ` named ${only}` : ''} in ${slash(runsDir)}`);
  for (const name of names) {
    const dir = join(runsDir, name);
    assertIsolated(dir);
    if (existsSync(join(dir, RUN_DIR, 'agent.json'))) {
      console.log(`skip ${name}: already run`);
      continue;
    }
    const argv = claudeArgs({ model, maxTurns, maxBudgetUsd });
    if (!approved) {
      console.log(`[dry run] cd ${JSON.stringify(slash(dir))} && ${claude} ${argv.map(quote).join(' ')}`);
      continue;
    }
    console.log(`launching ${name}…`);
    // On Windows, `claude` is usually a .cmd shim, which needs a shell: pass one quoted command line.
    const options = { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
    const result =
      process.platform === 'win32'
        ? spawnSync([claude, ...argv].map((a) => `"${a.replace(/"/g, '\\"')}"`).join(' '), { ...options, shell: true })
        : spawnSync(claude, argv, options);
    writeFileSync(join(dir, RUN_DIR, 'agent.json'), result.stdout || JSON.stringify({ error: result.stderr || String(result.error) }));
    console.log(`  exit ${result.status}`);
  }
  if (!approved) console.log('dry run: no agent was launched. This consumes API: add --approved only after the human has agreed.');
}

if (isMain(import.meta.url)) main();
