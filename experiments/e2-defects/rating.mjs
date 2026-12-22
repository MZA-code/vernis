// E2: blind duels between the delivered pages, judged by a human. Launches no agent, costs nothing.
// 1. node experiments/e2-defects/rating.mjs <runsDir> [--techs vernis,tailwind-audit] [--out .rating]
//      writes <runsDir>/.rating/index.html (open it in a browser: two pages of the same brief side by side,
//      one of each technology, not named) and <runsDir>/.rating-key.json (which is which: not to be opened before the end).
// 2. node experiments/e2-defects/rating.mjs --score <duels.json>… --key <runsDir>/.rating-key.json
//      score of the first technology: 1 per duel won, 0.5 per tie. Several files: one per judge, averaged.
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { isMain, option, RUN_DIR, runFolders, slash } from '../lib.mjs';

const VIEWS = [
  { id: 'large', label: 'Grand écran', width: 1440, scheme: 'light', scale: 1 },
  { id: 'phone', label: 'Téléphone', width: 375, scheme: 'light', scale: 2 },
  { id: 'dark', label: 'Mode sombre', width: 1440, scheme: 'dark', scale: 1 },
  { id: 'phone-dark', label: 'Téléphone, sombre', width: 375, scheme: 'dark', scale: 2 },
];
const SIDES = ['left', 'right'];

const shuffled = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** One page of each arm, for the same brief, each page once: pairs, sides and order drawn at random. */
export function drawDuels(runs, [a, b]) {
  return shuffled([...new Set(runs.map((r) => r.brief))]).flatMap((brief) => {
    const [first, second] = [a, b].map((tech) => shuffled(runs.filter((r) => r.brief === brief && r.tech === tech)));
    return Array.from({ length: Math.min(first.length, second.length) }, (_, i) => {
      const [left, right] = shuffled([first[i], second[i]]);
      return { brief, left, right };
    });
  });
}

/** Takes the screenshots under anonymous names and writes the page of the duels and its key. */
export async function prepareRating(runsDir, techs, folder = '.rating') {
  const keyFile = join(runsDir, `${folder}-key.json`);
  // A new draw would make the answers already given meaningless.
  if (existsSync(keyFile)) throw new Error(`${slash(keyFile)} exists: the duels of this series are already drawn`);
  const all = runFolders(runsDir).map((name) => ({ name, ...JSON.parse(readFileSync(join(runsDir, name, RUN_DIR, 'run.json'), 'utf8')) })).filter((r) => techs.includes(r.tech));
  const runs = all.filter((r) => existsSync(join(runsDir, r.name, 'index.html')));
  const duels = drawDuels(runs, techs).map((duel, i) => ({ id: String(i + 1).padStart(2, '0'), ...duel }));
  if (duels.length === 0) throw new Error(`no pair of delivered pages in ${slash(runsDir)}`);
  const series = randomInt(2 ** 32).toString(16);
  const out = join(runsDir, folder);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const queue = duels.flatMap((duel) => SIDES.flatMap((side) => VIEWS.map((view) => ({ duel, side, view }))));
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const { duel, side, view } = job;
          const context = await browser.newContext({ viewport: { width: view.width, height: 900 }, colorScheme: view.scheme, deviceScaleFactor: view.scale, reducedMotion: 'reduce' });
          const tab = await context.newPage();
          await tab.goto(pathToFileURL(join(runsDir, duel[side].name, 'index.html')).href);
          await tab.screenshot({ path: join(out, `${duel.id}-${side}-${view.id}.jpg`), type: 'jpeg', quality: 82, fullPage: true });
          await context.close();
        }
      }),
    );
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, 'index.html'), html(series, duels.map(({ id, brief }) => ({ id, brief }))));
  const of = ({ name, tech }) => ({ name, tech });
  writeFileSync(keyFile, `${JSON.stringify({ series, duels: Object.fromEntries(duels.map(({ id, brief, left, right }) => [id, { brief, left: of(left), right: of(right) }])) }, null, 2)}\n`);
  return { page: join(out, 'index.html'), key: keyFile, count: duels.length, alone: all.length - duels.length * 2 };
}

