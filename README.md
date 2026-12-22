# Vernis — vérifier le rendu des pages écrites par des agents IA

> **Nom de code provisoire.** Commande : `vernis` · Statut : **prototype de recherche**, version `0.1.0`, ni publié sur npm, ni stable.

Un agent IA qui écrit une page ne voit pas toujours ce qu'elle donne : texte trop pâle, débordement sur téléphone, bouton trop petit. Vernis ouvre la page dans un **vrai navigateur**, mesure ces défauts et les décrit pour que l'agent les corrige seul.

Le dépôt contient deux outils :

| | [`vernis audit`](#auditer-ses-pages) | [Le langage Vernis](#le-langage-vernis-piste-de-recherche) |
|---|---|---|
| Rôle | **vérifier** des pages déjà écrites | **écrire** le style dans un langage qui compile en CSS |
| Fonctionne avec | HTML, Tailwind, CSS classique, page servie par une application | ses propres fichiers `.vrn` |
| À apprendre | rien | un vocabulaire, donné à l'agent par une *skill* |
| État | **à essayer en premier** | piste de recherche, avantage non établi |

**Pourquoi commencer par `audit`** : dans nos essais, c'est lui qui supprime les défauts mesurés, avec ou sans le langage. Sur trois pages, un agent Tailwind seul a livré 53 violations ; avec `vernis audit`, il en a livré 3, toutes acceptées d'avance, sans coûter plus cher. Il n'y avait qu'une session par page, et la plupart des violations étaient des cibles tactiles de moins de 44 px, un seuil plus strict que le niveau AA de WCAG ([résultats](#résultats-des-expériences)).

## Installation

Prérequis : Node 22 ou plus récent.

```bash
git clone https://github.com/MZA-code/vernis.git
cd vernis
npm install
npx playwright install chromium
npm run build
```

## Auditer ses pages

```bash
node dist/cli.js audit --pages "site/*.html"               # des fichiers
node dist/cli.js audit --pages "http://localhost:8000/"    # une page servie par une application
```

`audit` ne modifie rien. Il ouvre chaque page à six largeurs, de 320 à 1920 px, et cherche les débordements à d'autres largeurs entre elles. Par exemple, sur le site d'exemple du dépôt :

```text
$ node dist/cli.js audit --pages "examples/ds-integration/site/index.html"

error VRN500 contrast  examples/ds-integration/site/index.html body > footer.site-footer > p.legal
  measured 2.36, expected >= 4.5 (AA, 3 for large text) — light, every width
error VRN503 tap  examples/ds-integration/site/index.html body > header.site-header > a.logo
  measured 118×30px, expected >= 44px — light, every width
error VRN504 text-min  examples/ds-integration/site/index.html body > footer.site-footer > p.legal
  measured 11px, expected >= 12px — light, every width
```

(sortie abrégée)

### Ce qui est mesuré

| Garantie | Seuil par défaut | Mesure |
|---|---|---|
| Contraste | WCAG AA | axe-core sur le rendu, page au repos (pas au survol) |
| Pas de débordement | de 320 à 1920 px | contenu plus large que son conteneur ou que la page |
| Zones tactiles | 44 px | taille des liens, boutons et champs ; WCAG AA ne demande que 24 px |
| Taille de texte | 12 px | taille calculée de chaque texte visible |

### Dans la boucle d'un agent

Avec `--format json`, chaque défaut donne l'élément, la mesure, la valeur attendue et les largeurs concernées. Une consigne de ce genre suffit :

```text
Après chaque modification, lance :
  node <dossier de vernis>/dist/cli.js audit --pages <page> --format json --screenshots shots
Corrige tous les défauts signalés, relance, et recommence jusqu'à ce qu'il n'y en ait plus.
Regarde aussi les captures dans shots/. Un large tableau qui défile dans son
propre conteneur est signalé comme `fits` : laisse-le tel quel.
```

En CI, le code de sortie suffit : `0` si tout passe, `1` si une garantie échoue, `2` si la commande ou la configuration est fausse.

### Changer les seuils, ou mesurer le mode sombre

Sans configuration, `audit` ne mesure que le mode clair, avec les seuils ci-dessus. Pour les changer, il faut deux petits fichiers :

```json
{ "entry": "audit.vrn", "pages": ["index.html"], "schemes": ["light", "dark"] }
```

```vrn
# audit.vrn : des seuils seulement, aucun style
defaults {
  ensures { contrast AA; tap >= 24px; text >= 12px; fits 375..1440 }
}
```

```bash
node dist/cli.js audit --config audit.config.json
```

Les seuils valent pour toute la page : `audit` n'a pas encore d'exception pour un seul élément. Le détail est dans le [doc 05](docs/05-sites-existants-et-design-systems.md) §6.

## Ce que le vert ne garantit pas

- **L'esthétique** : Vernis mesure des seuils. La hiérarchie, l'alignement et le goût restent à juger à l'œil (`--screenshots`).
- **Toutes les largeurs** : `fits` est mesuré à une vingtaine de largeurs, les autres garanties aux six largeurs configurées.
- **Tous les états** : `audit` mesure la page au repos. `check` y ajoute le contraste de `hover`, `focus` et `active`, qu'il connaît par la source. Un menu fermé, une erreur de formulaire ou une étape suivante ne le sont que si une page les montre.
- **Les iframes et le *shadow DOM*** : ignorés, et comptés dans le rapport (`not measured: …`).
- **Le texte sur une image ou un dégradé** : signalé par l'avertissement `VRN501`, à vérifier à l'œil. `--strict` en fait un échec.
- **Le contenu tardif** : une page rendue par JavaScript demande la clé `waitFor`. Sans elle, un contenu arrivé dans la seconde qui suit la mesure donne un avertissement ; plus tard, il passe inaperçu.
- **Les autres navigateurs** : la mesure se fait dans Chromium.
- **L'accessibilité dans son ensemble** : ni les rôles, ni l'ordre de lecture, ni les textes alternatifs ne sont vérifiés.

## Le langage Vernis (piste de recherche)

<p align="center"><img src="vernis.webp" alt="Vernis : un agent IA écrit un fichier .vrn, le compilateur produit du CSS, le rendu est vérifié dans le navigateur et les erreurs reviennent à l'agent" width="800"></p>

L'agent décrit une **intention** (mise en page, surfaces, typographie, thème) et des **contrats** (`ensures`) dans un fichier `.vrn`. Le compilateur :

1. génère du **CSS standard** (aucun JavaScript à l'exécution) ;
2. affiche le résultat dans le même navigateur qu'`audit`, à plusieurs largeurs, en clair et en sombre ;
3. **échoue** (code de sortie 1) si une garantie est violée. Le CSS est écrit quand même : c'est le code de sortie qui bloque, en CI par exemple.

L'idée vient de [Rattle](https://github.com/anthropics/rattle), le langage de recherche d'Anthropic où chaque fonction porte des contrats `requires` / `ensures` vérifiés par la machine.

**Où en est cette piste** : sur des pages nouvelles, la version `0.1.0` coûte environ 9 % de moins que Tailwind avec `vernis audit`, mais ses pages plaisent moins (4 duels à l'aveugle sur 15). Son avantage n'est donc pas établi.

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

### Aperçu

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
  measured 34×44px, expected >= 44px — light and dark, every width
  fix: Replace `pad x xs y 2xs` with `pad x m y 2xs` (50×44px)
```

Avec `--format json`, le même rapport est structuré (code `VRNxxx`, position, mesure, correction applicable). L'agent lance `check --fix`, traite en une passe tout ce qui reste, et recommence jusqu'au vert.

### Deux usages visés

| | Mode **création** | Mode **intégration** |
|---|---|---|
| Pour | petits sites générés par IA, prototypes, landing pages | nouvelles fonctionnalités sur des sites existants dotés d'un design system |
| Thème | généré à partir de quelques paramètres (`hue`, `mood`, `density`…) | importé depuis les tokens existants (JSON DTCG, variables CSS) |
| Règles | garanties par défaut | politiques du design system, non négociables |
| CSS produit | autonome, avec un reset : un bouton, une liste ou un `fieldset` qui porte une classe Vernis part sans l'aspect du navigateur | isolé dans des `@layer`, sans reset, coexiste avec l'existant (seuls les `target` sont hors couche) |

### Utilisation

```bash
node dist/cli.js init --hue 210 --mood vivid    # crée vernis.config.json, style/main.vrn et index.html
node dist/cli.js build                          # compile le .vrn en CSS (dist/vernis.css + vernis.map.json)
node dist/cli.js check                          # compile, affiche dans Chromium et vérifie les garanties
node dist/cli.js check --fix                    # applique les corrections sûres, revérifie, annule ce qui n'aide pas
```

Options communes : `--config <fichier>`, `--format text|json`, `--strict` (les avertissements font aussi échouer), `--pages <url|glob>`, `--screenshots <dossier>`. Le détail est dans le [doc 04](docs/04-compilateur-et-verificateur.md) §6 (commandes) et §7 (configuration).

Deux exemples complets :

```bash
node dist/cli.js check --config examples/landing/vernis.config.json            # mode création
node dist/cli.js check --config examples/ds-integration/vernis.config.json     # mode intégration (tokens DTCG, policy)
```

### Pour les agents

La *skill* [`skill/vernis-authoring/SKILL.md`](skill/vernis-authoring/SKILL.md) (2 583 tokens mesurés avec le tokenizer de Claude Opus 5.5) donne à un agent le vocabulaire, les signatures et la boucle de travail. Sur un site existant ou un design system, il lit aussi [`skill/vernis-integration/SKILL.md`](skill/vernis-integration/SKILL.md) (902 tokens). Les deux sont générées depuis `src/schema/` (`npm run skill`), source unique des mots-clés et des codes de diagnostic.

### Garanties vérifiées par `check`

| Garantie | Syntaxe | Mesure |
|---|---|---|
| Contraste | `contrast AA` · `contrast >= 4.5` | axe-core sur le rendu, chaque largeur, clair et sombre ; aussi dans les états `hover`, `focus` et `active` |
| Pas de débordement | `fits 320..1920` | `scrollWidth` des éléments du périmètre, aux largeurs configurées et entre elles |
| Zones tactiles | `tap >= 44px` | boîte des éléments interactifs ; `interactive` donne déjà cette taille là où le contenu est centré |
| Taille de texte minimale | `text >= s` | `font-size` calculée ; un thème généré ne descend jamais sous 12 px |
| Distinction | `distinct` · `distinct >= 3` | fond, bordure ou ombre d'un élément interactif, contre ce qui l'entoure |
| Valeurs du thème | `only-theme-values` | statique, sur la source |
| Mouvement réduit | `reduced-motion` | statique |
| Budget CSS | `css-budget 30kb` | taille minifiée et compressée |
| Classes connues | `known-classes` | DOM rendu contre `vernis.map.json` |
| Focus visible | `focus-visible` | statique (rendu en v1) |

Catalogue complet, méthodes de mesure et exemptions : [doc 03](docs/03-garanties.md). Une exception se déclare dans la source, avec une raison : `ensures { relax tap "pagination dense, voulue par le design" }`.

## Résultats des expériences

Détails, protocoles et limites : [`docs/experiences.md`](docs/experiences.md).

### Fiabilité

- **E2, premier passage (défauts)**, contre un agent Tailwind **sans aucune mesure**, donc une comparaison qui avantage Vernis : les pages Vernis sont livrées sans défaut mesuré, hors une exception déclarée ; les pages Tailwind ont 8 violations chacune. Mais tout l'écart vient des cibles tactiles sous 44 px et de débordements invisibles : au seuil WCAG AA, aucune page Tailwind n'a de défaut visible.
- **Pilote du second passage de E2** (22 décembre 2026) : trois pages, une session de Claude Opus 5.5 par case. Un troisième bras donne à l'agent Tailwind le vérificateur de Vernis (`vernis audit`), sans le langage.

  | Total sur 3 pages | Tailwind | Tailwind + `vernis audit` | Vernis, 1er passage | 2e | 3e |
  |---|---:|---:|---:|---:|---:|
  | Violations livrées | 53 | 3 | 5 | 5 | 5 |
  | dont ni acceptées ni déclarées | 53 | **0** | **0** | **0** | **0** |
  | Erreurs au premier rendu | — | — | 17 | 20 | **7** |
  | Coût des sessions | 2,52 $ | **2,31 $** | 2,71 $ | 2,84 $ | 2,47 $ |

  Le vérificateur suffit à supprimer les défauts mesurés. Vernis a été corrigé entre les passages : reset et consignes avant le 2e ; avant le 3e, `interactive`, qui donne la taille tactile minimale ([D-082](docs/decisions.md)). Ses pages sont plus soignées et partent avec moins d'erreurs, mais il était encore, au 3e passage, 7 % plus cher que Tailwind + `vernis audit` : moins cher sur la page simple (0,63 $ contre 0,73 $), plus cher sur les deux pages denses (0,99 $ contre 0,77 $, et 0,85 $ contre 0,81 $). Avec une session par case, ces écarts de coût restent dans le bruit. Depuis, le langage accepte les écritures que les agents essayaient d'abord ([D-083](docs/decisions.md)) : sept de leurs neuf premières versions compilent du premier coup, contre aucune.
- **E3 (design system)** : trois fonctionnalités sur trois livrées dans la `policy`, sans CSS brut, sans toucher au design system ni aux pages existantes.

### Coût du langage

**Une même landing page, au même rendu** (E1). Tokens mesurés avec l'endpoint de comptage de l'API Anthropic et le tokenizer de Claude Opus 5.5. Seul ce que l'agent écrit est compté (HTML, styles, configuration), jamais le CSS généré.

| Ce que l'agent écrit | CSS classique | Tailwind | Vernis | Écart de Vernis |
|---|---:|---:|---:|---|
| Page complète (HTML + styles) | 4 534 | 4 298 | **3 259** | −28 % face au CSS, −24 % face à Tailwind |
| dont la part style seule | 2 775 | 2 607 | **1 495** | −46 % et −43 % |
| *Skill*, lue une fois par session | — | — | 2 543 | coût fixe |

La *skill* est comptée dans sa version du jour de la mesure (20 décembre 2026) ; elle en fait 2 583 aujourd'hui, ce qui ne change les écarts ci-dessous que d'un point environ.

**Une session de plusieurs pages de cette taille**, *skill* comprise (lue une fois) :

| Pages dans la session | CSS classique | Tailwind | Vernis | Écart face au CSS | Écart face à Tailwind |
|---:|---:|---:|---:|---:|---:|
| 1 | 4 534 | 4 298 | 5 802 | +28 % | +35 % |
| 2 | 9 068 | 8 596 | 9 061 | 0 % | +5 % |
| 3 | 13 602 | 12 894 | 12 320 | **−9 %** | **−4 %** |
| 5 | 22 670 | 21 490 | 18 838 | **−17 %** | **−12 %** |
| 10 | 45 340 | 42 980 | 35 133 | **−22 %** | **−18 %** |

**Coût réel d'un agent qui écrit une page et la corrige** (E2, série du 22 décembre 2026 sur des pages nouvelles). Claude Opus 5.5, trois briefs que Vernis n'avait jamais vus, contenus imposés, cinq sessions par page et par bras. Les deux agents reçoivent des mesures du rendu : Vernis avec `check`, Tailwind avec `vernis audit`. Règle de lecture [écrite avant le lancement](docs/protocole-e2-briefs-nouveaux.md) :

| Moyenne par session | Tailwind + `vernis audit` | Vernis | Écart |
|---|---:|---:|---|
| Coût pour 1 000 caractères de texte | 0,420 $ | **0,383 $** | −9 % (p = 0,018) |
| Coût | 0,74 $ | **0,67 $** | −9 % (p = 0,029) |
| Tokens produits | 19 557 | **15 353** | −21 % |
| Tours de l'agent | **21,8** | 31,5 | +44 % |
| Violations ni acceptées ni déclarées | 0 | 0 | |
| **Duels à l'aveugle, sur 15** | **11** | 4 | |

**Vernis coûte un peu moins cher, mais ses pages plaisent moins** : l'avantage n'est donc pas établi. Ces chiffres valent pour la version `0.1.0` ; le langage a changé depuis, sans nouvelle mesure. Une personne a comparé les pages deux à deux sans savoir laquelle venait de Vernis, et a le plus souvent préféré l'autre. Une série précédente, sur les trois pages qui ont servi à mettre Vernis au point, donnait −16 % ; une bonne part de cet écart venait de pages plus légères ([détail](docs/experiences.md)).

À lire avec leurs limites :
- **La *skill* se paie une fois par session.** Pour une seule page, Vernis consomme plus de tokens bruts que le CSS ou Tailwind. Il rejoint le CSS à la deuxième page, et fait mieux que les deux à partir de la troisième.
- **En coût réel, l'écart est plus favorable qu'en tokens bruts.** Les tokens de la *skill* sont lus, et peuvent être mis en cache ; ceux des sources sont écrits, plus chers et plus lents. C'est ce que montre la série ci-dessus, avec les réserves indiquées.
- **Échantillons réduits.** E1 porte sur un seul exemple, dont les versions CSS et Tailwind ont été écrites par l'agent qui développe Vernis. E2 porte sur un seul modèle, trois pages et un seul évaluateur. Les nombres de tokens dépendent du tokenizer ; les écarts relatifs sont ce qui compte.

## Développement

```bash
npm run typecheck      # tsc --noEmit
npm run test:unit      # sans navigateur, rapide
npm run test:render    # avec Chromium
npm test               # tout
npm run build          # compile le CLI dans dist/
npm run skill          # régénère les deux skills
npm run skill:tokens   # mesure les skills avec l'endpoint de comptage (clé dans .env ; npm test ne le fait jamais)
node scripts/determinism.mjs   # après build : sortie des exemples identique aux instantanés
```

La CI (`.github/workflows/ci.yml`) lance `typecheck`, les tests sans navigateur et ce script sous Linux, macOS et Windows, puis vérifie que le CSS produit est identique à l'octet près sur les trois systèmes. Les tests de rendu tournent sous Linux.

TypeScript strict, ESM, sans framework applicatif. La sortie CSS est déterministe. Les étapes du pipeline sont des fonctions pures qui renvoient des diagnostics. Consignes de travail pour les agents : [`CLAUDE.md`](CLAUDE.md) et [doc 08](docs/08-guide-implementation.md).

| Dossier | Contenu |
|---|---|
| `src/` | parseur, résolution, thème, compilateur, garanties, vérificateur, CLI ; `src/schema/` est la source unique du vocabulaire |
| `tests/` | tests unitaires et de rendu |
| `fixtures/` | un cas par garantie et par diagnostic, avec le résultat attendu |
| `examples/` | `landing` (mode création) et `ds-integration` (mode intégration) |
| `skill/` | *skills* générées pour les agents |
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

- **Le vocabulaire est court pour un écran dense** : selon l'agent, une même page dense demande de 0 à 37 lignes de CSS brut (`raw`). L'alignement vertical des cellules d'un tableau en demande aussi ([question 38](docs/07-questions-ouvertes.md)).
- **Les défauts en moins viennent du vérificateur, pas du langage** : Tailwind + `vernis audit` en livre aussi peu. Le langage réduit le coût d'environ 9 % à contenu égal, mesuré avec un seul modèle ([`docs/experiences.md`](docs/experiences.md)).
- **Les pages Vernis plaisent moins que celles en Tailwind** : 4 duels à l'aveugle sur 15. Elles sont plus sobres, souvent d'une seule teinte, et `check` ne mesure pas cela ([question 59](docs/07-questions-ouvertes.md)).
- L'anneau de focus n'a pas été testé dans Firefox ([question 48](docs/07-questions-ouvertes.md)).
- Les constats de la [revue du prototype](docs/retour-revue-v0.md) sont tous traités.

## Licence

[MIT](LICENSE).
