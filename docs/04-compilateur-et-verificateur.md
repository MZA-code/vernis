# 04 — Compilateur et vérificateur

## 1. Pipeline

```text
.vrn ─► 1. analyse (lexer + parseur) ─► AST avec positions
     ─► 2. résolution (use, schéma par contexte, theme from, policy, defaults)
     ─► 3. génération du thème (tokens OKLCH, contrastes garantis)
     ─► 4. compilation en CSS (@layer, variables, classes)
     ─► 5. post-traitement (Lightning CSS : validation et transpilation des blocs raw, minification sur option)
     ─► 6. garanties statiques
     ─► 7. rendu et mesures (Playwright + Chromium + axe-core)
     ─► 8. rapport (texte ou JSON, vernis-report.json) et vernis.map.json
```

Les étapes 1 à 6 forment `vernis build`. `vernis check` ajoute les étapes 7 et 8. Chaque étape **collecte** ses diagnostics au lieu de s'arrêter à la première erreur ; une erreur de syntaxe ou de configuration (code de sortie 2) arrête le pipeline après l'étape où elle survient.

## 2. Génération du thème (mode création)

Tous les calculs se font en **OKLCH**, puis les couleurs sont ramenées dans le gamut sRGB en réduisant la chroma. Les valeurs émises sont arrondies à 3 décimales (L, C) et à l'entier (H) ; **les contrastes sont vérifiés après arrondi et après retour dans le gamut**, sur les valeurs réellement émises.

Les valeurs ci-dessous sont des **valeurs initiales** : elles peuvent être ajustées pendant J2, à condition de consigner le changement dans `decisions.md` ([D-012](decisions.md), [D-013](decisions.md)).

### 2.1 Échelles

| Échelle | Règle |
|---|---|
| Espacements | `unité × multiplicateur`. Unité selon `density` : `compact` 0.75rem · `comfy` 1rem · `airy` 1.25rem. Multiplicateurs : `3xs` 0.125 · `2xs` 0.25 · `xs` 0.5 · `s` 0.75 · `m` 1 · `l` 1.5 · `xl` 2 · `2xl` 3 · `3xl` 4. `0` est émis comme `0`. **`xl`, `2xl` et `3xl` grandissent avec la fenêtre** : ces valeurs jusqu'à 375 px de large, puis une ligne droite jusqu'à 2.5, 4.5 et 6.5 à partir de 1280 px, émise en `clamp(min, a rem + b vw, max)`. Une correction ou une suggestion compte un tel cran pour sa plus petite valeur, la seule qu'il a toujours ([D-091](decisions.md)). |
| Texte | `base × scale^n`, en `rem` (arrondi à 4 décimales), avec n : `xs` −2 · `s` −1 · `m` 0 · `l` 1 · `xl` 2 · et trois crans qui **grandissent avec la fenêtre**, comme les espaces : `2xl` de 2.6 à 3.4 · `3xl` de 3.2 à 4.4 · `4xl` de 3.9 à 5.9 ([D-092](decisions.md)). Plancher de **0.75rem** (12 px) pour tous les crans : avec les valeurs par défaut, `xs` vaut 0.75rem au lieu de 0.64rem ([D-070](decisions.md)). |
| Hauteur de ligne | 1.5 pour `xs` à `l`, 1.2 pour `xl` à `4xl`. |
| Espacement des lettres | `-0.02em` pour `xl` à `4xl`. Il s'hérite en longueur : `text` avec une autre taille émet donc `letter-spacing: normal`, sauf dans `page`. Rien de tout cela avec un thème importé ([D-092](decisions.md)). |
| Graisses | `regular` 400 · `medium` 500 · `strong` 700. |
| Arrondis | `sharp` : s 0 · m 2px · l 4px ; `soft` : 4px · 8px · 12px ; `round` : 8px · 16px · 24px. `none` = 0, `full` = 9999px. |
| Ombres | niveaux 0 (aucune) à 3. Clair : 1 = `0 1px 2px oklch(0 0 0 / 0.06), 0 1px 3px oklch(0 0 0 / 0.10)` ; 2 = `0 2px 4px oklch(0 0 0 / 0.06), 0 4px 8px oklch(0 0 0 / 0.10)` ; 3 = `0 4px 8px oklch(0 0 0 / 0.08), 0 12px 24px oklch(0 0 0 / 0.12)`. Sombre : mêmes géométries, opacités doublées. |
| Mouvement | une durée `150ms` et une courbe `cubic-bezier(0.2, 0, 0, 1)`. |
| Polices | `system` = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` ; `mono` par défaut = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` ; `serif` = `ui-serif, Georgia, Cambria, "Times New Roman", serif` ([D-092](decisions.md)) ; une police nommée est suivie de la pile système. `display` vaut `body` s'il n'est pas défini. |
| Focus | anneau `2px solid` dans la couleur du rôle `accent` de la surface courante. Il est dessiné **hors** de l'élément (décalé de `2px`) quand l'élément ne peint pas de surface, et **dans** l'élément (décalé de `-4px`) quand il en peint une : l'anneau est donc toujours posé sur la surface dont il prend le rôle, qui contraste avec elle par construction (WCAG 1.4.11, [D-053](decisions.md)). |

### 2.2 Teintes et `mood`

| `mood` | chroma de l'accent | chroma des gris | teinte des gris |
|---|---|---|---|
| `neutral` | 0.12 | 0.005 | `hue` |
| `muted` | 0.08 | 0.004 | `hue` |
| `vivid` | 0.18 | 0.010 | `hue` |
| `warm` | 0.13 | 0.015 | 60 |
| `cool` | 0.12 | 0.015 | 250 |

- **Rampe de gris** : 12 niveaux, L de 0.99 (`gray-1`) à 0.15 (`gray-12`) par pas égaux. En sombre, la rampe est inversée (`gray-1` devient le plus foncé).
- **Sémantiques** : `success` teinte 145, `warning` 75, `danger` 25, chroma 0.14.
- **Fonds des surfaces** (L, avec la chroma et la teinte des gris) :

| Surface | Clair | Sombre |
|---|---|---|
| `base` | 0.985 | 0.18 |
| `raised` | 1.0 | 0.23 |
| `sunken` | 0.955 | 0.15 |
| `inverse` | 0.25 | 0.95 |
| `accent` | voir ci-dessous | voir ci-dessous |
| `accent2` à `accent5` | voir ci-dessous | voir ci-dessous |
| `success` `warning` `danger` | 0.94, chroma 0.035, teinte du ton | 0.27, chroma 0.05, teinte du ton |

