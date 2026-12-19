// E1 (docs/06 §8): tokens an agent must write for the same landing page in CSS, Tailwind and Vernis.
// Usage (from the repository root): node experiments/e1-tokens/count.mjs [--json]
//
// No API key is used: tokens are estimated as characters / 3.5 (the rule of docs/06 §9), after
// CRLF → LF. A second, independent estimate counts lexical pieces (runs of letters/digits, and each
// other non-space character), which tends to over-count punctuation-heavy text such as utility
// classes; it is only a sensitivity check. Only the sources an agent writes are counted, never the
// generated CSS. Results are deterministic (no timestamp) and written to results.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const CHARS_PER_TOKEN = 3.5;

/** What the agent writes, per version. `markup` files are HTML; the others are style sources. */
const VERSIONS = {
  css: { markup: ['experiments/e1-tokens/css/index.html'], style: ['experiments/e1-tokens/css/style.css'] },
  tailwind: { markup: ['experiments/e1-tokens/tailwind/index.html'], style: ['experiments/e1-tokens/tailwind/input.css'] },
  vernis: { markup: ['examples/landing/index.html'], style: ['examples/landing/style/main.vrn', 'examples/landing/vernis.config.json'] },
};
/** Loaded once per session by a Vernis agent; CSS and Tailwind need no extra documentation. */
const SKILL = 'skill/vernis-authoring/SKILL.md';

const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n?/g, '\n');
const tokens = (chars) => Math.round(chars / CHARS_PER_TOKEN);
const pieces = (text) => (text.match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) ?? []).length;
/** Text of every class attribute: the part of the markup that carries style. */
const classText = (html) => [...html.matchAll(/\bclass="([^"]*)"/g)].map((m) => m[1]).join(' ');

const versions = {};
for (const [name, { markup, style }] of Object.entries(VERSIONS)) {
  const html = markup.map(read).join('\n');
  const css = style.map(read).join('\n');
  const classes = classText(html);
  const sources = html + css;
  versions[name] = {
    files: [...markup, ...style],
    sourceChars: sources.length,
    sourceTokens: tokens(sources.length),
    sourcePieces: pieces(sources),
    styleFileChars: css.length,
    classAttributeChars: classes.length,
    /** Style sources plus class attributes: what differs between the versions. */
    styleTokens: tokens(css.length + classes.length),
    stylePieces: pieces(css) + pieces(classes),
    documentationTokens: 0,
  };
}
const skill = read(SKILL);
versions.vernis.documentationTokens = tokens(skill.length);
const skillPieces = pieces(skill);

for (const v of Object.values(versions)) v.sessionTokens = v.sourceTokens + v.documentationTokens;

/** Pages of this size an agent must write in one session before the skill is paid back, against each competitor. */
const breakEven = {};
for (const other of ['css', 'tailwind']) {
  const saving = versions[other].sourceTokens - versions.vernis.sourceTokens;
  breakEven[other] = saving > 0 ? Math.ceil(versions.vernis.documentationTokens / saving) : null;
}

const results = {
  method: `characters / ${CHARS_PER_TOKEN}, CRLF normalized to LF; sensitivity check: lexical pieces`,
  skill: { file: SKILL, chars: skill.length, tokens: tokens(skill.length), pieces: skillPieces },
  versions,
  breakEvenPages: breakEven,
};
writeFileSync(join(here, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);

if (process.argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
} else {
  const rows = Object.entries(versions).map(
    ([name, v]) =>
      `| ${name} | ${v.sourceTokens} | ${v.styleTokens} | ${v.documentationTokens} | ${v.sessionTokens} | ${v.sourcePieces} | ${v.stylePieces} |`,
  );
  process.stdout.write(
    [
      '| Version | Sources (tokens) | Style only (tokens) | Skill (tokens) | Session, 1 page | Sources (pieces) | Style only (pieces) |',
      '|---|---|---|---|---|---|---|',
      ...rows,
      '',
      `Skill: ${skill.length} chars, ~${tokens(skill.length)} tokens, ${skillPieces} pieces.`,
      `Break-even (pages per session): vs css ${breakEven.css ?? 'never'}, vs tailwind ${breakEven.tailwind ?? 'never'}.`,
      '',
    ].join('\n'),
  );
}
