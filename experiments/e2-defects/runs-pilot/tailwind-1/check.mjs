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
log({ tool: 'tailwind build + screenshots', exit: result.status });
process.exitCode = result.status ?? 1;