- **Fond `accent`** : teinte `hue`, chroma du `mood`, L de départ 0.60 en clair et 0.65 en sombre. Son texte (`fg`) est **blanc** (`oklch(1 0 0)`), et L du fond est abaissé par dichotomie (20 itérations) jusqu'à atteindre la cible + 0.05, marge qui absorbe l'arrondi des couleurs à 8 bits par axe-core ([D-046](decisions.md), point 8). Exception : pour les teintes jaunes (80 à 120), qu'un fond foncé rendrait moutarde ou olive, le texte est quasi noir (L 0.15) et L du fond est relevé si nécessaire ([D-043](decisions.md)).
- **Fonds `accent2` à `accent5`** ([D-090](decisions.md)) : même calcul que le fond `accent`, à la teinte de l'accent + 45°, + 180°, + 90° et + 270°, avec la chroma du `mood`. Avec une couleur de marque, on part de sa teinte, ou de `hue` si sa chroma est sous 0.02 (un gris).
- **Couleur de marque** (`accent #0b6e4f`, [D-073](decisions.md)) : elle remplace la teinte et la chroma de l'accent. Le fond `accent` est la couleur **exacte**, dans les deux modes, avec un texte blanc s'il y est lisible (cible + 0.05), sinon quasi noir. Quand aucun des deux ne l'est (une bande étroite en `AA`, plus large en `AAA`), L est déplacé du plus petit écart qui en rend un lisible ; le résumé donne la couleur demandée et la couleur employée (`summary.accent`). Le rôle `accent`, un texte posé sur les autres surfaces, garde la couleur exacte quand elle y est lisible, sinon la luminosité lisible la plus proche. Sans `hue`, les gris prennent la teinte de la marque ; une couleur sans teinte laisse `hue` à sa valeur par défaut.

### 2.3 Rôles par surface et matrice de contraste

Chaque surface `S` (`base`, `raised`, `sunken`, `accent`, `accent2` à `accent5`, `inverse`, `success`, `warning`, `danger`) reçoit, **dans chaque mode**, une valeur pour chacun des rôles. Cible T : `AA` = 4.5, `AAA` = 7.

| Rôle sur S | Règle de calcul |
|---|---|
| `bg` | fond de S (§2.2) |
| `fg` | gris de L 0.15 sur fond clair, 0.97 sur fond foncé (seuil : L du fond ≥ 0.6) ; blanc, ou quasi-noir pour les jaunes et certaines couleurs de marque, sur `accent` |
| `muted` | gris dont le contraste avec `bg` est le plus faible possible tout en restant ≥ T + 0.5 (dichotomie sur L entre `bg` et `fg`) ; `fg` si c'est impossible |
| `accent` | teinte `hue`, chroma du `mood`, L de départ 0.50 sur fond clair et 0.75 sur fond foncé, éloigné de `bg` par dichotomie jusqu'à un contraste ≥ T + 0.2 ; `fg` si c'est impossible dans le gamut (cas de la surface `accent`) |
| `success` `warning` `danger` | même règle que `accent`, avec leur teinte et leur chroma |
| `border-subtle` | gris de contraste ≈ 1.3 avec `bg` (décoratif) |
| `border-strong` | gris de contraste ≥ 3 avec `bg` (WCAG 1.4.11) |

Sur une surface de ton, les gris de `fg` et de `muted` ont la teinte du ton (chroma 0.02), et les deux bordures prennent sa couleur (chroma 0.14), avec les mêmes contrastes ([D-089](decisions.md)). La luminosité de ces fonds n'est celle d'aucune autre surface : `distinct` les sépare toujours.

Les marges (+ 0.5, + 0.2) absorbent les arrondis. **Matrice garantie** (test exhaustif de J2) : pour chaque mode, chaque surface et chacun des rôles `fg muted accent success warning danger`, contraste avec `bg` ≥ T ; et `border-strong` ≥ 3. Un échec du générateur est un bogue ; s'il vient de paramètres extrêmes, il produit `VRN301`.

### 2.4 Variables émises (API publique)

Ces noms sont **normatifs** : les blocs `raw` et le CSS des sites peuvent s'en servir. Les ajouter est libre, les renommer exige une décision.

