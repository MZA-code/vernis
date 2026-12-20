// E1 (docs/06 §8): tokens an agent must write for the same landing page in CSS, Tailwind and Vernis.
// Usage (from the repository root, with the key in the git-ignored .env file):
//   node --env-file=.env experiments/e1-tokens/count.mjs [--json]
//
// Tokens are measured by the Anthropic token counting endpoint (free, no model call) with the
// tokenizer of MODEL, after CRLF → LF; each count subtracts the count of a one-character message
// (the message overhead, ±1 token). The first E1 estimate (characters / 3.5, D-065) is kept beside
// it for comparison. Only the sources an agent writes are counted, never the generated CSS. The
// Vernis version is the landing page as E1 measured it (commit 8016b5c), frozen in vernis/, since
// examples/landing was corrected afterwards (D-064). Results are deterministic for a given model
// (no timestamp) and written to results.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const MODEL = 'claude-opus-5-5';
const OLD_CHARS_PER_TOKEN = 3.5;
const KEY = process.env['ANTHROPIC_API_KEY'];
if (!KEY) {
  process.stderr.write('E1 needs ANTHROPIC_API_KEY for the token counting endpoint (free): node --env-file=.env experiments/e1-tokens/count.mjs\n');
  process.exit(2);
}

/** What the agent writes, per version. `markup` files are HTML; the others are style sources. */
const VERSIONS = {
  css: { markup: ['experiments/e1-tokens/css/index.html'], style: ['experiments/e1-tokens/css/style.css'] },
  tailwind: { markup: ['experiments/e1-tokens/tailwind/index.html'], style: ['experiments/e1-tokens/tailwind/input.css'] },
  vernis: { markup: ['experiments/e1-tokens/vernis/index.html'], style: ['experiments/e1-tokens/vernis/style/main.vrn', 'experiments/e1-tokens/vernis/vernis.config.json'] },
};
/** Loaded once per session by a Vernis agent; CSS and Tailwind need no extra documentation. The current skill: what a session pays today. */
const SKILL = 'skill/vernis-authoring/SKILL.md';

const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n?/g, '\n');
const estimate = (text) => Math.round(text.length / OLD_CHARS_PER_TOKEN);
/** Text of every class attribute: the part of the markup that carries style. */
const classText = (html) => [...html.matchAll(/\bclass="([^"]*)"/g)].map((m) => m[1]).join(' ');

async function rawCount(content) {
  const response = await fetch('https://api.anthropic.com/v1/messages/count_tokens', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2026-10-21' },
    body: JSON.stringify({ model: MODEL, messages: [{ role: 'user', content }] }),
  });
  if (!response.ok) throw new Error(`count_tokens: ${response.status} ${await response.text()}`);
  return (await response.json()).input_tokens;
}
const overhead = await rawCount('x');
const count = async (text) => (await rawCount(text)) - overhead;

const versions = {};
for (const [name, { markup, style }] of Object.entries(VERSIONS)) {
  const html = markup.map(read).join('\n');
  const css = style.map(read).join('\n');
  const styleOnly = `${css}\n${classText(html)}`;
  versions[name] = {
    files: [...markup, ...style],
    sourceChars: html.length + css.length + 1,
    sourceTokens: await count(`${html}\n${css}`),
    /** Style sources plus class attributes: what differs between the versions. */
    styleTokens: await count(styleOnly),
    documentationTokens: 0,
    estimated: { sourceTokens: estimate(`${html}\n${css}`), styleTokens: estimate(styleOnly) },
  };
}
const skill = read(SKILL);
versions.vernis.documentationTokens = await count(skill);
for (const v of Object.values(versions)) v.sessionTokens = v.sourceTokens + v.documentationTokens;

/** Pages of this size an agent must write in one session before the skill is paid back, against each competitor. */
const breakEven = {};
for (const other of ['css', 'tailwind']) {
  const saving = versions[other].sourceTokens - versions.vernis.sourceTokens;
  breakEven[other] = saving > 0 ? Math.ceil(versions.vernis.documentationTokens / saving) : null;
}

const results = {
  method: `Anthropic token counting endpoint, model ${MODEL}, message overhead subtracted, CRLF normalized to LF; "estimated": characters / ${OLD_CHARS_PER_TOKEN} (first E1 method)`,
  skill: { file: SKILL, chars: skill.length, tokens: versions.vernis.documentationTokens, estimated: estimate(skill) },
  versions,
  breakEvenPages: breakEven,
};
writeFileSync(join(here, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);

if (process.argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
} else {
  const rows = Object.entries(versions).map(
    ([name, v]) => `| ${name} | ${v.sourceTokens} | ${v.styleTokens} | ${v.documentationTokens} | ${v.sessionTokens} | ${v.estimated.sourceTokens} | ${v.estimated.styleTokens} |`,
  );
  process.stdout.write(
    [
      `| Version | Sources (tokens) | Style only (tokens) | Skill (tokens) | Session, 1 page | Sources (old estimate) | Style only (old estimate) |`,
      '|---|---|---|---|---|---|---|',
      ...rows,
      '',
      `Skill: ${skill.length} chars, ${versions.vernis.documentationTokens} tokens (${MODEL}).`,
      `Break-even (pages per session): vs css ${breakEven.css ?? 'never'}, vs tailwind ${breakEven.tailwind ?? 'never'}.`,
      '',
    ].join('\n'),
  );
}
