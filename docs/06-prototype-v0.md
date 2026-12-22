# 06 — Prototype v0

## 1. Ce que le prototype doit prouver

| Hypothèse | Mesure |
|---|---|
| **H1 — Économie** : pour un même rendu, l'agent écrit nettement moins de tokens qu'en CSS ou en Tailwind | expérience E1 |
| **H2 — Fiabilité** : les garanties attrapent les défauts habituels (mobile, contraste, zones tactiles) avant que l'humain ne les voie | expérience E2 |
| **H3 — Intégration** : on peut ajouter une fonctionnalité à un design system existant sans le casser ni s'en écarter | expérience E3 |

## 2. Périmètre

**Dans la v0**

- Parseur complet de la grammaire (doc 02 §11), avec des erreurs de syntaxe localisées ; `when` et `explore` sont reconnus et refusés (`VRN105`).
- Générateur de thème (doc 04 §2).
- Vocabulaire v0 : `stack`, `row`, `grid`, `switch`, `center`, `pad`, `surface`, `radius`, `border`, `width`, `min`, `max`, `ratio`, `text`, `measure`, `truncate`, `interactive`, `lift`, `part`, `variant`, `state`, `raw`, `page`, `target`, `use`.
- `defaults`, `policy`, `ensures`, `relax`.
- Garanties v0 (doc 03) : `contrast`, `fits`, `tap`, `text >=`, `only-theme-values`, `reduced-motion`, `css-budget`, `known-classes`, `focus-visible` (statique).
- Import `dtcg` et `css-vars`, avec `map`.
- CLI : `init`, `build`, `check`, `audit`, sortie texte et JSON, captures (`--screenshots`).
- `vernis.map.json`, catalogue de diagnostics et suggestions de correction.
- *Skill* d'écriture pour agents, générée depuis le schéma.
- Deux exemples complets et trois expériences.

**Hors v0** : `explore`, `when`, `watch`, garanties v1, import Tailwind et Style Dictionary, modes clair/sombre en intégration, extension d'éditeur (LSP), réécriture en Rust.

## 3. Stack technique

| Besoin | Choix | Raison |
|---|---|---|
| Langage | TypeScript strict, ESM, Node 22+ | même écosystème que Playwright, itération rapide |
| Parseur | descente récursive écrite à la main | meilleurs messages d'erreur, reprise après erreur |
| Couleurs | `culori` | OKLCH, contraste WCAG, retour dans le gamut sRGB |
| Post-traitement CSS | `lightningcss` (version exacte figée) | validation et transpilation des blocs `raw`, minification, rapidité |
| Navigateur | `playwright` (Chromium) | rendu réel, contextes parallèles, captures |
| Accessibilité | `axe-core` | mesure de contraste fiable et éprouvée ; appelé directement dans la page ([D-070](decisions.md)) |
| Fichiers | `fast-glob` | sélection des pages |
| Serveur de pages | module `node:http` | servir les pages-fichiers sans dépendance |
| Compression | module `node:zlib` | mesure de `css-budget` |
| CLI | `cac` | léger |
| Tests | `vitest` | rapide, snapshots |

Le CSS produit ne dépend d'aucune bibliothèque. Toute dépendance supplémentaire est une décision à consigner.

### Scripts npm

| Script | Rôle |
|---|---|
| `npm run build` | compile le CLI dans `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:unit` | tests sans navigateur (parseur, thème, compilation, garanties statiques, rapport) |
| `npm run test:render` | tests qui lancent Chromium (vérificateur, boucle fermée, intégration) |
| `npm test` | les deux |
| `npm run skill` | régénère les deux *skills* (`skill/*/SKILL.md`) depuis le schéma |

## 4. Organisation du dépôt

Organisation réelle, qui remplace le découpage prévu (`src/checks/static`, `src/checks/render`, `src/verify/`, `tests/snapshots/`) : les garanties statiques vivent avec la résolution des garanties, et la vérification de rendu forme un seul module ([D-067](decisions.md)).

