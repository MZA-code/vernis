// E2: cost of a session relative to the content of the page it delivered, with the test of compare.mjs,
// and the required texts of the brief that the page misses. Launches nothing.
// Exploratory for the series of 2026-12-22 (written after its results, A-031); the main criterion,
// fixed in advance, of the series on new briefs (docs/protocole-e2-briefs-nouveaux.md).
// Usage: node experiments/e2-defects/content.mjs <results.json> <runs folder> [--arms vernis,tailwind-audit]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { isMain, option } from '../lib.mjs';
import { briefPath, briefText, requiredTexts } from './briefs.mjs';
import { permutationTest } from './compare.mjs';

/** Same characters whatever the typography: spaces, quotes, dashes and case. */
export const plain = (text) =>
  text
    .replace(/[\u00a0\u2009\u202f\s]+/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—−]/g, '-')
    .toLowerCase()
    .trim();

/** Adds to each run the number of elements and of characters of its page, and the required texts it misses. */
export async function readContent(runs, folder) {
  const browser = await chromium.launch();
  try {
    await Promise.all(
      [0, 1, 2].map(async (worker) => {
        const page = await browser.newPage();
        for (const run of runs.filter((_, i) => i % 3 === worker)) {
          await page.goto(pathToFileURL(join(folder, run.name, 'index.html')).href);
          // Of the document alone: the style sheets are not needed.
          const { all, ...counts } = await page.evaluate(() => ({
            elements: document.querySelectorAll('*').length,
            text: document.body.textContent.replace(/\s+/g, ' ').trim().length,
            // Texts of the attributes too: accessible names, placeholders, field values.
            all: [document.body.textContent, ...[...document.body.querySelectorAll('*')].flatMap((e) => ['aria-label', 'alt', 'title', 'placeholder', 'value', 'href'].map((a) => e.getAttribute(a) ?? ''))].join(' '),
          }));
          const found = plain(all);
          Object.assign(run, counts, { missing: requiredTexts(briefText(briefPath(run.brief))).filter((text) => !found.includes(plain(text))) });
        }
      }),
    );
  } finally {
    await browser.close();
  }
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const MEASURES = {
  'cost per 1,000 characters ($)': (r) => (r.agent.costUsd / r.text) * 1000,
  'cost per 100 elements ($)': (r) => (r.agent.costUsd / r.elements) * 100,
  'cost ($)': (r) => r.agent.costUsd,
  'text characters': (r) => r.text,
  'HTML elements': (r) => r.elements,
};

async function main() {
  const args = process.argv.slice(2);
  const [a, b] = option(args, '--arms', 'vernis,tailwind-audit').split(',');
  const runs = JSON.parse(readFileSync(args[0], 'utf8')).runs.filter((r) => [a, b].includes(r.tech));
  await readContent(runs, resolve(args[1]));
  const briefs = [...new Set(runs.map((r) => r.brief))].sort();
  console.log(`| Mean per session | ${a} | ${b} | difference | p |\n|---|---:|---:|---:|---:|`);
  for (const [label, value] of Object.entries(MEASURES)) {
    const of = (brief, tech) => runs.filter((r) => r.brief === brief && r.tech === tech).map(value);
    const [x, y] = [a, b].map((tech) => mean(briefs.map((brief) => mean(of(brief, tech)))));
    const { p } = permutationTest(briefs.map((brief) => [of(brief, a), of(brief, b)]));
    const digits = x < 10 ? 3 : 0;
    console.log(`| ${label} | ${x.toFixed(digits)} | ${y.toFixed(digits)} | ${((x / y - 1) * 100).toFixed(1)} % | ${p.toFixed(4)} |`);
  }
  console.log('\nRequired texts missing from the page:');
  for (const tech of [a, b]) {
    const own = runs.filter((r) => r.tech === tech);
    console.log(`- ${tech}: ${own.reduce((sum, r) => sum + r.missing.length, 0)} in ${own.length} pages`);
    for (const r of own) if (r.missing.length > 0) console.log(`  - ${r.name}: ${r.missing.map((text) => JSON.stringify(text)).join(', ')}`);
  }
}

if (isMain(import.meta.url)) await main();
