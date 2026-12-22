// E2: the briefs, and what a new one must respect (template: briefs/MODELE.md). Launches nothing.
// Usage: node experiments/e2-defects/briefs.mjs [<brief>…]   checks new briefs without printing their content
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, read } from '../lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
/** The three briefs Vernis was corrected with: they no longer measure it fairly (doc 07, question 58). */
export const SEEN = ['event', 'shop', 'settings'];

/** `event` is the brief of the first E2 (2026-12-19); every other one is briefs/<name>.md, in lower case. */
export const briefPath = (name) => join(here, name === 'event' ? 'brief.md' : `briefs/${name}.md`);
export const briefNames = () => [...SEEN, ...readdirSync(join(here, 'briefs')).filter((f) => /^[a-z][a-z0-9-]*\.md$/.test(f)).map((f) => f.slice(0, -3)).filter((name) => !SEEN.includes(name)).sort()];

/** What the agent receives: the brief without the comments of the template. */
export const briefText = (path) => read(path).replace(/<!--[\s\S]*?-->\n?/g, '').replace(/\n{3,}/g, '\n\n').trimStart();

const contentOf = (text) => text.slice(Math.max(0, text.search(/^## Content/m)));

/** The texts between double quotes in the part "Content": the page must hold each of them. */
export const requiredTexts = (text) => [...new Set([...contentOf(text).matchAll(/"([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, ' ').trim()))];

/** The part that every brief shares, word for word: the lines from "## Quality bar" to "## Content". */
const qualityBar = (text) => /^## Quality bar[\s\S]*?(?=^## Content)/m.exec(text)?.[0].trim();

/** Problems of a new brief, without quoting it. */
export function briefProblems(name) {
  const path = briefPath(name);
  if (!existsSync(path)) return [`no file briefs/${name}.md`];
  const text = briefText(path);
  const problems = [];
  const left = text.match(/\[\[[^\]]*\]\]/g)?.length ?? 0;
  if (left > 0) problems.push(`${left} placeholder(s) [[…]] still to fill`);
  if (/\b(vernis|tailwind|css|stylesheet|wcag)\b/i.test(contentOf(text))) problems.push('the content names a technology or a standard (Vernis, Tailwind, CSS, WCAG)');
  if (/\d\s*(px|rem|em)\b|:1\b/.test(contentOf(text))) problems.push('the content gives a size or a ratio (px, rem, 4.5:1)');
  if (qualityBar(text) !== qualityBar(briefText(join(here, 'briefs/MODELE.md')))) problems.push('the part "Quality bar" is not the one of the template');
  const sections = contentOf(text).match(/^\d+\. /gm)?.length ?? 0;
  if (sections < 5) problems.push(`${sections} numbered section(s): 6 to 9 expected`);
  const texts = requiredTexts(text).length;
  if (texts < 20) problems.push(`${texts} text(s) between double quotes: at least 20 expected`);
  return problems;
}

function main() {
  const names = process.argv.length > 2 ? process.argv.slice(2) : briefNames().filter((name) => !SEEN.includes(name));
  if (names.length === 0) console.log('no new brief yet: copy briefs/MODELE.md to briefs/<name>.md');
  for (const name of names) {
    const problems = briefProblems(name);
    console.log(problems.length === 0 ? `${name}: ready (${requiredTexts(briefText(briefPath(name))).length} required texts)` : `${name}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    if (problems.length > 0) process.exitCode = 1;
  }
}

if (isMain(import.meta.url)) main();