```text
vernis/
├── CLAUDE.md
├── README.md
├── docs/                    # cette spécification, decisions.md, experiences.md
├── src/
│   ├── schema/              # mots-clés par contexte et catalogue des diagnostics (source unique)
│   ├── parser/              # lexer, parseur, AST, erreurs de syntaxe
│   ├── resolve/             # use, theme from, policy, defaults, valeurs effectives des garanties
│   ├── theme/               # générateur et import de thèmes
│   ├── compile/             # programme résolu → CSS (émission par mot-clé dans emit.ts), vernis.map.json
│   ├── guarantees/          # valeurs effectives, garanties statiques (only-theme-values, reduced-motion, budget, focus-visible, politiques)
│   ├── check/               # check.ts orchestre ; visit.ts (navigateur), probe.ts (sonde injectée), program.ts, rules/ (une règle par fichier), group.ts, fixes.ts ; serveur, audit, régression
│   ├── fix/                 # application des corrections (modifications de texte), boucle de check --fix
│   ├── report/              # formats texte et JSON
│   ├── skill/               # génération de la skill depuis le schéma
│   ├── util/                # texte, sélecteurs, fichiers, point d'entrée, PNG
│   ├── build.ts             # pipeline statique (build)
│   ├── config.ts
│   └── cli.ts
├── skill/                   # vernis-authoring et vernis-integration, générées depuis src/schema
├── examples/
│   ├── landing/             # mode création
│   └── ds-integration/      # mode intégration (tokens DTCG + CSS existant)
├── fixtures/                # cas pilotés par les données (§6)
├── experiments/             # briefs, sources et scripts des expériences (§8)
├── scripts/                 # déterminisme entre OS, mesure de la skill
└── tests/
    ├── unit/                # sans navigateur ; instantanés dans unit/__snapshots__/
    └── render/              # avec Chromium
```

## 5. Jalons

Chaque jalon se termine par des tests verts, une mise à jour de `docs/decisions.md` si des choix ont été faits, et **un commit**. La définition de « terminé » est détaillée au doc 08 §6.