| Variable | Contenu |
|---|---|
| `--v-space-3xs` … `--v-space-3xl` | espacements |
| `--v-text-xs` … `--v-text-4xl` | tailles de texte |
| `--v-leading-normal`, `--v-leading-tight` | hauteurs de ligne (1.5 et 1.2) |
| `--v-tracking-tight` | espacement des lettres des grands titres (absent avec un thème importé) |
| `--v-weight-regular`, `--v-weight-medium`, `--v-weight-strong` | graisses |
| `--v-font-body`, `--v-font-display`, `--v-font-mono` | familles de polices |
| `--v-radius-s`, `--v-radius-m`, `--v-radius-l`, `--v-radius-full` | arrondis (`none` est émis comme `0`) |
| `--v-shadow-1`, `--v-shadow-2`, `--v-shadow-3` | ombres (le niveau 0 est émis comme `none`) |
| `--v-duration`, `--v-ease` | mouvement |
| `--v-measure` | longueur de ligne par défaut (`65ch`) |
| `--v-gray-1` … `--v-gray-12` | rampe de gris (inversée en sombre) |
| `--v-surface-<S>-<R>` | valeur du rôle R sur la surface S (S : `base raised sunken accent inverse`, et `accent2` à `accent5`, `success warning danger` **seulement si** la source emploie cette surface ou l'une de ses variables dans un `raw` ; R : `bg fg muted accent success warning danger border-subtle border-strong`) |
| `--v-bg`, `--v-fg`, `--v-muted`, `--v-accent`, `--v-success`, `--v-warning`, `--v-danger`, `--v-border-subtle`, `--v-border-strong` | **rôles courants** : ceux de la surface la plus proche ; à `:root`, ceux de `base` |

### 2.5 Ce que compile `surface`

`surface S` (sauf `none`) émet, sur l'élément :

- `background: var(--v-surface-S-bg)` ;
- **`color: var(--v-surface-S-fg)`** : indispensable, car la couleur héritée a déjà été calculée par le parent et ne suivrait pas les rôles redéfinis ;
- la redéfinition des neuf rôles courants (`--v-bg: var(--v-surface-S-bg)`, `--v-fg: var(--v-surface-S-fg)`, etc.) ;
- l'ombre de la surface : `raised` = niveau 1, les autres = aucune.

`surface none` émet `background: transparent`, `color: inherit`, `box-shadow: none` et les neuf rôles courants à `inherit` : l'élément reprend les rôles de son parent, même quand une variante ou un état annule la surface de son élément de base, dont les rôles sont posés sur le même élément et ne seraient pas hérités ([D-046](decisions.md)). `lift` émet l'ombre du niveau de la surface + 1 (plafond 3).

Dans un même bloc, la couleur donnée par un rôle de `text` l'emporte sur celle de `surface`, quel que soit leur ordre : la `color` de la surface n'est alors pas émise.

## 3. CSS produit

### 3.1 Mode création

```css
@layer vernis.reset, vernis.theme, vernis.components, vernis.raw;

@layer vernis.reset {
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; }
  :where(h1, h2, h3, h4, h5, h6, p, ul, ol, figure, blockquote) { margin: 0; }
  :where(h1, h2, h3, h4, h5, h6, p) { overflow-wrap: break-word; }
  :where(img, svg, video, canvas) { display: block; max-inline-size: 100%; block-size: auto; }
  :where(input, button, textarea, select) { font: inherit; }
  :where(a) { color: var(--v-accent); text-underline-offset: 0.15em; }
  :where(a[class^="v-"], a[class*=" v-"]) { color: inherit; text-decoration: none; }  /* préfixe de la configuration */
  :where(button[class^="v-"], button[class*=" v-"]) { background: none; border: 0; padding: 0; color: inherit; text-align: inherit; }
  :where(ul[class^="v-"], ul[class*=" v-"], ol[…]) { padding: 0; list-style: none; }
  :where(dd[…], fieldset[…], legend[…]) { margin: 0; border: 0; padding: 0; min-inline-size: 0; }
  :where(address[…]) { font-style: normal; }
  :where(table[…]) { border-collapse: collapse; }
  :where(th[…]) { text-align: inherit; }
  /* bloc page */
  body {
    background: var(--v-surface-base-bg); color: var(--v-surface-base-fg);
    font-family: var(--v-font-body); font-size: var(--v-text-m); line-height: var(--v-leading-normal);
  }
}

@layer vernis.theme {
  :root {
    color-scheme: light dark;
    --v-space-m: 1rem;
    --v-text-xl: 1.5625rem;
    --v-radius-m: 8px;
    --v-surface-base-bg: oklch(0.985 0.015 60);
    --v-surface-base-fg: oklch(0.15 0.015 60);
    --v-surface-accent-bg: oklch(0.6 0.13 28);
    --v-surface-accent-fg: oklch(1 0 0);
    /* … toutes les variables du §2.4 */
    --v-bg: var(--v-surface-base-bg);
    --v-fg: var(--v-surface-base-fg);
    /* … */
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-scheme="light"]) { /* valeurs sombres de --v-surface-*, --v-gray-*, --v-shadow-* */ }
  }
  :root[data-scheme="light"] { color-scheme: light; }
  :root[data-scheme="dark"] { color-scheme: dark; /* + les valeurs sombres */ }
}

@layer vernis.components {
  .v-card {
    display: flex; flex-direction: column; gap: var(--v-space-m);
    padding: var(--v-space-l); border-radius: var(--v-radius-m);
    background: var(--v-surface-raised-bg); color: var(--v-surface-raised-fg);
    box-shadow: var(--v-shadow-1);
    --v-bg: var(--v-surface-raised-bg); --v-fg: var(--v-surface-raised-fg);
    --v-muted: var(--v-surface-raised-muted); /* … autres rôles */
  }
  .v-card__title { font-size: var(--v-text-xl); line-height: var(--v-leading-tight); letter-spacing: var(--v-tracking-tight); font-weight: var(--v-weight-strong); }
  .v-card__body  { font-size: var(--v-text-m); line-height: var(--v-leading-normal); letter-spacing: normal; color: var(--v-muted); max-inline-size: var(--v-measure); }
  .v-card--featured {
    background: var(--v-surface-accent-bg); color: var(--v-surface-accent-fg); box-shadow: none;
    --v-bg: var(--v-surface-accent-bg); --v-fg: var(--v-surface-accent-fg);
    --v-muted: var(--v-surface-accent-muted); /* … */
  }
  .v-card:hover { box-shadow: var(--v-shadow-2); }
}
```

Avec `scheme light`, le bloc sombre n'est pas émis et `color-scheme` vaut `light` ; avec `scheme dark`, les valeurs sombres sont émises directement sur `:root` et `color-scheme` vaut `dark`. Avec `scheme auto`, l'attribut `data-scheme` force un mode, `color-scheme` compris.

Un lien du texte courant prend le rôle `accent` de sa surface et reste souligné (WCAG 1.4.1) ; un lien qui porte une classe du programme hérite de la couleur de son composant, sans soulignement ([D-060](decisions.md)). De même, un `<button>` qui porte une classe du programme perd l'aspect gris du navigateur : son composant lui donne sa surface ([D-063](decisions.md)) ; de même, une liste, un `fieldset`, une `legend`, un `dd`, une `address` ou un `<table>` qui porte une classe du programme part sans puces, retrait, cadre, italique ni espace entre cellules. Sans classe, ces éléments sont du texte courant et gardent leur aspect ([D-079](decisions.md)). Le bloc `page` est émis sur `body`, précédé de `font-family: var(--v-font-body)` ; sans bloc `page`, le reset seul est émis. Les blocs `raw` d'un composant vont dans `vernis.raw`, dans l'ordre de la source, sous le sélecteur de l'élément qui les contient. Un `<th>` du programme s'aligne comme un `<td>` et garde son gras, comme un titre ([D-085](decisions.md)).

### 3.2 Mode intégration

```css
@layer vernis.theme, vernis.components, vernis.raw;
@layer vernis.theme { :root { /* uniquement des variables --v-* */ } }
@layer vernis.components { /* … */ }
@layer vernis.raw { /* … */ }

/* blocs target : hors couche, en fin de fichier */
.product-card .price { font-size: var(--v-text-l); font-weight: var(--v-weight-strong); color: var(--v-accent); }
```

- Pas de couche `vernis.reset`, pas de bloc `page`, et la couche thème ne déclare **que des variables `--v-*`** : ni `color-scheme`, ni sélecteur d'élément, pour ne rien changer au site existant.
- Avec `theme from`, la couche thème émet, dans l'ordre : les crans mappés (`--v-space-*`, `--v-text-*`), hauteurs de ligne et graisses, polices (`inherit` sans `map`), arrondis (`--v-radius-full: 9999px` par défaut), ombres claires, durée, courbe et `--v-measure`, puis les `--v-surface-<S>-<R>` (valeurs copiées, `var()` pour `css-vars`, `color-mix(in oklch, …)` pour les dérivations du doc 05 §2.1) et les rôles courants. Pas de rampe `--v-gray-*`, et aucune variable pour un rôle sémantique non mappé. Sans `theme from`, ce sont les valeurs claires du thème généré, rampe comprise ([D-048](decisions.md)).
- Les règles `target` sont émises **hors couche** ([D-026](decisions.md)), pour pouvoir l'emporter sur le CSS existant qu'elles visent (doc 05 §4). Il en va de même en mode création.

### 3.3 Conventions

- Préfixe de classe configurable (`v-` par défaut). Parties : `__nom`. Variantes : `--nom`. Une partie surchargée par une variante : `.v-card--featured .v-card__title`.
- États : `hover` → `:hover` ; `focus` → `:focus-visible` ; `active` → `:active` ; `disabled` → `:disabled, [aria-disabled="true"]` ; `selected` → `[aria-selected="true"], [aria-current]:not([aria-current="false"])` ([D-079](decisions.md)) ; `expanded` → `[aria-expanded="true"], [open]` (un `<details>` ouvert, [D-061](decisions.md)).
- `switch at` se compile sans media query, avec la technique du *switcher* : `flex-wrap: wrap` sur l'élément et `flex-basis: calc((SEUIL - 100%) * 999); flex-grow: 1` sur ses enfants (`> *`).
- `grid min` se compile en `grid-template-columns: repeat(auto-fit, minmax(min(MIN, 100%), 1fr))`.
- `wrap anywhere` : `overflow-wrap: anywhere`. Une longueur `0` est écrite `0px`, que `calc()` et `min()` exigent. Un `raw` d'un `state` va dans `vernis.raw`, après ceux de l'élément, sous le sélecteur de l'état ([D-083](decisions.md)).
- `scroll x` : `overflow-x: auto`. `bullets none` : `list-style: none; padding-inline-start: 0`, ce dernier omis si le bloc a un `pad` sur cet axe. `border … top|bottom|start|end` : `border-block-start`, `border-block-end`, `border-inline-start`, `border-inline-end`. `text … wrap anywhere` : `overflow-wrap: anywhere`.
- `truncate` (une ligne) : `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` ; `truncate lines N` : `display: -webkit-box; -webkit-line-clamp: N; -webkit-box-orient: vertical; overflow: hidden`.
- `interactive` : `cursor: pointer`, `transition` sur `background-color, color, box-shadow, transform` avec `var(--v-duration) var(--v-ease)`, et l'anneau de focus sous `:focus-visible` : `outline: 2px solid var(--v-accent); outline-offset: var(--v-ring-offset)`. La première règle de `vernis.components`, `:where(<éléments interactive>) { --v-ring-offset: 2px }`, la pose sur chaque élément lui-même, qui n'hérite donc jamais de celle d'un parent, et sans spécificité ; `surface S` la remplace par `-4px` sur son propre élément, `surface none` la remet à `2px` ([D-053](decisions.md)). Cela fonctionne sans `@property`, absent de Firefox 113 à 127, qui sont dans nos cibles ([D-070](decisions.md)).
- **Taille minimale** de `interactive` ([D-082](decisions.md)) : `min-block-size` et `min-inline-size` au seuil `tap` effectif du composant, chacun seulement si le contenu reste centré sur cet axe. Sans mise en page, la règle exclut `[type="checkbox"]` et `[type="radio"]` : une case plus haute quitterait la ligne de son texte ([D-084](decisions.md)). Une variante est jugée avec la mise en page de son élément de base.

  | Mise en page de l'élément | Hauteur | Largeur |
  |---|---|---|
  | aucune | oui, avec `align-content: center` (sauf `textarea`) | avec `text … align center` |
  | `row` | avec `align center` | avec `justify center` |
  | `stack` | non | avec `align center` |
  | `grid`, `switch` | non | non |

  Rien avec `ratio` (la forme changerait), dans un `state`, ni sur un `target`, dont les éléments appartiennent au site ; pas de largeur si l'élément déclare un `min` au moins égal au seuil, ou dans une unité relative ; un `min` plus petit (`min 0`) ne l'annule pas. Sur un lien en `display: inline`, dans une phrase, ces propriétés n'ont pas d'effet. En mode intégration, sans reset, `box-sizing: border-box` les accompagne, pour que le padding soit compris.
- Les transitions générées sont neutralisées par `@media (prefers-reduced-motion: reduce)` : un seul bloc à la fin de `vernis.components`, qui liste les éléments `interactive` (et un autre après les règles `target`, s'il y a lieu).
- **Ordre de sortie** : couches dans l'ordre ci-dessus ; dans une couche, les composants dans l'ordre de la source après développement des `use` ; dans un composant : racine, parties, variantes (et leurs parties), états. Aucun tri alphabétique, aucun horodatage, fins de ligne LF.
- **Lightning CSS** : version figée dans `package.json`, cibles fixes Chrome 111, Firefox 113, Safari 16.4 (support d'`oklch`, `color-mix` et `@layer` sans repli). La sortie par défaut est **imprimée par Vernis** dans les formes ci-dessus, car Lightning CSS fusionnerait des règles voisines et réécrirait des valeurs (`calc`, couleurs) ; il valide chaque bloc `raw` et le transpile vers les cibles (imbrication `&`), relit la sortie entière, et la minifie sur `--minify` ([D-044](decisions.md)). Les propriétés émises par Vernis ne demandent aucun préfixe pour ces cibles.
- Une erreur dans un bloc `raw` produit `VRN107`, à la position exacte dans le `.vrn`.

### 3.4 `vernis.map.json`

Relie chaque classe générée et chaque `target` à sa source :

```json
{
  "version": 1,
  "prefix": "v-",
  "classes": {
    "v-card":       { "file": "style/main.vrn", "line": 10, "col": 1, "component": "card" },
    "v-card__body": { "file": "style/main.vrn", "line": 17, "col": 3, "component": "card", "part": "body" }
  },
  "targets": [ { "selector": ".product-card .price", "file": "style/theme.vrn", "line": 30, "col": 1 } ],
  "raw": [ { "component": "hero", "file": "style/main.vrn", "line": 42, "col": 3, "lines": 1 } ]
}
```

Les chemins sont relatifs au dossier de la configuration, avec `/` comme séparateur, sur tous les systèmes. Le vérificateur dispose en plus, en mémoire, du programme résolu avec la position de chaque déclaration, ce qui lui permet de calculer les corrections.

## 4. Le vérificateur

1. Il charge la configuration : pages (fichiers HTML servis par un serveur HTTP local intégré, ou URL d'un serveur de développement), largeurs, modes. Les globs sont résolus puis triés ; un motif qui ne trouve aucun fichier produit `VRN901`.
2. Il lance Chromium avec Playwright, un contexte par combinaison largeur × mode, six contextes à la fois au plus (moins sur une machine qui a moins de cœurs ; le résultat n'en dépend pas, [D-067](decisions.md)). Si Chromium ne démarre pas : `VRN902`, avec la commande d'installation.
3. Pour chaque page : si `inject` est vrai, un script d'initialisation de la page ajoute le CSS compilé en fin de `<head>` dès que le document est analysé (`DOMContentLoaded`), **avant le premier rendu**, sauf si la page référence déjà le fichier `out` ; il charge la page (`load`), attend `document.fonts.ready`, puis amène la page à un **état stable** avant toute mesure, que le CSS soit injecté ou lié : transitions et animations finies terminées (état final), animations infinies annulées (état initial), comme `animations: "disabled"` de Playwright. Aucune mesure ne dépend donc d'une transition (celle de `interactive` comprise) ni du moment où le CSS arrive ([D-051](decisions.md)). Le serveur local répond **depuis la mémoire** à l'adresse de `out` (si `out` est sous `root`) : une page qui lie `dist/vernis.css` reçoit le CSS qui vient d'être compilé. Une réponse HTTP d'erreur produit `VRN901`. Avec `waitFor` (§7), il attend d'abord le contenu rendu par JavaScript.
4. Il exécute les mesures de chaque garantie (script injecté, et axe-core appelé directement dans la page, [D-070](decisions.md)), dans le périmètre défini au doc 03 §3.4 ; puis le contraste des états (doc 03 §3.3) et le balayage de `fits` (doc 03 §3.1).
   - **Page sans le CSS compilé** : si aucune feuille de style de la page ne contient le CSS de Vernis (ni lien vers `out`, ni CSS regroupé par un outil de build), `check` l'injecte pour mesurer, mais la page serait sans style en production. En mode création : avertissement `VRN407`, avec en correction le `<link>` à ajouter dans le `<head>`. En mode intégration, où le CSS peut passer par le site : seulement compté dans `summary.injected` ([D-069](decisions.md)).
   - **Problèmes de la page** : erreurs JavaScript, requêtes en échec et réponses ≥ 400 sont regroupées en un avertissement `VRN904` par page ([D-070](decisions.md)). Le même avertissement suggère `waitFor` quand la page change encore après sa mesure : une visite par page compare, une seconde plus tard, le nombre d'éléments et la largeur du contenu ([D-078](decisions.md)).
5. Il relie chaque échec à sa source grâce à `vernis.map.json` : l'élément, ou son plus proche ancêtre, qui porte une classe connue (une classe de partie de préférence, sinon celle du composant ; la variante est lue sur la racine du composant) ou qu'un `target` sélectionne. Les garanties appliquées sont celles de ce composant ou de ce `target` ; sans propriétaire, celles de `page` (`defaults` + `policy`). La position (`source`) du diagnostic est celle de la **déclaration que modifie la première correction** quand elle appartient à cet élément (`pad`, `text`, `row`…), sinon celle de l'élément dans la map ([D-047](decisions.md)).
6. Il **regroupe** les échecs identiques — même règle, même élément source (même classe ou même `target` ; à défaut, même sélecteur) — entre pages, largeurs, modes et éléments. Le diagnostic garde la mesure la plus défavorable, `where` (pages, sélecteur du pire cas, largeurs, modes) et `occurrences`. L'ordre ne dépend pas de l'ordre de fin des visites.
7. Il calcule les **suggestions de correction** de chaque groupe, à partir de toutes ses mesures : pour `tap`, la plus petite largeur et la plus petite hauteur ; pour `contrast`, chaque fond mesuré ; pour `fits`, la plus grande largeur de contenu. Sans correction, le message dit où chercher la cause (bloc `raw`, CSS de la page, élément sans classe) ; pour `contrast`, un élément qui a déjà une `surface` n'est pas invité à en ajouter une : le message dit que les couleurs mesurées ne sont pas celles compilées (CSS de la page qui les remplace, ou CSS de Vernis non chargé).
8. Avec `--screenshots <dossier>`, il enregistre une capture pleine page par page, largeur et mode (`<page>-<largeur>-<mode>.png`, voir §6) ; deux pages qui donneraient le même nom reçoivent un suffixe (`a_b`, `a_b-2`).
9. Une classe préfixée absente de la map produit `VRN403`, positionné dans le fichier HTML ; un composant dont aucune classe n'apparaît dans les pages vérifiées produit l'avertissement `VRN404`.

`vernis audit` reprend les mêmes mesures sans source compilée : toute la page dans le périmètre, pas d'injection, diagnostics sans `source`. Sans map, `known-classes` ne s'y applique pas : toute classe préfixée y serait inconnue ([D-048](decisions.md)). La configuration y est facultative ; les pages viennent de `--pages` (et des arguments qui suivent) ou de `pages`. **Racine du serveur** ([D-057](decisions.md)) : si une page donnée par `--pages` (ou, sans configuration, une page quelconque) est hors de `root`, le serveur local sert depuis le dossier le plus profond qui contient toutes les pages et les fichiers existants qu'elles citent par un `href` ou un `src` relatif (`../css/site.css`) ; les pages de `pages` d'une configuration restent soumises à `root`. **Garanties appliquées** ([D-050](decisions.md)) : si une configuration est fournie et que son fichier `entry` existe, le programme est lu et résolu (étapes 1 à 4, sans compilation) et chaque élément reçoit le jeu de `page`, c'est-à-dire les `defaults` puis le plancher de la `policy` (`text >= 14px`, `contrast AAA`…, seuils en crans calculés sur le thème du programme) ; une erreur qui arrête la résolution (syntaxe, schéma, thème introuvable) arrête `audit` avec ses diagnostics. Sinon (pas de configuration, ou `entry` encore absent : on audite avant d'écrire le premier `.vrn`), c'est le jeu intégré, avec le thème par défaut pour `text >= xs`. `summary.rules` indique le jeu appliqué : `"built-in"` ou le chemin de `entry`. Les `ensures` des composants ne s'appliquent pas, faute de map pour rattacher les éléments.

**Réglages propres à `audit`** ([D-095](decisions.md)) :

- **Modes** : clair **et** sombre, quelle que soit la page. `--schemes light` n'en garde qu'un.
- **Seuils** : `--contrast AA|AAA|N`, `--fits <min>..<max>`, `--tap <px>`, `--text <px>`, ou les mêmes clés dans la configuration (§7). Ordre : options, puis clés de la configuration, puis `defaults` et `policy` de `entry`, puis jeu intégré. `summary.thresholds` donne les seuils appliqués.
- **Taille tactile** : sans seuil demandé, une erreur sous 24 px (WCAG AA) et un avertissement sous 44 px. Un seuil demandé est appliqué tel quel.
- **Exceptions** : `ignore`, avec une raison obligatoire. Une exception vaut pour les éléments que désigne le sélecteur et leur contenu, et pour une seule règle. `summary.ignored` et une ligne `ignored …` les comptent, même celles qui ne servent plus.
- **Fausses alertes** : sur une page dont l'intention est inconnue, `fits` et `tap` ne signalent que ce qui gêne (doc 03 §3.1 et §3.2). `check` reste strict.

### Suggestions de correction (v0)

Une correction est une liste de modifications de texte (§5) avec un `label` et, quand on sait le calculer, un `result`. Les suggestions sont classées : **la première s'applique telle quelle** et fait disparaître le diagnostic (test en boucle fermée de J6, doc 06 §6.1) ; les suivantes sont des variantes ([D-047](decisions.md)).

| Échec | Suggestions, dans l'ordre |
|---|---|
| `contrast` | 1. le rôle `fg` au lieu du rôle déclaré (`muted`, `accent`…), si son contraste, calculé depuis le thème sur **chaque fond mesuré**, atteint le seuil (`result` : `contrast 11.76`, calculé avec le `--v-fg` que la sonde lit sur l'élément, surface d'un parent comprise) ; 2. une `surface` sur l'élément, la plus proche du fond mesuré (distance OKLCH) parmi les surfaces sans ombre (jamais `raised`, dont l'ombre change plus que les couleurs), dont le thème garantit les rôles (`result` : contraste calculé). Pas de surface si l'élément en a déjà une ou si un bloc `raw` fixe ses couleurs, le sien ou celui du composant (ou de la variante) d'une partie : le message désigne alors ce `raw`, ou, pour un élément qui a déjà une `surface`, le CSS de la page qui remplace ses couleurs et le chargement du CSS compilé (lien vers `out` ou `inject`) |
| `fits` | 1. `row … wrap` ; 2. remplacer `row` par `switch at <largeur du contenu>` (même `gap`) ; pour un enfant trop large à lui seul et qui porte une classe : remplacer son `width L` par `max L`, ou abaisser son `min` à la largeur disponible ; pour un texte trop long d'un seul tenant (mot long, URL) : `text … wrap anywhere`, qui garde tout le texte, puis `truncate`. Relever `switch at`, réduire `grid min` ou ajouter `measure` ne supprime jamais un débordement (un *switcher* passe toujours à la ligne, `grid min` se compile en `min(MIN, 100%)`, `measure` est une largeur maximale) : ces suggestions ne sont pas proposées |
| `tap` | le plus petit `pad` (ou `pad y`) qui atteint le seuil, calculé à partir de la plus petite largeur et de la plus petite hauteur du groupe (celles qu'annoncent le message et `measured`) ; l'axe déjà assez grand garde sa valeur ; une largeur fixe (`width LENGTH`) ne grandit pas avec le padding (`border-box`) : la correction la porte au seuil. `result` : la taille que donnent les crans retenus ([D-067](decisions.md)) |
| `text >=` | la plus petite taille de l'échelle qui atteint le seuil ; aucune correction si la taille déclarée l'atteint déjà (la cause est alors un `raw` ou le CSS de la page, et le message le dit) |
| `distinct` | `border strong` sur l'élément (ou sur sa variante, si c'est elle qui pose la surface), quand son contraste avec les fonds mesurés atteint le seuil ; rien si la bordure vient d'un `raw` |
| page sans le CSS compilé | ajouter le `<link>` vers `out`, relatif à la page, avant `</head>` |
| `only-theme-values` | le cran le plus proche en px, ou le rôle de texte le plus proche dans OKLCH (valeurs claires sur `base`) |
| `known-classes` | la classe connue la plus proche (distance d'édition), remplacée dans le fichier HTML |
| règles de `policy` | la valeur autorisée la plus proche (`result` : sa valeur en px pour `space`, `text` et `radius`) |
| `reduced-motion` (`raw`) | ajouter en fin de bloc `@media (prefers-reduced-motion: reduce) { transition: none; animation: none; }` |
| `focus-visible` (`raw`) | supprimer toute la déclaration qui retire l'anneau, jusqu'au `;` (`outline: 0 solid red;`) ; rien pour `VRN408`, dont Vernis ne connaît pas la valeur |
| affaiblissement sans `relax` | insérer `relax <règle> "<reason>"` avant la déclaration (la raison est à écrire) |
| `relax` sans raison | ajouter `"<reason>"` (la raison est à écrire) |
| `relax` d'une règle de `policy` | supprimer le `relax` |
| garantie plus stricte que le thème | passer le thème en `contrast AAA` |
| token inconnu dans `map` (`VRN302`) | le nom de token le plus proche dans le fichier |
| rôle ou cran non mappé (`VRN303`) | quand un seul token candidat se détache (même type, nom de la même famille), ajouter `map <token> -> <cible>` en fin de bloc `theme from` |
| bloc `page` en intégration (`VRN212`) | supprimer le bloc |
| `css-budget`, `raw max` | pas de correction automatique : la liste des composants les plus lourds |
| syntaxe et schéma | caractère invalide (`VRN100`) : le supprimer ; `#` sans espace : en faire un commentaire ; chaîne non fermée (`VRN101`) : `"` en fin de ligne ; bloc ou `raw` non fermé (`VRN102`) : les `}` manquants en fin de fichier ; unité inconnue (`VRN104`) : conversion en px des unités absolues (`16pt` → `21.33px`) ou unité la plus proche (`16rme` → `16rem`) ; mot-clé ou valeur inconnus (`VRN200`, `VRN201`, `VRN300`) : le plus proche ; nombre ou longueur hors de sa plage (`hue 360.5`, `base 0px`) : la borne la plus proche ; forme d'un autre contexte (`text >= 14px` dans un composant, `VRN201`) : le message dit où elle s'écrit, et la correction l'entoure de `ensures { … }` quand le bloc l'admet ; nom qui contient `--` ou `__` (`VRN201`) : le même nom avec un seul `-` ([D-067](decisions.md)) ; argument requis manquant (`VRN202`) : la valeur de l'exemple du schéma (`switch at 48rem`) ; définition dupliquée (`VRN203`) : renommer en `<nom>-2` ; nom réservé (`VRN204`) : renommer en `<nom>-block` ; cycle de `use` (`VRN206`) : supprimer le `use` qui ferme le cycle ; partie inconnue d'une variante (`VRN208`) : la partie la plus proche, sinon déclarer `part <nom> { }` dans le composant ; `color` dans un bloc de style (`VRN209`) : `text <rôle>`, le rôle écrit, ou pour une couleur littérale le rôle du thème le plus proche ([D-059](decisions.md)) |

## 5. Diagnostics

Tous les messages, qu'ils viennent du parseur, de la résolution, du thème, des garanties ou de la configuration, partagent **le même format** ([D-022](decisions.md)). Les textes (`message`, `label`) sont **en anglais** ([D-001](decisions.md)).

```json
{
  "code": "VRN500",
  "severity": "error",
  "rule": "contrast",
  "message": "Text contrast 3.8 is below 4.5 in dark mode.",
  "component": "card",
  "part": "body",
  "variant": "featured",
  "source": { "file": "style/main.vrn", "line": 17, "col": 18 },
  "where": {
    "pages": ["index.html"],
    "selector": ".v-card--featured .v-card__body",
    "viewports": [320, 1440],
    "schemes": ["dark"]
  },
  "occurrences": 2,
  "measured": 3.8,
  "expected": ">= 4.5",
  "fix": [
    {
      "label": "Use role fg instead of muted",
      "result": "contrast 7.1",
      "edits": [
        {
          "file": "style/main.vrn",
          "range": { "start": { "line": 17, "col": 25 }, "end": { "line": 17, "col": 30 } },
          "newText": "fg"
        }
      ]
    }
  ]
}
```

- `code`, `severity`, `rule`, `message` sont toujours présents. `source` l'est dès qu'une position existe (absent pour `audit` sans source et pour certaines erreurs de configuration). `where` et `occurrences` ne figurent que pour les garanties de rendu ; `measured` et `expected`, pour les garanties qui mesurent une valeur (rendu, et `css-budget`).
- `fix` est une liste (éventuellement vide) de corrections, la plus sûre en premier. Chaque correction a un `label` (ce qu'elle fait, en une phrase), un `result` quand il se calcule (`contrast 7.1`, `m = 16px`, `about 44×44px`) et une ou plusieurs **modifications de texte** : un fichier (`.vrn`, ou la page HTML pour `known-classes`), une plage (`start` inclus, `end` exclu, lignes et colonnes à partir de 1) et le texte qui la remplace. Une plage vide est une insertion. Appliquer toutes les `edits` de la première correction, de la fin du fichier vers le début, doit suffire (test en boucle fermée de J6).
- Les clés d'un diagnostic sortent dans l'ordre de l'exemple ci-dessus.

### Catalogue des codes

Les codes sont **stables** : un code publié ne change jamais de sens. `VRN406` est émis une fois par fichier, au premier bloc `raw`, avec le nombre de lignes et la position de chaque bloc ([D-086](decisions.md)). Le catalogue est défini dans `src/schema/diagnostics.ts`, dont dérivent la documentation et les tests.

| Plage | Famille | Codes initiaux |
|---|---|---|
| `VRN1xx` | syntaxe | 100 caractère ou mot invalide · 101 chaîne non fermée · 102 bloc ou `raw` non fermé · 103 lexème inattendu · 104 unité inconnue · 105 fonctionnalité v1 · 107 CSS invalide dans `raw` |
| `VRN2xx` | résolution et schéma | 200 mot-clé inconnu dans ce contexte (avec le plus proche) · 201 argument invalide · 202 argument requis manquant · 203 définition dupliquée (composant, partie, variante) · 204 nom réservé · 205 fichier `use` introuvable · 206 cycle de `use` · 207 bloc unique en double · 208 partie inconnue surchargée · 209 élément interdit dans ce contexte · 210 `relax` sans raison, ou affaiblissement sans `relax` · 211 `relax` d'une règle de `policy` · 212 bloc `page` ignoré (intégration, avertissement) · 213 chemin de `use` ou de `theme from` hors du dossier de la configuration (avertissement) · 214 sélecteur de `target` global en mode intégration |
| `VRN3xx` | thème et import | 300 paramètre de thème invalide · 301 cible de contraste inatteignable · 302 fichier de tokens introuvable ou invalide · 303 rôle ou cran non mappé (avec candidats) · 304 contraste insuffisant dans le design system importé (avertissement) · 305 garantie plus stricte que le thème (avertissement) |
| `VRN4xx` | garanties statiques et de projet | 400 `only-theme-values` · 401 `reduced-motion` · 402 `css-budget` · 403 classe inconnue · 404 composant inutilisé (avertissement) · 405 `focus-visible` · 406 usage de `raw` (avertissement) · 407 page qui ne charge pas le CSS compilé (avertissement) · 408 anneau de focus qui dépend d'une variable (avertissement) |
| `VRN5xx` | garanties de rendu | 500 `contrast` · 501 `contrast-unverified` (avertissement) · 502 `fits` · 503 `tap` · 504 `text >=` · 505 `distinct` · 506 `keyboard-scroll` (avertissement, `audit` seul) |
| `VRN6xx` | politiques | 600 restriction d'échelle · 601 réservation · 602 `raw max` |
| `VRN9xx` | configuration, E/S, interne | 900 configuration invalide · 901 page inaccessible · 902 échec du navigateur · 903 erreur interne · 904 problème d'une page pendant la vérification (avertissement) |

### Sortie

`--format json` renvoie **un objet** :

```json
{
  "version": 1,
  "ok": false,
  "summary": {
    "errors": 1, "warnings": 2,
    "pages": 3, "viewports": [320, 375, 768, 1024, 1440, 1920], "schemes": ["light", "dark"],
    "raw": { "blocks": 1, "lines": 1 },
    "relaxed": [
      { "rule": "fits", "owner": "carousel", "reason": "intentional horizontal scroll", "source": { "file": "style/main.vrn", "line": 31, "col": 13 } }
    ],
    "outsideScope": 4,
    "fitsWidths": 24, "injected": 0, "unmeasured": { "iframes": 1, "shadowRoots": 0 },
    "truncated": false
  },
  "diagnostics": [ /* … */ ]
}
```

Le format texte par défaut en est une version condensée, en anglais :

```text
error VRN500 contrast  card.body (variant featured)  style/main.vrn:17:18
  measured 3.8, expected >= 4.5 — dark, 320px and 1440px
  fix: Use role fg instead of muted (contrast 7.1)
✗ 1 error, 0 warnings
```

- `summary` compte **tous** les diagnostics (`errors`, `warnings`), même ceux que `--max-errors` ne liste pas. `build` y ajoute `out`, `bytes`, `raw` et `relaxed` ; `accent` (`asked`, `used`) y figure quand la couleur de marque a dû être déplacée ; `check` ajoute `pages`, `viewports`, `schemes`, `outsideScope`, `fitsWidths`, `injected` et `unmeasured`, et `fixes` avec `--fix` (§6) ; `audit` ajoute `rules` (jeu de garanties appliqué, §4) puis les mêmes clés que `check`.
- `summary.relaxed` liste chaque garantie relâchée par `relax` : règle, propriétaire (`defaults`, composant ou `target "<sélecteur>"`), **raison** et position ; `defaults` d'abord, puis composants et `target` dans l'ordre de la source (doc 03 §1, [D-047](decisions.md)).
- Format texte, ligne par ligne : (1) gravité, code, règle, propriétaire, position (`fichier:ligne:col` ; pour `audit`, la page et le sélecteur) ; (2) pour une garantie de rendu, `measured …, expected … — <pages si plusieurs>, <modes>, <largeurs>` (`every width` quand toutes échouent), sinon le message ; (3) `fix: <label> (<result>)` pour la première correction ; sans correction, une garantie de rendu y affiche ce que son message ajoute à la mesure (la phrase qui dit où chercher), ou le message entier s'il tient en une phrase ([D-067](decisions.md)). Viennent ensuite `wrote …`, `checked …`, une ligne `relaxed <règle> in <propriétaire>: "<raison>"  <position>` par garantie relâchée, et le décompte (`✓`/`✗`, et le nombre de diagnostics non affichés).

Règles de rédaction :

- Un diagnostic tient en **trois lignes** au plus au format texte.
- La première suggestion doit être **directement applicable**.
- **Ordre déterministe** : erreurs puis avertissements, puis nombre d'occurrences décroissant, puis fichier, ligne, colonne et code (chaînes comparées par points de code, indépendamment de la langue du système).
- Au maximum **20 diagnostics** par exécution (option `--max-errors N`, entier ≥ 0 ; une autre valeur est une erreur d'usage, code 2) ; `summary.truncated` indique s'il en reste.
- `--strict` : un avertissement fait aussi échouer (`ok: false`, code 1).
- Le message nomme l'élément (`card.body`), la valeur fautive entre accents graves et, sans correction automatique, la cause probable.

## 6. Interface en ligne de commande

| Commande | Rôle | v0 |
|---|---|---|
| `vernis init [--hue N --mood M]` | crée `vernis.config.json`, un `style/main.vrn` de départ et, si le dossier n'a aucune page `.html`, un `index.html` qui utilise ses classes et passe `check` ; n'écrase jamais un fichier ([D-058](decisions.md)) | ✅ |
| `vernis build` | compile (étapes 1 à 6) | ✅ |
| `vernis check` | compile, affiche les pages et vérifie (étapes 1 à 8) | ✅ |
| `vernis audit --pages …` | vérifie des pages existantes **sans source `.vrn` compilée** : garanties de rendu (`contrast`, `fits`, `tap`, `text >=`), avec le jeu intégré ou, si la configuration a un `entry` existant, ses `defaults` et les règles de sa `policy` mesurables sur le rendu (§4) ; tous les éléments sont dans le périmètre | ✅ |
| `vernis explore` | galerie de variantes valides | v1 |
| `vernis watch` | recompile et revérifie à chaque modification | v1 |

Options communes : `--format text|json`, `--strict`, `--max-errors N`, `--config <fichier>`.
Options de `check` et `audit` : `--pages <url|glob>…` (remplace `pages` de la configuration), `--screenshots <dossier>`.
Options de `build` et `check` : `--minify`.
Options de `check` : `--fix`, `--fix-html`.

**`check --fix`** ([D-071](decisions.md)) applique la première correction du premier diagnostic, revérifie, et recommence :

- une correction qui contient `<reason>` n'est jamais appliquée : seul l'auteur connaît la raison ;
- une correction n'est gardée que si le nombre d'erreurs **diminue** ; sinon les fichiers sont remis dans leur état et la correction n'est plus tentée. La boucle se termine donc toujours, et s'arrête au plus tard après 50 essais ;
- seuls les fichiers `.vrn` du projet sont modifiés ; `--fix-html` ajoute les pages HTML ; rien n'est écrit hors du dossier de la configuration ;
- si la vérification d'un essai échoue (navigateur arrêté, disque plein) ou est interrompue (Ctrl+C), les sources retrouvent leur texte d'avant l'essai ; les corrections déjà validées restent, et le rapport d'échec les liste ([D-076](decisions.md)). Le CSS compilé peut dater de l'essai jusqu'au prochain `build` ;
- les avertissements ne sont corrigés qu'avec `--strict` ;
- la boucle épuise d'abord les règles statiques, sans navigateur ; les fins de ligne et le BOM des fichiers sont conservés ;
- `summary.fixes` liste chaque essai (code, libellé, fichier, ligne, gardé ou non), et le format texte une ligne `fixed …` ou `undone …`. Les diagnostics et le code de sortie décrivent les fichiers tels qu'ils sont laissés.

Sans `--config`, la commande cherche `vernis.config.json` dans le dossier courant.

Codes de sortie : `0` aucune erreur · `1` au moins une garantie violée (ou un avertissement avec `--strict`) · `2` erreur de syntaxe, de résolution, de paramètre de thème ou de configuration (`VRN1xx`, `VRN2xx`, `VRN300`, `VRN9xx`) : le pipeline s'arrête, rien n'est écrit. `VRN300` est l'erreur de schéma d'un paramètre de thème, la même faute que `VRN201` dans un composant ([D-067](decisions.md)).

Fichiers produits, dans le dossier de `out` : le CSS, `vernis.map.json` et, pour `check`, `vernis-report.json` (même contenu que `--format json`, sans la limite `--max-errors`). Captures : `<dossier>/<page>-<largeur>-<mode>.png`, où `<page>` est le chemin de la page sans extension, `/` remplacé par `_`.

## 7. Configuration

```json
{
  "entry": "style/main.vrn",
  "out": "dist/vernis.css",
  "mode": "create",
  "prefix": "v-",
  "root": ".",
  "pages": ["dist/**/*.html"],
  "viewports": [320, 375, 768, 1024, 1440, 1920],
  "viewportHeight": 800,
  "schemes": ["light", "dark"],
  "inject": true
}
```

`waitFor` n'a pas de valeur par défaut.

| Clé | Type | Défaut | Rôle |
|---|---|---|---|
| `entry` | chemin | — (requis pour `build` et `check`, facultatif pour `audit`) | fichier `.vrn` d'entrée |
| `out` | chemin | `dist/vernis.css` | CSS produit |
| `mode` | `"create"` \| `"integrate"` | `"create"` | mode création ou intégration |
| `prefix` | chaîne | `"v-"` | préfixe des classes |
| `root` | chemin | `"."` | racine du serveur HTTP local qui sert les pages-fichiers |
| `pages` | liste de globs ou d'URL | `[]` | pages vérifiées |
| `viewports` | liste d'entiers | `[320, 375, 768, 1024, 1440, 1920]` | largeurs testées |
| `viewportHeight` | entier | `800` | hauteur de la fenêtre |
| `schemes` | liste parmi `light`, `dark` | création : selon `scheme` du thème (`auto` → les deux) ; intégration : `["light"]` ; `audit` : les deux | modes testés |
| `inject` | booléen | `true` | injecter le CSS dans les pages qui ne le référencent pas |
| `waitFor` | sélecteur CSS, ou durée de 1 à 30 000 ms | — | ce qu'il faut attendre avant de mesurer une page rendue par JavaScript ; un sélecteur absent après 10 s produit `VRN901` ([D-070](decisions.md)) |
| `contrast`, `fits`, `tap`, `text` | `"AA"`, `"375..1440"`, `24`, `12` | jeu intégré | seuils, **pour `audit` seulement** ([D-095](decisions.md)) |
| `ignore` | liste de `{ "selector", "rule", "reason" }` | `[]` | exceptions, **pour `audit` seulement** ; `rule` : `contrast`, `fits`, `tap` ou `text` |

- Les clés propres à `audit` sont refusées par `build` et `check` (`VRN900`), au lieu d'être ignorées en silence : avec des sources `.vrn`, un seuil s'écrit dans `defaults` et une exception avec `relax`.
- Tous les chemins sont **relatifs au dossier du fichier de configuration**.
- Les globs sont résolus depuis ce dossier ; chaque fichier trouvé doit se trouver sous `root` et il est servi à `http://127.0.0.1:<port>/<chemin relatif à root>` (jamais en `file://`, pour que polices et requêtes se comportent comme en production).
- Une URL (`"http://localhost:8000/produit/42"`) est chargée telle quelle : c'est le cas courant du mode intégration.
- Le serveur local répond `400` à une URL mal encodée (`/%E0%A4%A`), `403` à un chemin hors de `root`, `404` à un fichier absent et `500` à toute autre erreur : une requête de la page ne peut jamais arrêter `check` ni `audit` ([D-051](decisions.md)).
- `out` hors du dossier de la configuration produit l'avertissement `VRN213`, comme `use` et `theme from`. Une erreur de lecture ou d'écriture (dossier au lieu d'un fichier, droits) produit `VRN900` et le code 2, jamais une pile d'appels ([D-070](decisions.md)).
- Une configuration invalide (clé inconnue, type erroné, fichier hors de `root`) produit `VRN900`, avec la clé fautive.

## 8. Objectifs de performance (prototype)

- `vernis build` : moins de 200 ms pour 50 composants.
- `vernis check` : moins de 15 s pour 10 pages × 6 largeurs × 2 modes, sur un portable récent. Mesuré le 22 décembre 2026 sur le poste de développement : 11,8 s, états, balayage de `fits` et attente du contenu tardif compris.
