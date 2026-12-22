// E2: blind rating of the delivered pages by a human. Launches no agent, costs nothing.
// 1. node experiments/e2-defects/rating.mjs <runsDir> [--techs vernis,tailwind-audit]
//      writes <runsDir>/.rating/index.html (open it in a browser: screenshots in random order, without
//      the technology) and <runsDir>/.rating-key.json (what each number is: not to be opened before the end).
// 2. node experiments/e2-defects/rating.mjs --score <notes.json>… --key <runsDir>/.rating-key.json
//      compares the arms. Several files: one per rater, averaged per page.
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { isMain, option, RUN_DIR, runFolders, slash } from '../lib.mjs';
import { permutationTest } from './compare.mjs';

/** Rated from 1 to 5. The three count equally in the score of a page. */
export const CRITERIA = {
  look: ['Aspect général', 'La publierais-tu telle quelle ? 1 : non, à refaire ; 3 : oui, après retouches ; 5 : oui, telle quelle.'],
  alignment: ['Alignements et espacements', '1 : désordonné ; 5 : tout est aligné et respire.'],
  content: ['Lecture et contenu', '1 : confus, avec des vides ; 5 : complet, clair et hiérarchisé.'],
};

const VIEWS = [
  { id: 'large', label: 'Grand écran', width: 1440, scheme: 'light', scale: 1 },
  { id: 'phone', label: 'Téléphone', width: 375, scheme: 'light', scale: 2 },
  { id: 'dark', label: 'Mode sombre', width: 1440, scheme: 'dark', scale: 1 },
  { id: 'phone-dark', label: 'Téléphone, sombre', width: 375, scheme: 'dark', scale: 2 },
];

const shuffled = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** Takes the screenshots under anonymous names and writes the rating page and its key. */
export async function prepareRating(runsDir, techs) {
  const keyFile = join(runsDir, '.rating-key.json');
  // A new order would make the notes already given meaningless.
  if (existsSync(keyFile)) throw new Error(`${slash(keyFile)} exists: this series already has a rating page`);
  const runs = runFolders(runsDir).map((name) => ({ name, ...JSON.parse(readFileSync(join(runsDir, name, RUN_DIR, 'run.json'), 'utf8')) })).filter((r) => techs.includes(r.tech) && existsSync(join(runsDir, r.name, 'index.html')));
  if (runs.length === 0) throw new Error(`no delivered page in ${slash(runsDir)}`);
  // The pages of a brief follow each other: they are easier to compare.
  const ordered = shuffled([...new Set(runs.map((r) => r.brief))]).flatMap((brief) => shuffled(runs.filter((r) => r.brief === brief)));
  const pages = ordered.map((run, i) => ({ id: String(i + 1).padStart(2, '0'), run }));
  const series = randomInt(2 ** 32).toString(16);
  const out = join(runsDir, '.rating');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const queue = pages.flatMap((page) => VIEWS.map((view) => ({ page, view })));
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const { page, view } = job;
          const context = await browser.newContext({ viewport: { width: view.width, height: 900 }, colorScheme: view.scheme, deviceScaleFactor: view.scale, reducedMotion: 'reduce' });
          const tab = await context.newPage();
          await tab.goto(pathToFileURL(join(runsDir, page.run.name, 'index.html')).href);
          await tab.screenshot({ path: join(out, `${page.id}-${view.id}.jpg`), type: 'jpeg', quality: 82, fullPage: true });
          await context.close();
        }
      }),
    );
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, 'index.html'), html(series, pages.map(({ id, run }) => ({ id, brief: run.brief }))));
  writeFileSync(keyFile, `${JSON.stringify({ series, pages: Object.fromEntries(pages.map(({ id, run }) => [id, { name: run.name, brief: run.brief, tech: run.tech }])) }, null, 2)}\n`);
  return { page: join(out, 'index.html'), key: keyFile, count: pages.length };
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Mean notes of each arm, with the test of compare.mjs. `raters`: the exported files. */
export function score(raters, key, [a, b]) {
  for (const rater of raters) {
    if (rater.series !== key.series) throw new Error('these notes belong to another rating page');
    const left = Object.keys(key.pages).filter((id) => Object.keys(CRITERIA).some((c) => !(rater.notes[id]?.[c] >= 1)));
    if (left.length > 0) throw new Error(`pages not rated: ${left.join(', ')}`);
  }
  const pages = Object.entries(key.pages).map(([id, page]) => {
    const notes = Object.fromEntries(Object.keys(CRITERIA).map((c) => [c, mean(raters.map((r) => r.notes[id][c]))]));
    return { id, ...page, notes: { ...notes, score: mean(Object.values(notes)) }, comments: raters.map((r) => r.notes[id].comment).filter(Boolean) };
  });
  const briefs = [...new Set(pages.map((p) => p.brief))].sort();
  const rows = ['score', ...Object.keys(CRITERIA)].map((criterion) => {
    const of = (brief, tech) => pages.filter((p) => p.brief === brief && p.tech === tech).map((p) => p.notes[criterion]);
    const strata = briefs.map((brief) => [of(brief, a), of(brief, b)]);
    const [x, y] = [0, 1].map((arm) => mean(strata.map((s) => mean(s[arm]))));
    return { criterion, [a]: x, [b]: y, difference: x - y, p: permutationTest(strata).p };
  });
  return { pages, rows };
}

