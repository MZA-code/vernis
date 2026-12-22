// Feedback loop of this run (Vernis experiments). Every call is logged in .exp/iterations.jsonl.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
mkdirSync('.exp', { recursive: true });
const log = (entry) => appendFileSync('.exp/iterations.jsonl', JSON.stringify(entry) + '\n');
const result = spawnSync(process.execPath, [fileURLToPath(new URL('../.tools/vernis/dist/cli.js', import.meta.url)), 'check', '--format', 'json', '--screenshots', 'screenshots', ...process.argv.slice(2)], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
let report = {};
try { report = JSON.parse(result.stdout); } catch {}
log({ tool: 'vernis check', exit: result.status, errors: report.summary?.errors ?? null, warnings: report.summary?.warnings ?? null, codes: (report.diagnostics ?? []).map((d) => d.code) });
process.exitCode = result.status ?? 1;
