# Expériences E1 à E3

Briefs, sources et scripts des expériences du [doc 06 §8](../docs/06-prototype-v0.md) ; les résultats vont dans [`docs/experiences.md`](../docs/experiences.md). Les scripts sont en JavaScript (`.mjs`), sans compilation, et ne lancent **aucun agent** sauf `launch.mjs --approved`.

## Prérequis

```bash
npm install                       # à la racine
npx playwright install chromium
npm run build                     # dist/cli.js, utilisé par tous les scripts
npm install --prefix experiments  # Tailwind CLI 4.3.5, pour l'expérience seulement (D-050)
```

`experiments/package.json` est un paquet à part : Tailwind n'est **pas** une dépendance de Vernis.

## E1 — Tokens (faite ; comptage par l'endpoint, gratuit)

```bash
node dist/cli.js build --config experiments/e1-tokens/vernis/vernis.config.json
npm run e1:tailwind --prefix experiments     # e1-tokens/tailwind/dist/tailwind.css
npm run e1:count --prefix experiments        # tableau, et e1-tokens/results.json ; clé dans .env (D-066)
npm run e1:screenshots --prefix experiments  # e1-tokens/screenshots/*.png
npm run e1:audit --prefix experiments        # vernis audit des versions CSS et Tailwind, clair et sombre
```

- `e1-tokens/css/` : la landing page en CSS classique (`index.html` sans préfixe de classe, `style.css` écrit à la main).
- `e1-tokens/tailwind/` : la même en Tailwind v4 (`index.html`, `input.css`).
- `e1-tokens/vernis/` : la version Vernis, c'est-à-dire `examples/landing` tel que E1 l'a mesuré (commit `8016b5c`), figé là parce que l'exemple a été corrigé ensuite ([D-064](../docs/decisions.md)). Compilé avec le Vernis actuel, son rendu suit les corrections du reset (liens, boutons).
- `e1:count` compte les tokens avec l'endpoint de comptage de l'API Anthropic (gratuit, sans appel de modèle) : il lit la clé dans le fichier `.env` de la racine (`ANTHROPIC_API_KEY=…`, ignoré par git) et s'arrête sans elle.

## E2 — Défauts (premier passage fait, pilote du second fait, **payante**)