function html(series, pages) {
  const criteria = Object.entries(CRITERIA).map(([id, [title, help]]) => `
      <fieldset><legend>${title}</legend><p>${help}</p>
        <div class="scale">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${id}" value="${n}">${n}</label>`).join('')}</div>
      </fieldset>`).join('');
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Notation à l'aveugle</title>
<style>
:root { color-scheme: light; font: 16px/1.45 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr) 23rem; height: 100vh; background: #d7d9dd; color: #17191c; }
#shot { overflow: auto; padding: 1rem; text-align: center; }
#shot img { max-width: 100%; box-shadow: 0 1px 8px #0004; }
#shot.phone img { width: 24rem; }
aside { overflow: auto; background: #fff; padding: 1.25rem; border-left: 1px solid #aeb2b9; }
h1 { font-size: 1.25rem; margin: 0; } p { margin: .25rem 0 .5rem; color: #4a4f57; font-size: .875rem; }
fieldset { border: 0; padding: 0; margin: 1.25rem 0 0; } legend { font-weight: 650; padding: 0; }
.scale, .row { display: flex; gap: .5rem; flex-wrap: wrap; }
.scale label, button { min-height: 2.75rem; min-width: 2.75rem; display: inline-flex; align-items: center; justify-content: center; gap: .25rem; padding: 0 .75rem; border: 1px solid #767c86; border-radius: .5rem; background: #fff; color: inherit; font: inherit; cursor: pointer; }
.scale label:has(:checked), button[aria-pressed="true"] { background: #17191c; color: #fff; }
.scale input { accent-color: #fff; margin: 0; }
button:disabled { opacity: .45; cursor: default; }
:focus-visible, label:has(:focus-visible) { outline: 3px solid #1558d6; outline-offset: 2px; }
textarea { width: 100%; min-height: 5rem; font: inherit; padding: .5rem; border: 1px solid #767c86; border-radius: .5rem; }
.views { margin: .75rem 0 0; } .nav { margin-top: 1.25rem; }
@media (max-width: 60rem) { body { display: block; height: auto; } aside { border: 0; } }
</style></head><body>
<main id="shot" tabindex="0" aria-label="Capture de la page"><img alt=""></main>
<aside>
  <h1 id="title" aria-live="polite"></h1>
  <p id="state"></p>
  <div class="row views" role="group" aria-label="Vue">${VIEWS.map((v) => `<button type="button" data-view="${v.id}">${v.label}</button>`).join('')}</div>
  <form id="form">${criteria}
    <fieldset><legend><label for="comment">Défauts visibles (facultatif)</label></legend><p>Exemple : bouton mal aligné, image vide, texte coupé.</p><textarea id="comment" name="comment"></textarea></fieldset>
  </form>
  <div class="row nav"><button type="button" id="previous">Précédente</button><button type="button" id="next">Suivante</button><button type="button" id="save">Enregistrer les notes</button></div>
  <p id="hint"></p>
</aside>
<script>
const SERIES = ${JSON.stringify(series)}, PAGES = ${JSON.stringify(pages)}, CRITERIA = ${JSON.stringify(Object.keys(CRITERIA))};
const $ = (s) => document.querySelector(s), form = $('#form'), storage = 'vernis-rating-' + SERIES;
let notes = {}, at = 0, view = 'large';
try { notes = JSON.parse(localStorage.getItem(storage)) ?? {}; } catch {}
const done = (id) => CRITERIA.every((c) => notes[id]?.[c]);
function status() {
  const rated = PAGES.filter((p) => done(p.id)).length;
  $('#state').textContent = 'Page du brief « ' + PAGES[at].brief + ' ». ' + rated + ' sur ' + PAGES.length + ' notées.';
  $('#save').disabled = rated < PAGES.length;
  $('#hint').textContent = rated < PAGES.length ? 'Reste à noter : ' + PAGES.filter((p) => !done(p.id)).map((p) => p.id).join(', ') + '.' : 'Tout est noté : enregistre le fichier.';
}
function show() {
  const { id } = PAGES[at];
  $('#title').textContent = 'Page ' + id;
  $('#shot img').src = id + '-' + view + '.jpg';
  $('#shot img').alt = 'Page ' + id;
  $('#shot').className = view.startsWith('phone') ? 'phone' : '';
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
  form.reset();
  for (const c of CRITERIA) if (notes[id]?.[c]) form.elements[c].value = notes[id][c];
  form.elements.comment.value = notes[id]?.comment ?? '';
  $('#previous').disabled = at === 0;
  $('#next').disabled = at === PAGES.length - 1;
  status();
}
form.addEventListener('input', () => {
  const note = { comment: form.elements.comment.value.trim() };
  for (const c of CRITERIA) if (form.elements[c].value) note[c] = Number(form.elements[c].value);
  notes[PAGES[at].id] = note;
  try { localStorage.setItem(storage, JSON.stringify(notes)); } catch {}
  status();
});
form.addEventListener('submit', (e) => e.preventDefault());
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; show(); $('#shot').scrollTop = 0; }));
const go = (step) => { at += step; view = 'large'; show(); $('#shot').scrollTop = 0; };
$('#previous').addEventListener('click', () => go(-1));
$('#next').addEventListener('click', () => go(1));
$('#save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ series: SERIES, notes }, null, 2)], { type: 'application/json' }));
  a.download = 'notes-' + SERIES + '.json';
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
    const key = JSON.parse(readFileSync(option(args, '--key', undefined), 'utf8'));
    const { pages, rows } = score(files.map((f) => JSON.parse(readFileSync(f, 'utf8'))), key, techs);
    console.log(`| Note (1 to 5) | ${techs.join(' | ')} | difference | p |\n|---|---:|---:|---:|---:|`);
    for (const r of rows) console.log(`| ${r.criterion} | ${r[techs[0]].toFixed(2)} | ${r[techs[1]].toFixed(2)} | ${r.difference.toFixed(2)} | ${r.p.toFixed(4)} |`);
    console.log('');
    for (const p of pages) console.log(`- ${p.id} ${p.name}: ${p.notes.score.toFixed(1)}${p.comments.length > 0 ? ` (${p.comments.join(' / ')})` : ''}`);
    return;
  }
  if (!args[0] || args[0].startsWith('--')) throw new Error('usage: rating.mjs <runsDir> | rating.mjs --score <notes.json>… --key <file>');
  const { page, key, count } = await prepareRating(resolve(args[0]), techs);
  console.log(`${count} pages to rate: open ${slash(page)}\nkey, not to be opened before the end: ${slash(key)}`);
}

if (isMain(import.meta.url)) await main();
