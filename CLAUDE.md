# CLAUDE.md — Projet Vernis

Tu construis **Vernis**, un langage de style pour agents IA qui compile en CSS standard et vérifie des garanties sur le rendu réel.

## État

Le prototype v0 est fait : jalons J0 à J9, expériences E1 à E3, revue v0 (`R-xxx`) et audit du 21 décembre 2026 (`A-xxx`) traités. Objectif courant : fiabilité et preuves, pas de nouveau périmètre sans l'accord de l'humain. Ce qui reste à trancher est dans `docs/07-questions-ouvertes.md`.

**Gel levé** (`D-088`) : la série E2 sur des briefs nouveaux est finie, `src/` et `skill/` peuvent changer. L'étiquette `v0.1.0` reste la version mesurée. Une nouvelle série demande une nouvelle étiquette, à indiquer dans `series.mjs`, et des briefs nouveaux.

**Langage en pause** (`D-097`) : le travail porte sur `vernis audit`. Ne change ni le langage, ni le thème, ni le reset, ni la *skill* `vernis-authoring`, et ne prépare pas de série payante, sans l'accord de l'humain.

## Avant de coder

1. Lis `docs/01-principes.md` et `docs/08-guide-implementation.md`.
2. Lis ensuite seulement ce que ta tâche touche :

| Si tu touches à… | Lis |
|---|---|
| lexer, parseur, mots-clés (`src/parser/`, `src/schema/`, `src/resolve/`) | doc 02 |
| une garantie (`src/guarantees/`, `src/check/rules/`) | doc 03, doc 04 §4 |
| thème (`src/theme/`) | doc 04 §2 ; doc 05 §2 et suivants pour l'import de tokens |
| CSS produit (`src/compile/`) | doc 04 §3 |
| navigateur, rapport, CLI, configuration, `--fix` (`src/check/`, `src/report/`, `src/cli.ts`, `src/fix/`) | doc 04 §4 à §7 |
| mode intégration, `policy`, `target` | doc 05 |
| *skills* (`src/skill/`) | doc 06 §9 |
| expériences (`experiments/`) | doc 06 §8, `experiments/README.md` |
| une décision passée | l'index en tête de `docs/decisions.md`, puis l'entrée seule |

3. **La spécification fait foi.** En cas de conflit : `01-principes` > docs `02` à `05` (spécification) > `06` (plan) > `08` (guide) > `00` (historique).
4. Si une décision n'y figure pas, suis `docs/08` §7 : option la plus simple qui respecte `01-principes.md`, **mise à jour de la spécification** et entrée `D-xxx` dans `docs/decisions.md` (date, décision, raison, docs touchés), avec sa ligne dans l'index.

## Règles

- TypeScript strict, ESM, Node 22+. Pas de framework applicatif. Toute nouvelle dépendance est une décision à consigner.
- **Langue** : code, identifiants, messages d'erreur, sortie CLI et *skill* en anglais ; documentation en français.
- `src/schema/` est la **source unique** des mots-clés (signatures **par contexte**) et des codes de diagnostic : le parseur, la documentation et la *skill* en dérivent. Ne duplique jamais une signature ni un code.
- Chaque diagnostic suit le format du doc 04 §5 : un code `VRNxxx` du catalogue, une position source, une mesure si elle s'applique, et une correction applicable (modification de texte) quand c'est possible.
- Les étapes du pipeline sont des fonctions pures qui renvoient des diagnostics ; elles ne lancent pas d'exception pour une erreur de l'utilisateur.
- La sortie CSS est **déterministe** (ordre de la source, LF, chemins en `/`, pas d'horodatage, Lightning CSS figé) et sans dépendance d'exécution.
- Une tâche n'est terminée que si la checklist du doc 08 §6 est remplie : critères « terminé quand » couverts par des tests verts, `typecheck` vert, décisions consignées.
- Un commit par sujet, avec un message clair (`fix: …`, `feat: …`, `docs: …`).
- N'implémente pas les fonctionnalités marquées v1 sans l'accord de l'humain ; note les idées dans `docs/07-questions-ouvertes.md`.
- Ne modifie pas la spécification sans le consigner dans `docs/decisions.md`.
- Les expériences E2 et E3 consomment de l'API : prépare-les, puis **demande l'accord de l'humain** avant de les lancer.

## Commandes

```bash
npm install
npx playwright install chromium
npm run typecheck            # tsc --noEmit
npm run test:unit            # sans navigateur, rapide
npm run test:render          # avec Chromium
npm test                     # tout
npm run build                # compile le CLI dans dist/
npm run skill                # régénère les deux skills (skill/*/SKILL.md)
node scripts/determinism.mjs # après build : sortie identique aux instantanés
node dist/cli.js check --config examples/landing/vernis.config.json --format json
node dist/cli.js check --config examples/ds-integration/vernis.config.json --format json
node dist/cli.js check --fix # applique les corrections sûres (--fix-html : aussi dans les pages)
```

## Environnement

Le développement se fait aussi sous Windows : accepte les CRLF en entrée, écris en LF, n'écris jamais de `\` dans la map ou le rapport, et ne suppose pas un shell POSIX dans les scripts npm (pas de `rm -rf` : préfère de petits scripts Node).

## Boucle de travail sur les exemples

Écris le `.vrn`, lance `vernis check --format json --fix`, traite tous les diagnostics restants, recommence jusqu'au vert, puis regarde les captures (`--screenshots`).

C'est exactement la boucle que Vernis doit rendre fluide pour tous les agents. Si elle est pénible pour toi (message obscur, correction inapplicable, diagnostic mal localisé), c'est un défaut de Vernis : note-le dans `docs/decisions.md` et corrige l'outil.
