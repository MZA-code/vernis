// Launches one agent per prepared run folder (experiments E2 and E3, docs/06 §8).
// THIS CONSUMES API. Without --approved it only prints the commands (dry run). Pass --approved
// only once the human has agreed (CLAUDE.md, D-036), and note the date of that agreement in
// docs/experiences.md.
// Usage: node experiments/launch.mjs <runsDir> [--approved] [--model <id>] [--max-turns 40] [--claude <command>]
// Each run: `claude -p` (Claude Code, non-interactive) in the run folder, which contains PROMPT.md;
// its JSON result is saved to .exp/agent.json (turns, cost, duration). Runs that already have
// .exp/agent.json are skipped, so an interrupted batch can be resumed.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain, option, RUN_DIR, runFolders, slash } from './lib.mjs';

export const PROMPT = 'Read PROMPT.md in the current folder and do exactly what it asks. Work only in this folder.';

/** Arguments of `claude` for one run. If they must change, note it in docs/experiences.md. */
export function claudeArgs({ model, maxTurns }) {
  return [
    '-p',
    PROMPT,
    '--output-format',
    'json',
    '--max-turns',
    String(maxTurns),
    '--permission-mode',
    'acceptEdits',
    '--allowedTools',
    'Read,Write,Edit,Glob,Grep,Bash(node check.mjs)',
    ...(model ? ['--model', model] : []),
  ];
}

function main() {
  const args = process.argv.slice(2);
  const runsDir = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : undefined;
  if (!runsDir) throw new Error('usage: launch.mjs <runsDir> [--approved] [--model <id>] [--max-turns 40] [--claude <command>]');
  const approved = args.includes('--approved');
  const model = option(args, '--model', undefined);
  const maxTurns = Number(option(args, '--max-turns', '40'));
  const claude = option(args, '--claude', 'claude');
  const quote = (a) => (/[\s"(),]/.test(a) ? JSON.stringify(a) : a);

  for (const name of runFolders(runsDir)) {
    const dir = join(runsDir, name);
    if (existsSync(join(dir, RUN_DIR, 'agent.json'))) {
      console.log(`skip ${name}: already run`);
      continue;
    }
    const argv = claudeArgs({ model, maxTurns });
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
