# Vernis — un langage de style pour agents IA

> **Nom de code provisoire.** Extension de fichier : `.vrn` · Commande : `vernis` · Statut : spécification v0.2, **prototype v0** (jalons J0 à J9) et expériences E1 à E3 faites ([résultats](docs/experiences.md)). Prototype de recherche : ni publié sur npm, ni stable.

Vernis est un langage de style front **écrit par des agents IA et vérifié par une machine**, plutôt que relu ligne à ligne par un humain.

L'agent décrit une **intention** (mise en page, surfaces, typographie, thème) et des **contrats** (`ensures`). Le compilateur :

1. génère du **CSS standard** (aucun JavaScript à l'exécution) ;
2. affiche le résultat dans un **vrai navigateur**, à plusieurs largeurs d'écran, en clair et en sombre ;
3. **refuse la compilation** si une garantie est violée, avec une erreur rédigée pour que l'agent se corrige seul.

L'idée vient de [Rattle](https://github.com/anthropics/rattle), le langage de recherche d'Anthropic où chaque fonction porte des contrats `requires` / `ensures` vérifiés par la machine.

```text
  fichier .vrn (intention + contrats)
            │
            ▼
      compilateur ───────────► vernis.css (CSS standard)
            │
            ▼
      vérificateur (Chromium sans interface, 320 → 1920 px, clair/sombre)
            │
      ┌─────┴──────┐
      ▼            ▼
    ✓ OK     ✗ erreurs structurées ──► l'agent corrige ──► recompile
```

## Aperçu

```vrn
theme {
  hue 210
  mood vivid
  scheme auto
}

defaults {
  ensures { contrast AA; fits 320..1920; tap >= 44px; only-theme-values }
}

page { surface base; text m }

site-header {
  row wrap gap m align center justify between
  part link { pad xs; text m muted; interactive; state hover { text m fg } }
}
```

Le HTML utilise les classes générées (`v-site-header`, `v-site-header__link`). Quand une garantie échoue, `vernis check` dit où, ce qu'il a mesuré, et propose une modification du source :

```text
error VRN503 tap  button  main.vrn:4:3
  measured 37.08×31.19px, expected >= 44px — light and dark, every width
  fix: Replace `pad x xs y 2xs` with `pad s` (about 44×44px)
```

Avec `--format json`, le même rapport est structuré (code `VRNxxx`, position, mesure, correction applicable) : c'est la boucle qu'un agent répète jusqu'au vert.

## Deux usages visés

| | Mode **création** | Mode **intégration** |
|---|---|---|
| Pour | petits sites générés par IA, prototypes, landing pages | nouvelles fonctionnalités sur des sites existants dotés d'un design system |
| Thème | généré à partir de quelques paramètres (`hue`, `mood`, `density`…) | importé depuis les tokens existants (JSON DTCG, variables CSS) |
| Règles | garanties par défaut | politiques du design system, non négociables |
| CSS produit | autonome (avec reset) | isolé dans des `@layer`, sans reset, coexiste avec l'existant (seuls les `target` sont hors couche) |

## Installation

Prérequis : Node 22 ou plus récent.

```bash
git clone https://github.com/MZA-code/vernis.git
cd vernis
npm install
npx playwright install chromium
npm run build
```

## Utilisation

```bash
node dist/cli.js init --hue 210 --mood vivid    # crée vernis.config.json, style/main.vrn et index.html
node dist/cli.js build                          # compile le .vrn en CSS (dist/vernis.css + vernis.map.json)
node dist/cli.js check                          # compile, affiche dans Chromium et vérifie les garanties
node dist/cli.js audit --pages "site/*.html"    # mesure des pages existantes, sans source .vrn
```

Options communes : `--config <fichier>`, `--format text|json`, `--strict` (les avertissements font aussi échouer), `--pages <url|glob>`, `--screenshots <dossier>`. Le détail est dans le [doc 04](docs/04-compilateur-et-verificateur.md) §6 (commandes) et §7 (configuration).

Deux exemples complets :

```bash
node dist/cli.js check --config examples/landing/vernis.config.json            # mode création
node dist/cli.js check --config examples/ds-integration/vernis.config.json     # mode intégration (tokens DTCG, policy)
```

### Pour les agents

La *skill* [`skill/vernis-authoring/SKILL.md`](skill/vernis-authoring/SKILL.md) (2 543 tokens mesurés avec le tokenizer de Claude Opus 5.5) donne à un agent le vocabulaire, les signatures et la boucle de travail. Elle est générée depuis `src/schema/` (`npm run skill`), source unique des mots-clés et des codes de diagnostic.

## Garanties vérifiées en v0

| Garantie | Syntaxe | Mesure |
|---|---|---|
| Contraste | `contrast AA` · `contrast >= 4.5` | axe-core sur le rendu, chaque largeur, clair et sombre |
| Pas de débordement | `fits 320..1920` | `scrollWidth` des éléments du périmètre |
| Zones tactiles | `tap >= 44px` | boîte des éléments interactifs |
| Taille de texte minimale | `text >= s` | `font-size` calculée |
| Valeurs du thème | `only-theme-values` | statique, sur la source |
| Mouvement réduit | `reduced-motion` | statique |
| Budget CSS | `css-budget 30kb` | taille minifiée et compressée |
| Classes connues | `known-classes` | DOM rendu contre `vernis.map.json` |
| Focus visible | `focus-visible` | statique (rendu en v1) |

Catalogue complet, méthodes de mesure et exemptions : [doc 03](docs/03-garanties.md). Une exception se déclare dans la source, avec une raison : `ensures { relax fits "le tableau défile dans son conteneur" }`.

## Résultats des expériences

Détails, protocoles et limites : [`docs/experiences.md`](docs/experiences.md).

- **E1 (tokens, mesurés avec l'endpoint de comptage)** : à rendu égal, la source Vernis compte 24 à 28 % de tokens de moins que Tailwind et que le CSS classique, et la part style seule 43 à 46 % de moins. La *skill* (2 543 tokens, lue une fois par session) coûte plus que l'économie faite sur une seule page : elle est amortie à partir de la deuxième (face au CSS) ou de la troisième page (face à Tailwind).
- **E2 (défauts)**, dix sessions de Claude Opus 5.5 sur une même page (cinq en Tailwind, cinq en Vernis) :
  - les pages Vernis sont livrées sans défaut mesuré (une seule exception, déclarée) ; les pages Tailwind ont 8 violations chacune ;
  - mais tout l'écart vient des cibles tactiles sous 44 px et de débordements invisibles : au seuil WCAG AA, aucune page Tailwind n'a de défaut visible ;
  - une page Vernis a coûté 38 % de moins à produire.
- **E3 (design system)** : trois fonctionnalités sur trois livrées dans la `policy`, sans CSS brut, sans toucher au design system ni aux pages existantes.

## Développement

```bash
npm run typecheck      # tsc --noEmit
npm run test:unit      # sans navigateur, rapide
npm run test:render    # avec Chromium
npm test               # tout
npm run build          # compile le CLI dans dist/
npm run skill          # régénère skill/vernis-authoring/SKILL.md
node scripts/determinism.mjs   # après build : sortie des exemples identique aux instantanés
```

La CI (`.github/workflows/ci.yml`) lance `typecheck`, les tests sans navigateur et ce script sous Linux, macOS et Windows, puis vérifie que le CSS produit est identique à l'octet près sur les trois systèmes.

TypeScript strict, ESM, sans framework applicatif. La sortie CSS est déterministe. Les étapes du pipeline sont des fonctions pures qui renvoient des diagnostics. Consignes de travail pour les agents : [`CLAUDE.md`](CLAUDE.md) et [doc 08](docs/08-guide-implementation.md).

| Dossier | Contenu |
|---|---|
| `src/` | parseur, résolution, thème, compilateur, garanties, vérificateur, CLI ; `src/schema/` est la source unique du vocabulaire |
| `tests/` | tests unitaires et de rendu |
| `fixtures/` | un cas par garantie et par diagnostic, avec le résultat attendu |
| `examples/` | `landing` (mode création) et `ds-integration` (mode intégration) |
| `skill/` | *skill* générée pour les agents |
| `scripts/` | vérification du déterminisme, utilisée par la CI |
| `experiments/` | scripts, briefs et résultats de E1 à E3 |
| `docs/` | spécification, plan, décisions, expériences |

## Documentation

La documentation est en français ; le code, les messages et la *skill* sont en anglais.

| Fichier | Contenu |
|---|---|
| [`docs/00-contexte-et-reflexion.md`](docs/00-contexte-et-reflexion.md) | idée de départ, Rattle, analyse, options écartées, solution retenue |
| [`docs/01-principes.md`](docs/01-principes.md) | principes de conception |
| [`docs/02-langage.md`](docs/02-langage.md) | syntaxe, vocabulaire, exemples |
| [`docs/03-garanties.md`](docs/03-garanties.md) | catalogue des contrats et façon de les mesurer |
| [`docs/04-compilateur-et-verificateur.md`](docs/04-compilateur-et-verificateur.md) | architecture, CSS produit, format d'erreurs, CLI |
| [`docs/05-sites-existants-et-design-systems.md`](docs/05-sites-existants-et-design-systems.md) | intégration aux gros sites et aux design systems |
| [`docs/06-prototype-v0.md`](docs/06-prototype-v0.md) | périmètre, stack, jalons, expériences, critères d'acceptation |
| [`docs/07-questions-ouvertes.md`](docs/07-questions-ouvertes.md) | ce qui reste à trancher |
| [`docs/08-guide-implementation.md`](docs/08-guide-implementation.md) | pour les agents : flux de données, schéma, tests, pièges, définition de « terminé » |
| [`docs/decisions.md`](docs/decisions.md) | journal des décisions (le pourquoi de chaque choix) |
| [`docs/revue-2026-12-19.md`](docs/revue-2026-12-19.md) | revue de la spécification v0.1 |
| [`docs/retour-revue-v0.md`](docs/retour-revue-v0.md) | revue du prototype v0 et suivi des corrections |
| [`docs/experiences.md`](docs/experiences.md) | résultats des expériences E1 à E3 |
| [`experiments/README.md`](experiments/README.md) | marche à suivre des expériences |

## Limites connues

- Prototype v0 : le vocabulaire ne couvre pas encore les tableaux, les conteneurs défilants ni la césure des URL longues (CSS brut `raw` nécessaire, [question 38](docs/07-questions-ouvertes.md)).
- Les constats majeurs de la [revue du prototype](docs/retour-revue-v0.md) sont corrigés ; des constats mineurs restent ouverts.

## Licence

[MIT](LICENSE).
