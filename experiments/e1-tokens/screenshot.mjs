// E1: full-page screenshots of the three versions of the landing page, for a visual comparison.
// Usage (from the repository root, after `npm run build`, `node dist/cli.js build --config examples/landing/vernis.config.json`,
// `npm install --prefix experiments` and `npm run e1:tailwind --prefix experiments`):
//   node experiments/e1-tokens/screenshot.mjs [outDir]   (default: experiments/e1-tokens/screenshots)
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = resolve(process.argv[2] ?? join(here, 'screenshots'));
const versions = {
  css: join(here, 'css/index.html'),
  tailwind: join(here, 'tailwind/index.html'),
  vernis: join(root, 'examples/landing/index.html'),
};
const shots = [
  { width: 1440, scheme: 'light' },
  { width: 375, scheme: 'dark' },
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const { width, scheme } of shots) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, deviceScaleFactor: 1 });
    for (const [name, file] of Object.entries(versions)) {
      const page = await context.newPage();
      await page.goto(pathToFileURL(file).href);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const path = join(out, `${name}-${width}-${scheme}.png`);
      await page.screenshot({ path, fullPage: true });
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      console.log(`${name.padEnd(8)} ${width}px ${scheme.padEnd(5)} height ${height}px  ${path.split('\\').join('/')}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}