/** Score of `tech` over the duels, for each judge and per brief. `judges`: the exported files. */
export function score(judges, key, tech) {
  const ids = Object.keys(key.duels);
  const scores = judges.map((judge) => {
    if (judge.series !== key.series) throw new Error('these answers belong to other duels');
    const left = ids.filter((id) => !['left', 'right', 'same'].includes(judge.answers[id]?.choice));
    if (left.length > 0) throw new Error(`duels without an answer: ${left.join(', ')}`);
    return Object.fromEntries(ids.map((id) => {
      const { choice } = judge.answers[id];
      return [id, choice === 'same' ? 0.5 : key.duels[id][choice].tech === tech ? 1 : 0];
    }));
  });
  const total = (some) => scores.reduce((sum, s) => sum + some.reduce((n, id) => n + s[id], 0), 0) / scores.length;
  const briefs = [...new Set(ids.map((id) => key.duels[id].brief))].sort();
  return { total: total(ids), count: ids.length, byBrief: Object.fromEntries(briefs.map((brief) => [brief, total(ids.filter((id) => key.duels[id].brief === brief))])), scores };
}

function html(series, duels) {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Duels à l'aveugle</title>
<style>
:root { color-scheme: light; font: 16px/1.4 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; display: flex; flex-direction: column; height: 100vh; background: #d7d9dd; color: #17191c; }
header, footer { background: #fff; padding: .625rem 1rem; display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; }
h1 { font-size: 1.125rem; margin: 0; } p { margin: 0; color: #4a4f57; font-size: .875rem; }
main { flex: 1; min-height: 0; overflow: auto; padding: 0 1rem 1rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0 1rem; align-items: start; }
h2 { position: sticky; top: 0; z-index: 1; margin: 0; padding: .5rem 0; background: #d7d9dd; font-size: 1rem; text-align: center; }
main img { width: 100%; display: block; box-shadow: 0 1px 8px #0004; }
main.phone img { width: min(24rem, 100%); margin: auto; }
.row { display: flex; gap: .5rem; flex-wrap: wrap; }
button { min-height: 2.75rem; padding: 0 .875rem; border: 1px solid #767c86; border-radius: .5rem; background: #fff; color: inherit; font: inherit; cursor: pointer; }
button[aria-pressed="true"] { background: #17191c; color: #fff; }
button:disabled { opacity: .45; cursor: default; }
#answers button { font-weight: 650; }
:focus-visible { outline: 3px solid #1558d6; outline-offset: 2px; }
input { flex: 1; min-width: 14rem; min-height: 2.75rem; font: inherit; padding: 0 .75rem; border: 1px solid #767c86; border-radius: .5rem; }
.end { margin-left: auto; }
</style></head><body>
<header>
  <h1 id="title" aria-live="polite"></h1>
  <div class="row" role="group" aria-label="Vue">${VIEWS.map((v) => `<button type="button" data-view="${v.id}">${v.label}</button>`).join('')}</div>
  <p id="state" class="end"></p>
</header>
<main tabindex="0" aria-label="Les deux pages"><h2>Gauche</h2><h2>Droite</h2><img id="left" alt="Page de gauche"><img id="right" alt="Page de droite"></main>
<footer>
  <strong id="question">Laquelle publierais-tu ?</strong>
  <div class="row" id="answers" role="group" aria-labelledby="question"><button type="button" data-choice="left">Gauche</button><button type="button" data-choice="same">Équivalentes</button><button type="button" data-choice="right">Droite</button></div>
  <input id="comment" aria-label="Pourquoi ? (facultatif)" placeholder="Pourquoi ? (facultatif)">
  <div class="row"><button type="button" id="previous">Précédent</button><button type="button" id="next">Suivant</button><button type="button" id="save">Enregistrer les réponses</button></div>
</footer>
<script>
const SERIES = ${JSON.stringify(series)}, DUELS = ${JSON.stringify(duels)};
const $ = (s) => document.querySelector(s), storage = 'vernis-duels-' + SERIES;
let answers = {}, at = 0, view = 'large';
try { answers = JSON.parse(localStorage.getItem(storage)) ?? {}; } catch {}
const keep = (change) => {
  answers[DUELS[at].id] = { ...answers[DUELS[at].id], ...change };
  try { localStorage.setItem(storage, JSON.stringify(answers)); } catch {}
  status();
};
function status() {
  const left = DUELS.filter((d) => !answers[d.id]?.choice).map((d) => d.id);
  $('#state').textContent = left.length > 0 ? 'Reste à juger : ' + left.join(', ') : 'Tout est jugé : enregistre les réponses.';
  $('#save').disabled = left.length > 0;
  document.querySelectorAll('[data-choice]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.choice === answers[DUELS[at].id]?.choice));
}
function show() {
  const { id, brief } = DUELS[at];
  $('#title').textContent = 'Duel ' + id + ' sur ' + DUELS.length + ' : ' + brief;
  for (const side of ['left', 'right']) $('#' + side).src = id + '-' + side + '-' + view + '.jpg';
  $('main').className = view.startsWith('phone') ? 'phone' : '';
  $('main').scrollTop = 0;
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('#comment').value = answers[id]?.comment ?? '';
  $('#previous').disabled = at === 0;
  $('#next').disabled = at === DUELS.length - 1;
  status();
}
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; show(); }));
document.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => keep({ choice: b.dataset.choice })));
$('#comment').addEventListener('input', () => keep({ comment: $('#comment').value.trim() }));
const go = (step) => { at += step; view = 'large'; show(); };
$('#previous').addEventListener('click', () => go(-1));
$('#next').addEventListener('click', () => go(1));
$('#save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ series: SERIES, answers }, null, 2)], { type: 'application/json' }));
  a.download = 'duels-' + SERIES + '.json';
  a.click();
});
show();
</script></body></html>
`;
}

async function main() {
  const args = process.argv.slice(2);
  const techs = option(args, '--techs', 'vernis,tailwind-audit').split(',');
  if (args[0] === '--score') {
    const files = args.slice(1, args.findIndex((a, i) => i > 0 && a.startsWith('--')));
    const judges = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
    const key = JSON.parse(readFileSync(option(args, '--key', undefined), 'utf8'));
    const { total, count, byBrief, scores } = score(judges, key, techs[0]);
    console.log(`${techs[0]}: ${total} of ${count} (1 per duel won, 0.5 per tie; ${judges.length} judge${judges.length > 1 ? 's' : ''})`);
    console.log(Object.entries(byBrief).map(([brief, n]) => `${brief} ${n}`).join(', '));
    for (const [id, { left, right }] of Object.entries(key.duels)) {
      const comments = judges.map((j) => j.answers[id].comment).filter(Boolean);
      console.log(`- ${id} ${left.name} / ${right.name}: ${scores.map((s) => ({ 1: techs[0], 0.5: 'tie', 0: techs[1] })[s[id]]).join(', ')}${comments.length > 0 ? ` (${comments.join(' / ')})` : ''}`);
    }
    return;
  }
  if (!args[0] || args[0].startsWith('--')) throw new Error('usage: rating.mjs <runsDir> | rating.mjs --score <duels.json>… --key <file>');
  const { page, key, count, alone } = await prepareRating(resolve(args[0]), techs, option(args, '--out', '.rating'));
  console.log(`${count} duels: open ${slash(page)}\nkey, not to be opened before the end: ${slash(key)}`);
  if (alone > 0) console.log(`${alone} page(s) not delivered or without an opponent: left out, to be reported`);
}

if (isMain(import.meta.url)) await main();
