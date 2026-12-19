# CLAUDE.md — Projet Vernis

Tu construis **Vernis**, un langage de style pour agents IA qui compile en CSS standard et vérifie des garanties sur le rendu réel.

## Avant de coder

1. Lis `README.md`, puis `docs/00` à `docs/08`, dans l'ordre, puis `docs/decisions.md`.
2. **La spécification fait foi.** En cas de conflit : `01-principes` > docs `02` à `05` (spécification) > `06` (plan) > `08` (guide) > `00` (historique).
3. Si une décision n'y figure pas, suis `docs/08` §7 : option la plus simple qui respecte `01-principes.md`, **mise à jour de la spécification** et entrée `D-xxx` dans `docs/decisions.md` (date, décision, raison, docs touchés).
4. Objectif courant : le **prototype v0** de `docs/06-prototype-v0.md`. Avance jalon par jalon, dans l'ordre (**J0** → J9). Le dépôt n'est pas encore initialisé : J0 commence par `git init`.

## Règles

- TypeScript strict, ESM, Node 22+. Pas de framework applicatif. Toute nouvelle dépendance est une décision à consigner.
- **Langue** : code, identifiants, messages d'erreur, sortie CLI et *skill* en anglais ; documentation en français.
- `src/schema/` est la **source unique** des mots-clés (signatures **par contexte**) et des codes de diagnostic : le parseur, la documentation et la *skill* en dérivent. Ne duplique jamais une signature ni un code.
- Chaque diagnostic suit le format du doc 04 §5 : un code `VRNxxx` du catalogue, une position source, une mesure si elle s'applique, et une correction applicable (modification de texte) quand c'est possible.
- Les étapes du pipeline sont des fonctions pures qui renvoient des diagnostics ; elles ne lancent pas d'exception pour une erreur de l'utilisateur.
- La sortie CSS est **déterministe** (ordre de la source, LF, chemins en `/`, pas d'horodatage, Lightning CSS figé) et sans dépendance d'exécution.
- Un jalon n'est terminé que si la checklist du doc 08 §6 est remplie : critères « terminé quand » couverts par des tests verts, `typecheck` vert, décisions consignées.
- Un commit par jalon, avec un message clair (`J3: compile AST to CSS with source map`).
- N'implémente pas les fonctionnalités marquées v1 ; note les idées dans `docs/07-questions-ouvertes.md`.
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
npm run skill                # régénère skill/vernis-authoring/SKILL.md
node dist/cli.js check --config examples/landing/vernis.config.json --format json
node dist/cli.js check --config examples/ds-integration/vernis.config.json --format json
```

Les exemples n'existent qu'à partir de J3 (`landing`) et J7 (`ds-integration`).

## Environnement

Le développement se fait aussi sous Windows : accepte les CRLF en entrée, écris en LF, n'écris jamais de `\` dans la map ou le rapport, et ne suppose pas un shell POSIX dans les scripts npm (pas de `rm -rf` : préfère de petits scripts Node).

## Boucle de travail sur les exemples

Écris le `.vrn`, lance `vernis check --format json`, applique la première correction proposée, recommence jusqu'au vert.

C'est exactement la boucle que Vernis doit rendre fluide pour tous les agents. Si elle est pénible pour toi (message obscur, correction inapplicable, diagnostic mal localisé), c'est un défaut de Vernis : note-le dans `docs/decisions.md` et corrige l'outil.