| # | Jalon | Terminé quand |
|---|---|---|
| J0 | Amorçage | `git init` ; `package.json` (scripts du §3), `tsconfig.json` strict, `vitest`, `.gitattributes` (`* text=auto eol=lf`), `.gitignore` ; un test trivial vert ; `npm run typecheck` vert |
| J1 | Schéma, lexer, parseur, AST | tous les exemples des docs 02, 03 et 05 sont analysés sans erreur (sauf l'exemple `explore` du doc 02 §8, qui doit produire `VRN105`) ; 15 fichiers invalides (§6.2) produisent le code attendu, avec ligne et colonne |
| J2 | Générateur de thème | test **exhaustif** : 12 teintes (0, 30 … 330) × 5 `mood` × 2 modes × `AA` et `AAA` = 240 thèmes ; pour chacun, la matrice du doc 04 §2.3 atteint la cible |
| J3 | Compilation en CSS | `examples/landing/style/main.vrn` créé (à partir du doc 02 §10, complété : tarifs, FAQ, pied de page) ; snapshots stables pour lui et pour les exemples des docs 02 et 05 ; même entrée, même sortie à l'octet près (deux compilations comparées) ; `vernis.map.json` présent |
| J4 | Garanties statiques et politiques | une fixture par règle statique et par règle de politique, détectée avec le bon code et la bonne position ; les exemples passent |
| J5 | Vérificateur de rendu | pages HTML de `examples/landing` écrites ; les fixtures défectueuses (débordement à 320 px, texte peu contrasté en sombre, bouton de 30 px, texte de 9 px, classe `v-*` inconnue) sont toutes détectées ; les exemples propres passent ; `--screenshots` produit les captures |
| J6 | Diagnostics et suggestions | sur chaque fixture concernée, **appliquer automatiquement la première suggestion corrige le diagnostic** (test en boucle fermée) ; sortie texte et JSON conformes au doc 04 §5 |
| J7 | Mode intégration | `examples/ds-integration` créé (§7) : import DTCG, `policy`, `target` ; **aucune régression** : captures de la page avec et sans `vernis.css` identiques pixel à pixel, une fois masqués les éléments de la fonctionnalité et ceux visés par `target` (option `mask` des captures Playwright). Les éléments masqués reçoivent, dans les deux captures, la taille mesurée avec `vernis.css`, pour que la hauteur propre de la fonctionnalité ne décale pas le reste de la page ([D-048](decisions.md)) |
| J8 | *Skill* agent | `SKILL.md` généré depuis le schéma, au format Agent Skills (en-tête YAML `name` et `description`), avec un exemple et la boucle « check puis corriger » ; budget vérifié par un test (§9) ; le fichier commité est à jour (régénération identique à l'octet près) et son exemple compile sans diagnostic ([D-049](decisions.md)) |
| J9 | Expériences | `docs/experiences.md` rempli avec les résultats de E1, E2 et E3 |

## 6. Fixtures

### 6.1 Format

Chaque cas est un dossier, ce qui permet d'écrire les tests J4 à J6 une seule fois, pilotés par les données :

```text
fixtures/<règle>/<cas>/
├── main.vrn          # source, défaut volontaire compris
├── index.html        # page (absente pour les cas purement statiques)
├── vernis.config.json   # facultatif ; sinon une configuration par défaut de test
└── expected.json     # diagnostics attendus
```

```json
{
  "exit": 1,
  "diagnostics": [ { "code": "VRN503", "source": { "line": 4, "col": 3 } } ],
  "closedLoop": true
}
```

`closedLoop: true` signifie : appliquer toutes les modifications de la première correction du premier diagnostic (dans le `.vrn` ou dans la page HTML), relancer le pipeline (`build` pour les cas de syntaxe et statiques, `check` pour les cas de rendu) ne doit plus produire ce diagnostic — même code, même élément source (composant, partie, variante ; position pour les diagnostics sans élément) — ni aucune nouvelle erreur (J6). Toute fixture dont le premier diagnostic a une correction porte `closedLoop: true` ; un test le vérifie ([D-047](decisions.md)). Les fixtures utilisent un thème fixe (`hue 250`, valeurs par défaut), pour que les seuils exprimés en crans (`text >= xs`) aient une valeur connue. Les défauts que le thème rend impossibles par construction (contraste) sont obtenus par un bloc `raw` ou par le CSS de la page.

### 6.2 Les 15 fichiers invalides de J1

Bloc non fermé (`VRN102`) · chaîne non fermée (`VRN101`) · `raw` non fermé (`VRN102`) · caractère invalide (`VRN100`) · unité inconnue `16pt` (`VRN104`) · mot-clé inconnu avec suggestion `stak` → `stack` (`VRN200`) · valeur hors échelle `pad huge` (`VRN201`) · argument requis manquant `switch gap m` (`VRN202`) · nom réservé (`VRN204`) · composant dupliqué (`VRN203`) · `part` dans une `part` (`VRN209`) · variante qui surcharge une partie inconnue (`VRN208`) · `when` (`VRN105`) · `relax` sans raison (`VRN210`) · cycle de `use` (`VRN206`).

## 7. Exemples à livrer

- **`examples/landing`** (J3, puis J5) : une landing page (hero, fonctionnalités, tarifs, FAQ, pied de page), thème généré, mode sombre automatique. Contenu : `vernis.config.json`, `style/main.vrn`, `index.html` (et éventuellement d'autres pages).
- **`examples/ds-integration`** (J7) : un petit faux site e-commerce avec son propre CSS (`site/`), ses tokens DTCG (`tokens.json`), `style/theme.vrn` (`theme from` + `policy`) et une configuration en `"mode": "integrate"`. On y ajoute une fonctionnalité « tableau comparatif de produits » écrite en Vernis (`style/compare-table.vrn`). Les pages sont des fichiers servis par le serveur local. Contenu livré : `site/site.css`, `site/index.html` (catalogue, prix stylisés par un `target`), `site/compare.html` (la fonctionnalité), `style/main.vrn` (les `use` et le `target`). Les pages lient `../dist/vernis.css` **après** le CSS du site ; le site garde volontairement trois défauts (texte de 11 px peu contrasté, logo de 30 px de haut), hors du périmètre de `check` et comptés dans `summary.outsideScope`.

## 8. Expériences de validation

Les briefs, les sources produites et les scripts de comptage vivent dans `experiments/` ; les résultats vont dans `docs/experiences.md` (gabarit fourni).

**E1 — Tokens.** La même landing page écrite en (a) CSS classique, (b) Tailwind, (c) Vernis, à rendu comparable (captures à l'appui). Comptage des tokens avec l'endpoint de comptage de l'API Anthropic si une clé est disponible (`ANTHROPIC_API_KEY`), sinon en caractères (`caractères / 3.5`, comme au §9, avec un second décompte en morceaux lexicaux comme contrôle de sensibilité). Seules les sources que l'agent écrit sont comptées (HTML, feuille de style, `.vrn`, configuration), jamais le CSS généré ; on isole aussi la part « style » (feuille de style ou `.vrn`, plus le contenu des attributs `class`). On compte aussi le coût de la *skill*, amorti sur une session. Tailwind n'est rendu que pour l'expérience, par un paquet à part (`experiments/package.json`), jamais une dépendance de Vernis ([D-050](decisions.md)).

**E2 — Défauts.** Le même brief (`experiments/e2-defects/brief.md`) confié cinq fois à un agent en Tailwind et cinq fois en Vernis, puis `vernis audit` sur les dix résultats. On compare le nombre de violations livrées et le nombre d'itérations nécessaires. Chaque exécution a lieu dans un dossier isolé, hors du dépôt, qui ne contient aucun chemin du dépôt : ce que la boucle de retour exécute (copie du CLI compilé et de ses dépendances, Tailwind) est copié à côté des dossiers d'exécution, dans `.tools/`, et le lanceur confine les outils de l'agent à son dossier (outils de fichiers limités au répertoire de travail, Bash limité à `node check.mjs`, aucun serveur MCP, [D-051](decisions.md)) ; la seule boucle de retour de l'agent est `node check.mjs` (`vernis check` en Vernis ; compilation Tailwind et captures à 375 et 1 440 px, clair et sombre, en Tailwind), et chaque appel compte pour une itération. L'audit applique aux deux technologies le **même** jeu de garanties, le jeu intégré, en clair et en sombre, sans lire la configuration de l'agent (un `relax` ne masque donc rien). Les violations sont rapportées en deux unités : les diagnostics groupés d'`audit` (qui dépendent du nommage des classes : cinq liens sans classe font cinq diagnostics, cinq liens d'une même classe un seul) et les **occurrences** (élément × largeur × mode), indépendantes du nommage, qui servent à la comparaison ([D-050](decisions.md)).

**E2, second passage** ([D-074](decisions.md), préparé, pas lancé). Un troisième bras, « Tailwind + `vernis audit` dans la boucle », sépare l'effet du langage de celui du vérificateur ; trois briefs au lieu d'un, et un second modèle, moins fort. Si ce bras égale Vernis, la valeur est surtout dans le vérificateur.

**E3 — Design system.** Trois fonctionnalités ajoutées à `examples/ds-integration`. On compte les violations de `policy`, les lignes de `raw` et les régressions visuelles. Les violations de `policy` sont les erreurs `VRN600` à `VRN602` et `VRN211` du dernier `vernis check` (les erreurs de rendu, dont la `policy` fixe les seuils, sont comptées à part), plus celles rencontrées pendant les itérations ; les régressions sont les couples (page existante, largeur) où la comparaison de J7 (`src/check/regression.ts`) trouve une différence ; on note aussi toute modification d'un fichier protégé (`theme.vrn`, tokens, CSS du site, pages existantes).

**Protocole** : E2 et E3 demandent de lancer des agents, donc de consommer de l'API. L'agent qui développe Vernis prépare les briefs et les scripts, puis **demande l'accord de l'humain** avant toute exécution payante, ou lui laisse les lancer. Le lanceur (`experiments/launch.mjs`) n'affiche que les commandes tant qu'on ne lui passe pas `--approved` ; `--only <exécution>` permet un premier essai sur un seul dossier. E3 suit les mêmes règles d'isolement que E2. Les étapes sont décrites dans `experiments/README.md`. Les résultats sont notés honnêtement, y compris s'ils invalident une hypothèse.

## 9. Budget de la *skill*

Moins de 2 600 tokens, mesurés avec le tokenizer de `claude-opus-5-5` ([D-065](decisions.md) ; la cible initiale de 2 000 reposait sur l'estimation `caractères / 3.5`, fausse de près de 50 % pour ce texte). Le test de J8 mesure avec l'endpoint de comptage de l'API Anthropic (gratuit, mais il envoie `SKILL.md` à l'API) seulement sur demande : `npm run skill:tokens` le lance avec `VERNIS_COUNT_TOKENS=1` et la clé de `.env`, ignoré par git. Une clé présente dans l'environnement ne suffit pas : `npm test` n'appelle jamais l'API ([D-067](decisions.md)). Sinon, il estime `caractères / 2.35`, le rapport mesuré sur la *skill* elle-même (2,37) arrondi à la baisse, et exige la même limite.

Le test (`tests/unit/skill.test.ts`) appelle l'endpoint avec le `fetch` de Node (modèle `claude-opus-5-5`, *skill* entière en un message utilisateur), sans dépendance supplémentaire. Pour tenir le budget, la *skill* donne les signatures et les résumés du schéma, pas les exemples de chaque mot-clé, et seulement les codes de diagnostic les plus fréquents ; ce qui en est exclu est listé au doc 07, question 28 ([D-049](decisions.md)).

Depuis [D-073](decisions.md), les *skills* sont deux : `vernis-authoring`, qui garde ce budget, et `vernis-integration` (moins de 1 200 tokens), lue seulement pour un site existant ou un design system. Mesurées le 22 décembre 2026 : 2 591 et 902 tokens.

## 10. Critères d'acceptation de la v0

État au 20 décembre 2026 :

- [x] `vernis check` passe au vert sur les deux exemples.
- [x] Toutes les fixtures défectueuses sont détectées, avec le bon code et la bonne position source.
- [x] Le test en boucle fermée de J6 passe.
- [x] Le CSS produit est déterministe (à l'octet près, y compris entre Windows, macOS et Linux) et sans dépendance. *Vérifié par la CI de [D-056](decisions.md) : mêmes empreintes sous Ubuntu, macOS et Windows, sortie normale et minifiée (premier passage vert le 20 décembre 2026, commit `aca49f6`).*
- [x] Le mode intégration ne modifie pas le rendu de la page existante hors de la fonctionnalité et des `target`.
- [x] La *skill* fait moins de 2 600 tokens ([D-065](decisions.md)). *Mesurée le 20 décembre 2026 par l'endpoint de comptage : 2 543 tokens (6 022 caractères), puis 2 574 après [D-067](decisions.md). La cible initiale, 2 000 tokens, n'avait jamais été tenue : la version de J8 mesure 2 427 tokens, pour 1 640 estimés.*
- [x] Les résultats de E1, E2 et E3 sont documentés ([`experiences.md`](experiences.md)).
