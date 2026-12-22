// E2, exploratory (docs/experiences.md, A-031): cost of a session relative to the content of the page it
// delivered, with the same test as compare.mjs. Written after the results: it suggests, it proves nothing.
// Launches nothing. Usage: node experiments/e2-defects/content.mjs <results.json> <runs folder> [--arms vernis,tailwind-audit]
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { option } from '../lib.mjs';
import { permutationTest } from './compare.mjs';

const args = process.argv.slice(2);
const [a, b] = option(args, '--arms', 'vernis,tailwind-audit').split(',');
const runs = JSON.parse(readFileSync(args[0], 'utf8')).runs.filter((r) => [a, b].includes(r.tech));

const browser = await chromium.launch();
try {
  await Promise.all(
    [0, 1, 2].map(async (worker) => {
      const page = await browser.newPage();
      for (const run of runs.filter((_, i) => i % 3 === worker)) {
        await page.goto(pathToFileURL(join(resolve(args[1]), run.name, 'index.html')).href);
        // The delivered style sheets are not needed: elements and text of the document only.
        Object.assign(run, await page.evaluate(() => ({
          elements: document.querySelectorAll('*').length,
          text: document.body.textContent.replace(/\s+/g, ' ').trim().length,
        })));
      }
    }),
  );
} finally {
  await browser.close();
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const briefs = [...new Set(runs.map((r) => r.brief))].sort();
const MEASURES = {
  'cost ($)': (r) => r.agent.costUsd,
  'HTML elements': (r) => r.elements,
  'text characters': (r) => r.text,
  'cost per 100 elements ($)': (r) => (r.agent.costUsd / r.elements) * 100,
  'cost per 1,000 characters ($)': (r) => (r.agent.costUsd / r.text) * 1000,
};
console.log(`| Mean per session | ${a} | ${b} | difference | p |\n|---|---:|---:|---:|---:|`);
for (const [label, value] of Object.entries(MEASURES)) {
  const of = (brief, tech) => runs.filter((r) => r.brief === brief && r.tech === tech).map(value);
  const [x, y] = [a, b].map((tech) => mean(briefs.map((brief) => mean(of(brief, tech)))));
  const { p } = permutationTest(briefs.map((brief) => [of(brief, a), of(brief, b)]));
  const digits = x < 10 ? 3 : 0;
  console.log(`| ${label} | ${x.toFixed(digits)} | ${y.toFixed(digits)} | ${((x / y - 1) * 100).toFixed(1)} % | ${p.toFixed(4)} |`);
}