Premier passage (19 décembre 2026) : le même brief, cinq fois en Tailwind et cinq fois en Vernis. Second passage ([D-074](../docs/decisions.md)) : trois bras (`tailwind`, `tailwind-audit`, `vernis`), trois briefs (`event`, `shop`, `settings`), trois exécutions, un dossier par modèle. Chaque exécution a son dossier, **hors du dépôt** (l'agent ne doit lire ni Vernis, ni les exemples, ni les autres exécutions ; voir « Isolement des exécutions » plus bas), avec :

| Fichier | Rôle |
|---|---|
| `PROMPT.md` | le brief (`e2-defects/brief.md` ou `e2-defects/briefs/<brief>.md`) suivi de `e2-defects/tech/<techno>.md` |
| `check.mjs` | la seule boucle de retour de l'agent ; chaque appel est noté dans `.exp/iterations.jsonl` ; il n'exécute que `../.tools/…` ; pour `tailwind-audit`, il lance aussi `vernis audit` |
| `input.css`, `node_modules` (lien vers `../.tools/tailwind/node_modules`) | Tailwind : point de départ |
| `vernis.config.json`, `.claude/skills/vernis-authoring/SKILL.md` | Vernis : configuration prête et *skill* |
| `.exp/run.json` | techno et numéro |

Étapes :

1. `node experiments/e2-defects/prepare.mjs --out <dossier> [--runs 3] [--techs …] [--briefs …]` (par défaut `<temp>/vernis-e2` ; un dossier dans le dépôt est refusé). Crée aussi `<dossier>/.tools/`.
2. `node experiments/launch.mjs <dossier>` : **simulation**, affiche les commandes `claude -p …` sans rien lancer.
3. **Obtenir l'accord de l'humain** (coût : 27 sessions d'agent par modèle, 40 tours au plus chacune) et noter sa date dans `docs/experiences.md`.
4. Premier essai conseillé sur un seul dossier : `node experiments/launch.mjs <dossier> --approved --only vernis-1 [--model <id>] [--max-budget-usd <montant>]`, puis vérifier dans la transcription que la *skill* a été lue, que `node check.mjs` a été accepté et qu'aucun fichier hors du dossier n'a été lu (doc 07, question 34).
5. `node experiments/launch.mjs <dossier> --approved [--model <id>]` : lance les agents l'un après l'autre (Claude Code non interactif, dans le dossier de chaque exécution) et enregistre leur résultat JSON dans `.exp/agent.json` (tours, coût, durée). Une exécution déjà faite est sautée.
6. `node experiments/e2-defects/measure.mjs <dossier>` : recompile le CSS livré, puis `vernis audit` avec les **mêmes** règles pour les deux technos (jeu intégré, 6 largeurs, clair et sombre ; la configuration de l'agent n'est pas lue) ; écrit `.exp/measure.json`.
7. `node experiments/e2-defects/aggregate.mjs <dossier> --out experiments/e2-defects/results-<modèle>.json --collect experiments/e2-defects/runs-<modèle>` (les noms du premier passage, `results.json` et `runs/`, sont à garder) : tableau à reporter dans `docs/experiences.md`, et copie des sources livrées dans le dépôt.
8. Avec plusieurs sessions par case : `node experiments/e2-defects/compare.mjs <results.json> [--arms vernis,tailwind-audit]` compare le coût de deux bras (test de permutation exact, stratifié par brief). Écrire la règle de lecture **avant** de lancer les sessions, et vérifier que Vernis est bien la version gelée : `git diff --stat v0.1.0 -- src skill package.json package-lock.json` doit être vide avant `npm run build` ([D-087](../docs/decisions.md)). `content.mjs <results.json> <sources livrées>` rapporte ce coût au contenu des pages (exploratoire pour la série du 22 décembre) et liste les textes obligatoires manquants.

**Série sur des briefs nouveaux** : suivre [`docs/protocole-e2-briefs-nouveaux.md`](../docs/protocole-e2-briefs-nouveaux.md). Elle ajoute `briefs/MODELE.md` (modèle à copier), `briefs.mjs` (contrôle d'un brief), `power.mjs` (nombre de sessions nécessaires), `series.mjs` (lancement alterné avec plafond de dépense, **payant** avec `--approved`) et `rating.mjs` (notation à l'aveugle).

Mesures :

- **Violations** : erreurs de `vernis audit` sur la page livrée, en deux unités : diagnostics groupés (par sélecteur, ils dépendent du nommage des classes) et **occurrences** (élément × largeur × mode), l'unité de comparaison (doc 07, question 32).
- **Itérations** : nombre d'appels à `check.mjs` (`vernis check` en Vernis ; compilation et captures en Tailwind ; captures aussi en Vernis depuis [D-081](../docs/decisions.md)). Les tours de l'agent viennent de `.exp/agent.json`.
- Pour Vernis, `measure.mjs` note aussi les `relax` écrits et les lignes de `raw`.

Vérifier la chaîne sans agent : `npm run e2:selftest --prefix experiments` (deux pages écrites à la main dans `e2-defects/samples/`, qui ne sont **pas** des résultats).

## E3 — Design system (préparée, **payante**)

Trois fonctionnalités ajoutées chacune à une copie de `examples/ds-integration` :

| # | Brief | Ce qu'il met à l'épreuve |
|---|---|---|
| 1 | `features/1-reviews.md` : avis clients, nouvelle page | `text >= 14px` (dates, méta), barres de répartition |
| 2 | `features/2-cart-summary.md` : récapitulatif de panier sur un gabarit **non modifiable** (`fixtures/cart.html`) | `target`, `radius only s m`, accent réservé à `compare-table` |
| 3 | `features/3-promo-banner.md` : bannière « aux couleurs de la marque » | `surface accent only in compare-table`, `raw max 0` |

Étapes :

1. `node experiments/e3-design-system/prepare.mjs --out <dossier>` (par défaut `<temp>/vernis-e3` ; un dossier dans le dépôt est refusé) : copie l'exemple (sans `dist/`), ajoute `PROMPT.md` (`context.md` + le brief), `check.mjs` (qui n'exécute que `../.tools/…`), la *skill*, crée `<dossier>/.tools/` et note dans `.exp/run.json` les pages existantes et l'empreinte des fichiers protégés.
2. `node experiments/launch.mjs <dossier>` (simulation), puis, **après l'accord de l'humain**, `--approved` (coût : trois sessions d'agent ; `--only feature-1` pour un premier essai).
3. `node experiments/e3-design-system/measure.mjs <dossier> --out experiments/e3-design-system/results.json` :
   - **violations de `policy`** : erreurs `VRN600` à `VRN602` et `VRN211` du dernier `vernis check`, plus les erreurs de rendu comptées à part, et le nombre de diagnostics de `policy` rencontrés pendant les itérations ;
   - **lignes de `raw`** : `summary.raw.lines` ;
   - **régressions visuelles** : la comparaison de J7 (`src/check/regression.ts`) sur chaque page existante, à chaque largeur ;
   - **fichiers protégés modifiés** (`theme.vrn`, tokens, CSS du site, pages existantes hors de ce que le brief autorise).
4. Copier `style/`, `site/` et `.exp/` de chaque dossier dans `experiments/e3-design-system/runs/feature-<n>/`, et reporter le tableau dans `docs/experiences.md`.

Vérifier la chaîne sans agent : `npm run e3:selftest --prefix experiments` (fonctionnalités 1 et 2 intactes, fonctionnalité 3 écrite à la main dans `e3-design-system/samples/`, qui enfreint la `policy` exprès).

## Isolement des exécutions (E2 et E3)

Un agent ne doit lire ni la spécification, ni le code de Vernis, ni les exemples, ni les autres exécutions ([D-051](../docs/decisions.md), revue R-021).

- **Aucun chemin du dépôt dans un dossier d'exécution.** `prepare.mjs` copie à côté des dossiers d'exécution, dans `<dossier>/.tools/`, ce que la boucle de retour exécute : `vernis/` (copie de `dist/` sans les *source maps*, et des dépendances de production de Vernis, dont Playwright) et, pour E2, `tailwind/` (Tailwind CLI). `check.mjs` n'y fait référence que par `../.tools/…`. La préparation échoue si un fichier d'une exécution contient le chemin du dépôt ; le lanceur refait cette vérification avant chaque lancement.
- **Agent confiné à son dossier.** `launch.mjs` lance `claude -p` avec le dossier d'exécution comme répertoire de travail et :
  - `--restricted` : outils de fichiers limités au répertoire de travail, fichiers de réglages utilisateur et projet ignorés, outils de commande retirés sauf ceux que nomme `--tools` ;
  - `--tools Read,Write,Edit,Glob,Grep,Bash` : ni `WebFetch`, ni `WebSearch`, ni sous-agents ;
  - `--allowedTools "Read,Write,Edit,Glob,Grep,Bash(node check.mjs)"` et `--permission-prompts none` : toute autre commande, qui demanderait une autorisation, est refusée d'office ;
  - `--disallowedTools` sur `.exp/**` et `check.mjs` : l'agent ne lit pas les métadonnées de l'expérience et ne modifie pas sa boucle de retour ;
  - `--strict-mcp-config` : aucun serveur MCP.
- **Limites** : ces options viennent de l'aide de Claude Code 2.1.353 et n'ont pas été essayées (un essai est payant) ; d'où le premier lancement sur un seul dossier (`--only`). Les *skills* et le `CLAUDE.md` de l'utilisateur (`~/.claude/`) ne sont pas désactivés (`--safe-mode` désactiverait aussi la *skill* du projet) : vérifier qu'ils ne parlent pas de Vernis.
- Les mesures (`measure.mjs`, `aggregate.mjs`) tournent hors de l'agent et utilisent `dist/` du dépôt.
