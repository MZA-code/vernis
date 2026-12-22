// Feedback loop of this run (Vernis experiments). Every call is logged in .exp/iterations.jsonl.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
mkdirSync('.exp', { recursive: true });
const log = (entry) => appendFileSync('.exp/iterations.jsonl', JSON.stringify(entry) + '\n');
const result = spawnSync(process.execPath, [fileURLToPath(new URL('../.tools/tailwind/node_modules/@tailwindcss/cli/dist/index.mjs', import.meta.url)), '--input', 'input.css', '--output', 'dist/tailwind.css'], { encoding: 'utf8' });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
const shots = [];
if (result.status === 0) {
  const { chromium } = await import('../.tools/vernis/node_modules/playwright/index.mjs');
  const browser = await chromium.launch();
  mkdirSync('screenshots', { recursive: true });
  for (const width of [375, 1440]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(pathToFileURL(join(process.cwd(), 'index.html')).href);
      const path = `screenshots/${width}-${scheme}.png`;
      await page.screenshot({ path, fullPage: true });
      shots.push(path);
      await context.close();
    }
  }
  await browser.close();
  console.log(`built dist/tailwind.css; screenshots: ${shots.join(', ')}`);
}
if (result.status !== 0) {
  log({ tool: 'tailwind build + audit', exit: result.status });
  process.exit(result.status ?? 1);
}
const { writeFileSync } = await import('node:fs');
writeFileSync('audit.config.json', JSON.stringify({ entry: 'no-source.vrn', pages: ['index.html'], schemes: ['light', 'dark'] }));
const audit = spawnSync(process.execPath, [fileURLToPath(new URL('../.tools/vernis/dist/cli.js', import.meta.url)), 'audit', '--config', 'audit.config.json', '--format', 'json'], { encoding: 'utf8' });
process.stdout.write(audit.stdout);
process.stderr.write(audit.stderr);
let report = {};
try { report = JSON.parse(audit.stdout); } catch {}
log({ tool: 'tailwind build + audit', exit: audit.status, errors: report.summary?.errors ?? null, warnings: report.summary?.warnings ?? null, codes: (report.diagnostics ?? []).map((d) => d.code) });
process.exitCode = audit.status ?? 1;
