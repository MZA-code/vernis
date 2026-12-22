# 02 — Le langage

> Les mots-clés sont en anglais (principe 8). Les éléments marqués **(v1)** sont décrits pour cadrer la conception, mais ne font pas partie du prototype v0 : le parseur v0 les **reconnaît et les refuse** avec l'erreur `VRN105` (voir §11 et [D-009](decisions.md)).

## 1. Un premier exemple

```vrn
theme {
  hue 28
  mood warm
  contrast AA
  scale 1.25
  density comfy
  radius soft
}

card {
  stack gap m
  pad l
  surface raised
  radius m

  part title   { text xl strong }
  part body    { text m muted; measure }
  part actions { row gap s justify end }

  variant featured { surface accent }
  state hover { lift }

  ensures { tap >= 44px }
}
```

HTML correspondant (quel que soit le moteur de template) :

```html
<article class="v-card v-card--featured">
  <h3 class="v-card__title">Offre de lancement</h3>
  <p class="v-card__body">Une description qui peut être longue…</p>
  <div class="v-card__actions"><a class="v-button" href="/go">Commencer</a></div>
</article>
```

> `v-button` est défini dans un autre fichier (voir l'exemple §10). Dans un projet réel, une classe `v-*` inconnue déclenche l'erreur `known-classes`.

## 2. Structure d'un fichier

Un fichier `.vrn` contient des **blocs de premier niveau** :

| Bloc | Rôle | Nombre |
|---|---|---|
| `theme { }` | paramètres du thème généré (mode création) | au plus 1 par programme |
| `theme from "<fichier>" format <f> { }` | thème importé depuis des tokens existants (mode intégration, voir doc 05) ; chemin relatif au fichier qui le contient | au plus 1, exclusif avec `theme { }` |
| `policy { }` | règles globales non négociables (design system) | au plus 1 |
| `defaults { }` | garanties appliquées par défaut à chaque composant | au plus 1 |
| `page { }` | styles de base de la page : fond, texte (ignoré en mode intégration, avec un avertissement) | au plus 1 |
| `<nom> { }` | un composant, qui produit la classe `.v-<nom>` | un par nom |
| `target "<sélecteur>" { }` | styles appliqués à un sélecteur existant (voir doc 05 §4) ; en mode intégration, sélecteur ciblé par une classe, un id ou un attribut `data-*`, jamais `html`, `body` ni `:root` (`VRN214`) | libre |
| `use "<fichier>.vrn"` | inclut un autre fichier | libre |

Le **programme** est l'ensemble des fichiers atteints depuis `entry` (configuration) en suivant les `use`. Les limites « au plus 1 » valent pour le programme entier.

### `use`

- Le chemin est relatif au fichier qui contient le `use`, avec l'extension `.vrn` obligatoire et `/` comme séparateur. Un chemin absolu (`/x.vrn`, `C:/x.vrn`) produit `VRN201` ; un chemin qui sort du dossier de la configuration, l'avertissement `VRN213` : la map et le rapport citeraient un chemin hors du projet ([D-067](decisions.md)). Même règle pour `theme from` (`VRN302` pour un chemin absolu).
- Les fichiers sont développés en **profondeur d'abord**, à l'endroit du `use`. Un fichier déjà inclus n'est pas inclus deux fois.
- Un cycle (`a` inclut `b` qui inclut `a`) est une erreur (`VRN206`), comme un fichier introuvable (`VRN205`).
- Un composant défini deux fois dans le programme est une erreur (`VRN203`), même dans deux fichiers différents.

## 3. Règles lexicales

Le texte source est en UTF-8. Un BOM initial est ignoré. Les fins de ligne `\n` et `\r\n` sont acceptées. Les positions sont exprimées en **ligne et colonne à partir de 1**, la colonne étant comptée en points de code (une tabulation compte pour une colonne).

Le lexer reconnaît d'abord les symboles `{`, `}`, `;`, `->`, `>=`, `<=`, `"`, `#` et les fins de ligne. Partout ailleurs, il lit des **mots** : des suites maximales de caractères parmi `A-Z a-z 0-9 _ . * % / -`. Chaque mot est ensuite classé, dans cet ordre :

| Lexème | Forme | Exemples |
|---|---|---|
| `RANGE` | nombre `..` nombre | `320..1920` |
| `RATIO` | nombre `/` nombre | `16/9`, `1/1` |
| `NUMBER` | `[0-9]+(\.[0-9]+)?` | `28`, `1.25`, `0` |
| `LENGTH` | nombre suivi d'une unité parmi `px rem em ch vw vh svh dvh %` | `16rem`, `65ch`, `44px`, `100%` ; `0` seul est accepté, sans unité ([D-083](decisions.md)) |
| `BYTES` | nombre suivi de `kb` (1 kb = 1 000 octets) | `30kb` |
| `PATH` | segments `[A-Za-z0-9_-]+` séparés par `.`, le dernier pouvant être `*` | `color.brand.600`, `spacing.*`, `space.m` |
| `IDENT` | `[A-Za-z0-9][A-Za-z0-9-]*`, sensible à la casse | `stack`, `2xl`, `AA`, `only-theme-values` |

Un mot qui ne correspond à aucune forme produit `VRN100`. Un `IDENT` qui commence par un chiffre et n'est pas une valeur d'échelle connue (par exemple `16pt`) produit `VRN104` (unité inconnue), avec la liste des unités admises.

Autres lexèmes :

- `STRING` : `"…"` sur une seule ligne, avec les échappements `\"` et `\\`.
- `HEX` : `#` immédiatement suivi de 3 à 8 chiffres hexadécimaux, puis d'une fin de mot (`#333`, `#6b7280`). Il n'est admis que pour la couleur de marque du thème (`accent #0b6e4f`, §9). Ailleurs, il n'existe que pour produire un diagnostic utile : une couleur littérale est refusée par `only-theme-values` (`VRN400`), avec le rôle le plus proche en suggestion.
- **Commentaire** : `#` suivi d'une espace, d'une tabulation, d'un autre `#` ou de la fin de ligne, jusqu'à la fin de la ligne. Tout autre `#` qui n'est pas un `HEX` produit `VRN100`.
- `COMPARATOR` : `>=`, `<=`.
- `ARROW` : `->`, entouré d'espaces.
- `{`, `}`, `;`, et `NEWLINE`.
- `RAW_CSS` : voir §7.

Les déclarations et les éléments d'un bloc sont séparés par un **retour à la ligne** ou un **`;`**. Les séparateurs peuvent se répéter (lignes vides, `;` final).

## 4. Déclarations et contextes

Une déclaration est un **mot-clé suivi d'arguments**. Les arguments sont soit **positionnels** (`text xl strong`), soit des **paires clé-valeur**, sans signe égal (`stack gap m align center`). L'ordre des arguments est libre lorsqu'il n'y a pas d'ambiguïté ; le schéma refuse les signatures où il y en aurait.

Un même mot-clé peut avoir **une signature différente selon le contexte** : `radius soft` (thème), `radius m` (composant), `radius only s m` (politique). La signature de chaque mot-clé est donc définie **par contexte** dans le schéma unique (`src/schema/`), dont dérivent le parseur, la documentation et la *skill* destinée aux agents (forme d'une entrée : doc 08 §3).

Contextes : `theme`, `fonts` (le bloc `fonts { }` du thème), `theme-from`, `policy`, `defaults` (le bloc `ensures` de `defaults`), `ensures`, `page`, `component`, `part`, `variant`, `state`, `target`.

### Ce que chaque bloc peut contenir

| Bloc | Contenu autorisé |
|---|---|
| `theme` | paramètres du thème (§9) |
| `theme from` | `map` (doc 05 §2) |
| `policy` | garanties (doc 03 §3) et règles de politique (doc 03 §5) |
| `defaults` | un bloc `ensures` |
| `page` | `surface`, `text` |
| composant | déclarations de style, `part`, `variant`, `state`, `ensures`, `raw` |
| `part` | déclarations de style, `state`, `raw` |
| `variant` | déclarations de style, `state`, `raw`, et des `part` **déjà déclarées** dans le composant, pour les surcharger |
| `state` | déclarations de style, `raw` |
| `target` | déclarations de style, `state`, `ensures`, `raw` |
| `ensures` | garanties et `relax` (doc 03) |

Un élément placé ailleurs produit `VRN209` ; une `part` surchargée par un `variant` mais absente du composant produit `VRN208`.

### Noms réservés

Un composant ne peut pas porter le nom d'un bloc ou d'un mot-clé du langage (`theme`, `policy`, `defaults`, `page`, `target`, `use`, `part`, `variant`, `state`, `ensures`, `raw`, `when`, `explore`, ni aucun mot-clé du schéma comme `stack`, `text`, `grid`, `center`…). Seule exception : `wrap`, nom de composant courant ([D-083](decisions.md)). Sinon : `VRN204`, avec un nom de remplacement suggéré (`text` → `text-block`).

Un nom de composant, de partie ou de variante ne contient ni `--` ni `__`, qui séparent variantes et parties dans les classes : le composant `a--b` produirait la classe de la variante `b` de `a`. Sinon : `VRN201`, avec le nom où chaque suite de `-` ou de `_` devient un seul `-` ([D-067](decisions.md)).

## 5. Échelles du thème

| Échelle | Valeurs |
|---|---|
| `SPACE` (espacements) | `0` `3xs` `2xs` `xs` `s` `m` `l` `xl` `2xl` `3xl` |
| `SIZE` (texte) | `xs` `s` `m` `l` `xl` `2xl` `3xl` `4xl` |
| `RADIUS` | `none` `s` `m` `l` `full` |
| `ROLE` (rôles de couleur) | `fg` `muted` `accent` `success` `warning` `danger` |
| `SURFACE` | `base` `raised` `sunken` `accent` `accent2` `accent3` `accent4` `accent5` `inverse` `success` `warning` `danger` `none` |

Les valeurs numériques de chaque cran sont définies au doc 04 §2.

**Les surfaces redéfinissent les rôles localement.** Sur `surface accent`, `fg`, `muted` et les autres rôles deviennent des couleurs lisibles sur l'accent. Un texte `muted` dans une carte `accent` reste donc lisible par construction (doc 04 §2.3).

**Les tons** `success`, `warning` et `danger` ont un sens : confirmation, avertissement, erreur. Ils existent comme rôle de texte, comme surface (un fond pâle teinté, avec des bordures du même ton) et comme bordure ([D-089](decisions.md)). Un encadré d'erreur s'écrit `surface danger; border strong` ; un champ en erreur, `border danger`.

**Les accents supplémentaires**, `accent2` à `accent5`, sont d'autres teintes, sans signification : couvertures, avatars, catégories. Ce sont des surfaces seulement, pas des rôles de texte. Le thème les tire de la teinte de l'accent ; l'agent ne choisit pas la couleur ([D-090](decisions.md)).

Une **longueur littérale** à la place d'une valeur d'échelle (`pad 16px`, `text 14px`) ou une couleur littérale (`#333`) est analysée, puis refusée par la garantie `only-theme-values` (`VRN400`), avec le cran le plus proche en suggestion (`pad m`, soit 1rem = 16px).

## 6. Vocabulaire v0

Les déclarations des tableaux ci-dessous sont autorisées dans les contextes `component`, `part`, `variant`, `state` et `target`, sauf mention contraire.

### Mise en page

| Déclaration | Effet |
|---|---|
| `stack [gap SPACE] [align start\|center\|end\|stretch]` | empilement vertical |
| `row [gap SPACE] [align start\|center\|end\|stretch] [justify start\|center\|end\|between] [wrap]` | alignement horizontal |
| `grid [min LENGTH] [gap SPACE]` | grille fluide : autant de colonnes que possible, chacune d'au moins `min` (`16rem` par défaut) |
| `switch at LENGTH [gap SPACE]` | ligne qui bascule en colonne quand le conteneur passe sous `at`, sans media query |
| `center [max LENGTH] [pad SPACE]` | contenu centré avec une largeur maximale |

### Boîte

| Déclaration | Effet |
|---|---|
| `pad SPACE` | marges intérieures sur les quatre côtés |
| `pad [x SPACE] [y SPACE]` | marges intérieures horizontales et/ou verticales (au moins une des deux) |
| `surface SURFACE` | fond, ombre, couleur du texte et rôles de couleur locaux |
| `radius RADIUS` | arrondi |
| `border none\|subtle\|strong\|success\|warning\|danger [top\|bottom\|start\|end]` | bordure de 1px dans la couleur de bordure de la surface courante, ou dans celle d'un ton, sur les quatre côtés ou sur un seul ; `border none bottom` retire un côté |
| `width fill\|fit\|LENGTH` | largeur (`inline-size`) : `100%`, `fit-content` ou une longueur |
| `min LENGTH` · `max LENGTH` | largeur minimale et maximale (`min-inline-size`, `max-inline-size`) |
| `ratio N/N` | proportions fixes (deux termes non nuls) |
| `scroll x` | un contenu large (un tableau) défile dans l'élément ; `fits` l'accepte sans `relax` (doc 03 §3.1) |
| `bullets none` | liste sans puces ni retrait ; un `pad` du même bloc garde sa marge intérieure, quel que soit l'ordre |

### Texte

| Déclaration | Effet |
|---|---|
| `text [SIZE] [strong\|medium\|regular] [ROLE] [font body\|display\|mono] [align start\|center\|end]` | taille, graisse, rôle de couleur, police, alignement ; au moins un argument |
| `wrap anywhere` | coupe les mots longs et les URL ; `text … wrap anywhere` reste accepté ([D-083](decisions.md)) |
| `measure [LENGTH]` | longueur de ligne maximale (`65ch` par défaut) |
| `truncate [lines N]` | coupe le texte avec des points de suspension (une ligne par défaut) |

### Interaction

| Déclaration | Effet |
|---|---|
| `interactive` | curseur, transition (neutralisée sous `prefers-reduced-motion`), anneau de focus visible ; taille minimale égale au seuil `tap` du composant (44 px par défaut), sur chaque axe où le contenu reste centré : la hauteur avec `row align center` ou sans mise en page, la largeur avec `row justify center`, `stack align center` ou `text align center` ([D-082](decisions.md)) ; une case à cocher ou un bouton radio garde sa taille, sa cible est son étiquette ([D-084](decisions.md)) |
| `lift` | élève l'ombre d'un cran (niveau 0 à 3, plafonné à 3) |
| `state hover\|focus\|active\|disabled\|selected\|expanded { … }` | styles d'état ; `focus` suit `:focus-visible`, `disabled` suit aussi `aria-disabled`, `selected` suit `aria-selected` et `aria-current` (la page courante d'une navigation, sauf `aria-current="false"`), `expanded` suit `aria-expanded` et l'attribut `open` d'un `<details>` |

### Structure d'un composant

| Déclaration | Effet |
|---|---|
| `part <nom> { … }` | sous-élément, classe `.v-<composant>__<nom>` |
| `variant <nom> { … }` | variante, classe `.v-<composant>--<nom>` |
| `when narrow\|wide { … }` **(v1)** | adaptation selon la taille du conteneur (container queries) |
| `ensures { … }` | garanties du composant (voir doc 03) |
| `raw { … }` | CSS brut (voir §7) |

## 7. `raw` : l'échappatoire

```vrn
hero {
  stack gap l
  raw {
    background: conic-gradient(from 90deg, var(--v-accent), var(--v-bg));
  }
}
```

- **Lecture** : lorsque le mot `raw` est suivi de `{`, le lexer lit le contenu **sans l'analyser** jusqu'à l'accolade fermante appariée, en respectant les chaînes CSS (`"…"`, `'…'`) et les commentaires CSS (`/* … */`). Les `#` y sont donc du CSS (`#fff`, `#main`), pas des commentaires. Un bloc non fermé produit `VRN102`. Le CSS obtenu est validé par Lightning CSS ; une erreur produit `VRN107` à la position exacte dans le `.vrn`.
- **Dans un `state`** ([D-083](decisions.md)), le bloc s'applique à l'élément dans cet état, après les autres blocs `raw` du composant : `skip { raw { position: absolute; top: -10rem; } state focus { raw { top: 0; } } }` montre un lien d'évitement au focus. S'il touche aux couleurs, le contraste de l'état est mesuré.
- Le mot `raw` **non suivi** de `{` est une déclaration ordinaire (par exemple `raw max 0` dans une `policy`).
- Le contenu est du **CSS brut** : des déclarations appliquées à l'élément du bloc englobant (composant, partie, variante ou `target`). Il peut utiliser les variables du thème (`--v-*`, liste au doc 04 §2.4).
- Il échappe aux **garanties statiques** (`only-theme-values` notamment).
- Les **garanties mesurées sur le rendu** (contraste, débordement, zones tactiles…) **continuent de s'appliquer**, puisqu'elles mesurent la page affichée. C'est une différence avec `unsafe` dans Rattle, et un avantage.
- Chaque bloc `raw` figure dans le rapport, avec son nombre de lignes (lignes non vides et pas uniquement composées de commentaires). Une politique peut le limiter ou l'interdire.
- Les usages de `raw` servent de **liste de souhaits** pour enrichir le vocabulaire.

## 8. `explore` : la créativité sous contrainte (v1)

```vrn
theme {
  explore hue 0..330 step 30
  explore radius sharp soft round
  mood warm
}
```

`vernis explore` génère toutes les combinaisons, vérifie chacune et produit une galerie HTML des variantes qui respectent toutes les garanties. L'humain choisit, puis fixe les valeurs dans le thème. En v0, `explore` produit `VRN105`.

## 9. Paramètres du thème (mode création)

Tous les paramètres sont facultatifs. Sans bloc `theme` (et sans `theme from`), toutes les valeurs par défaut s'appliquent.

| Paramètre | Valeurs | Défaut | Effet |
|---|---|---|---|
| `hue` | 0 à 360 | `250`, ou la teinte d'`accent` | teinte principale (accent et teinte des gris) |
| `accent` | `HEX` à 3 ou 6 chiffres | aucun | couleur de marque : le fond de `surface accent`, gardé tel quel tant qu'un texte y est lisible (doc 04 §2.2) ; avec `hue`, celui-ci ne règle plus que les gris |
| `mood` | `neutral` `warm` `cool` `vivid` `muted` | `neutral` | saturation de l'accent et teinte des gris (doc 04 §2.2) |
| `contrast` | `AA` `AAA` | `AA` | niveau de contraste garanti par construction |
| `scale` | nombre entre 1.1 et 1.5, ex. `1.2`, `1.25`, `1.333` | `1.25` | ratio de l'échelle typographique |
| `base` | `LENGTH` en `px` ou `rem`, de 12 à 32 px (1rem = 16px) | `16px` | taille du texte `m` |
| `density` | `compact` `comfy` `airy` | `comfy` | échelle des espacements |
| `radius` | `sharp` `soft` `round` | `soft` | échelle des arrondis |
| `fonts { body …; display …; mono … }` | `system`, `serif` (sauf `mono`) ou un nom de police entre guillemets | `system` partout | familles de polices ; `serif` : la police à empattements de l'appareil ([D-092](decisions.md)) |
| `scheme` | `light` `dark` `auto` | `auto` | modes clair et sombre |

`fonts` ne fait que déclarer des familles (`font-family`), complétées par une pile de polices système. **Charger** une police web (`@font-face`, `<link>`) reste à la charge du HTML ; le vérificateur attend `document.fonts.ready`.

## 10. Exemple complet : landing page (mode création)

```vrn
theme {
  hue 210
  mood vivid
  contrast AA
  scale 1.25
  density airy
  radius round
  fonts { body system; display "Fraunces" }
  scheme auto
}

defaults {
  ensures { contrast AA; fits 320..1920; tap >= 44px; only-theme-values }
}

page { surface base; text m }

shell { center max 72rem pad m }

hero {
  switch at 48rem gap xl
  pad y 3xl
  part title { text 4xl strong font display }
  part lead  { text l muted; measure 40ch }
}

features { grid min 16rem gap l }

feature {
  stack gap s
  pad l
  surface raised
  radius l
  part icon  { width 3rem; ratio 1/1 }
  part title { text l strong }
  part body  { text m muted }
}

button {
  row gap xs align center
  pad x l y s
  radius full
  text m medium
  surface accent
  interactive
  state hover { lift }
  variant ghost { surface none; border subtle; text m accent }
}
```

## 11. Grammaire (EBNF)

```ebnf
file        = { sep } { top_block { sep } } ;
top_block   = theme | theme_from | policy | defaults | page
            | target | use | component ;
theme       = "theme" block ;
theme_from  = "theme" "from" STRING "format" IDENT block ;
policy      = "policy" block ;
defaults    = "defaults" block ;
page        = "page" block ;
target      = "target" STRING block ;
use         = "use" STRING ;
component   = IDENT block ;                 (* IDENT non réservé, §4 *)

block       = "{" { sep } [ item { sep { sep } item } { sep } ] "}" ;
item        = part | variant | state | when | ensures | raw_block
            | declaration ;
part        = "part" IDENT block ;
variant     = "variant" IDENT block ;
state       = "state" IDENT block ;
when        = "when" IDENT block ;            (* v1 : reconnu, refusé par VRN105 *)
ensures     = "ensures" block ;
raw_block   = "raw" RAW_CSS ;                (* "raw" immédiatement suivi de "{" *)
declaration = IDENT { arg } ;               (* y compris "raw max 0", "explore …" (VRN105) *)
arg         = IDENT | NUMBER | LENGTH | BYTES | RATIO | RANGE | STRING
            | PATH | HEX | COMPARATOR | ARROW | block ;
sep         = NEWLINE | ";" ;
```

Le parseur **ne s'arrête pas à la première erreur** : il se resynchronise au séparateur ou à l'accolade fermante suivants, pour signaler toutes les erreurs d'un fichier en une passe.
