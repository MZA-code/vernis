# 05 — Sites existants et design systems

Vernis doit servir aussi bien un petit site généré de A à Z par une IA que l'ajout d'une fonctionnalité sur un gros site qui a déjà son design system, ses règles et des années de CSS.

## 1. Deux modes

| | Création (`"mode": "create"`) | Intégration (`"mode": "integrate"`) |
|---|---|---|
| Thème | généré (`theme { hue … }`) | importé (`theme from …`) ; à défaut, généré, valeurs claires seulement ([D-048](decisions.md)) |
| Reset CSS | oui | **non** |
| Couches | `vernis.reset` à `vernis.raw` | `vernis.theme` à `vernis.raw`, sous le CSS existant |
| Couche thème | variables, `color-scheme`, modes clair et sombre | **uniquement** des variables `--v-*` |
| Bloc `page` | oui | ignoré (avertissement `VRN212`) |
| Règles | `defaults` | `policy` (non négociable) + `defaults` |
| Ciblage | classes générées | classes générées **et** sélecteurs existants (`target`, hors couche, ciblés par une classe, un id ou un attribut `data-*`) |
| Pages vérifiées | fichiers HTML servis localement | URL du site en développement |
| Modes testés par défaut | clair et sombre (`scheme auto`) | clair uniquement |

## 2. Importer le design system existant

```vrn
theme from "./design-tokens.json" format dtcg {
  map color.bg.default      -> bg
  map color.text.default    -> fg
  map color.brand.600       -> accent
  map color.feedback.error  -> danger
  map spacing.*             -> space
  map font.size.*           -> text
  map radius.4              -> radius.s
  map radius.8              -> radius.m
}
```

Le chemin du fichier de tokens est **relatif au fichier `.vrn` qui contient `theme from`**, comme pour `use` ([D-048](decisions.md)). Un fichier introuvable ou illisible (JSON invalide, aucun token, aucune propriété personnalisée) produit `VRN302` à la position du chemin, et arrête la compilation : sans thème, rien ne peut être émis.

Formats d'entrée :

| Format | Exemple | Ce que deviennent les variables Vernis | v0 |
|---|---|---|---|
| `dtcg` | JSON au format du Design Tokens Community Group du W3C (`$value`, `$type`, alias `{color.brand.600}`) | **valeurs copiées**, alias résolus : un fichier DTCG ne définit aucune variable CSS | ✅ |
| `css-vars` | fichier CSS déclarant des propriétés personnalisées (`--brand-600: …`) | **références** : `--v-accent: var(--brand-600)` ; une évolution du design system se propage sans recompiler. La **première** déclaration de chaque propriété fait foi (les suivantes sont en général des surcharges sombres ou de media, hors v0) ; les `var()` sont résolus dans le fichier pour les mesures | ✅ |
| `tailwind` | configuration ou thème Tailwind | — | v1 |
| `style-dictionary` | sortie Style Dictionary | — | v1 |

### 2.1 Sémantique de `map`

- **Source** : un `PATH` de tokens (`color.brand.600`) pour `dtcg` (ou une chaîne, pour un nom qui ne s'écrit pas comme un `PATH`) ; une chaîne contenant le nom de la propriété pour `css-vars` (`map "--brand-600" -> accent`). Le joker `*` n'est admis qu'en dernier segment (`spacing.*`, `"--space-*"`). En DTCG, `$type` s'hérite des groupes, et un alias prend le type du token visé ; les valeurs objet du format 2025 (dimension `{ value, unit }`, couleur `{ colorSpace, components, hex }`) et les listes de polices sont acceptées.
- **Cible** : un rôle (`bg`, `fg`, `muted`, `accent`, `success`, `warning`, `danger`), un accent supplémentaire (`accent2` à `accent5`), une échelle entière (`space`, `text`, `radius`) ou un cran précis (`space.m`, `text.xl`, `radius.s`), ou une police (`font.body`, `font.display`, `font.mono`).
- **Joker vers une échelle** : `map spacing.* -> space` associe chaque token `spacing.<suffixe>` dont le suffixe **est un nom de cran Vernis** (`spacing.m` → `space.m`). Les autres sont ignorés. Si les noms diffèrent (`spacing.100`), on mappe cran par cran : `map spacing.100 -> space.m`. Un joker ne vise qu'une échelle entière, et une échelle entière exige un joker (`VRN201` sinon). Un joker qui ne trouve aucun suffixe de cran produit `VRN302`, avec les tokens trouvés sous le préfixe.
- **Ordre** : quand deux `map` visent la même cible, le dernier l'emporte (`map spacing.* -> space` puis `map spacing.huge -> space.3xl`).
- **Erreurs de `map`** (`VRN302`, à la position de la source) : token absent du fichier (avec le nom le plus proche en correction), alias cassé ou cyclique, valeur illisible, type incompatible avec la cible (un rôle veut une couleur, une échelle une dimension, une police une famille), source `--x` avec `format dtcg` ou l'inverse.
- **Rôles requis** : `bg`, `fg`, `accent`. Les autres se **dérivent** s'ils ne sont pas mappés, avec `color-mix()` en `oklch` (pour garder le lien avec les variables d'origine) :

| Rôle ou surface | Dérivation par défaut |
|---|---|
| `muted` | 70 % `fg`, 30 % `bg` |
| `border-subtle`, `border-strong` | 12 % et 45 % de `fg` dans `bg` |
| surface `raised` | fond = `bg` |
| surface `sunken` | fond = 94 % `bg`, 6 % `fg` |
| surface `inverse` | fond = `fg`, texte = `bg` |
| surface `accent` | fond = `accent`, texte = `bg` ou `fg`, celui qui contraste le plus (calculé à l'import sur les valeurs résolues) |
| surface `accent2` à `accent5` | **jamais dérivée** : fond = le token mappé, `VRN303` s'il manque ; texte et rôles comme sur `accent` ([D-090](decisions.md)) |
| surface `success`, `warning`, `danger` | si la source l'emploie : fond = 12 % du ton dans `bg`, `border-subtle` = 35 % du ton dans ce fond, mélangés en `oklab` (en `oklch`, la teinte d'un gris bleuté l'emporterait sur le rouge) ; `border-strong` = le ton, ou le mélange gris s'il n'atteint pas 3 ; texte et autres rôles comme sur `sunken` ([D-089](decisions.md)) |
| rôles sur `raised` et `sunken` | ceux de `base` (`muted`, `accent`, `success`…) ; bordures recalculées sur le fond de la surface |
| rôles sur `inverse` et `accent` | `muted` et bordures recalculés (70 % du texte de la surface dans son fond, etc.) ; rôles colorés repris de `base` |

**Repli** ([D-048](decisions.md)) : toute valeur **dérivée** (mélange, ou rôle de `base` repris sur une autre surface) qui n'atteint pas sa cible sur sa surface (T pour un texte, 3 pour `border-strong`) est remplacée par le texte de la surface, `var(--v-surface-<S>-fg)`. Ce choix se fait à l'import, sur les valeurs résolues : un `accent` illisible sur `inverse` y devient le texte de la surface. Les valeurs **du design system** (les rôles mappés, sur `base`, et le texte des surfaces) ne sont jamais remplacées : elles sont signalées par `VRN304`.

- `success`, `warning`, `danger`, `accent2` à `accent5` et les crans d'échelle ne sont requis **que s'ils sont utilisés** par la source : déclarations de style (`pad l`, `text danger`, `surface danger`, `border danger`, `radius s`) et seuils de garanties (`text >= s` dans `policy`, `defaults` ou `ensures`). Un rôle ou un cran utilisé mais ni mappé ni dérivable produit `VRN303`, à la position du premier usage (à celle de `theme from` pour un rôle requis), qui liste les tokens candidats : même type, et nom de la même famille (`error` pour `danger`, `spacing.xxl` pour `space.2xl`). Quand **un seul** candidat se détache, la correction ajoute le `map` en fin de bloc `theme from`. Les crans non mappés et non utilisés ne sont pas émis.
- Sans polices mappées, `--v-font-*` vaut `inherit` (la police du site) : les polices ne produisent donc jamais `VRN303`. `--v-radius-full` vaut `9999px` sauf s'il est mappé ; `radius none` et `space 0` s'émettent `0`. Les ombres, la durée, la courbe, les hauteurs de ligne, les graisses et `--v-measure` reprennent les valeurs du mode création (doc 04 §2.1). La rampe `--v-gray-*` n'est pas émise pour un thème importé. Sans `text.xs` mappé, le seuil du jeu intégré `text >= xs` vaut 10 px (doc 03 §1.1).
- Les échelles importées peuvent porter d'autres noms : `map` fait la traduction. L'agent continue d'écrire `pad m`, quel que soit le nom côté design system.

### 2.2 Contrastes et modes

- Les contrastes du thème importé (rôles × surfaces, comme la matrice du doc 04 §2.3) sont calculés dès l'import, sur les valeurs résolues (`color-mix()` calculé en OKLCH). La cible T vaut 4.5 (`AA`), ou le `contrast` de la `policy` s'il est plus strict. Un design system qui ne passe pas la cible produit l'avertissement `VRN304` (un par rôle, avec les surfaces en cause, la mesure la plus défavorable et la position de son `map`) : il est **signalé, jamais modifié**. Le rendu mesuré (`contrast`) reste, lui, une erreur. `VRN305` (garantie plus stricte que le thème) ne s'applique pas à un thème importé, qui ne garantit rien par construction ([D-048](decisions.md)).
- En v0, le mode intégration ne gère **qu'un seul jeu de valeurs** (clair) : `schemes` vaut `["light"]` par défaut. La prise en charge des modes d'un design system est une question ouverte (doc 07).
- **Sans `theme from`**, le mode intégration utilise le thème généré (`theme { }` ou ses valeurs par défaut), avec les mêmes contraintes : uniquement des variables `--v-*`, valeurs claires seulement (`scheme` est ignoré), pas de `color-scheme` ([D-048](decisions.md)). Un site sans tokens peut ainsi adopter Vernis progressivement.

## 3. Traduire les règles du design system en politiques

Les règles écrites dans une documentation (« jamais de texte sous 14 px », « l'accent est réservé aux boutons ») deviennent des `policy`, vérifiées à chaque build :

```vrn
policy {
  contrast AA
  text >= 14px
  tap >= 44px
  radius only s m
  surface accent only in button badge
  raw max 0
}
```

Un composant ne peut pas relâcher une politique (`VRN211`). Pour une exception, on modifie la politique elle-même, et ce changement se voit dans la revue.

## 4. Styliser l'existant sans toucher au HTML : `target`

Quand les templates ne peuvent pas recevoir de nouvelles classes (CMS, thème e-commerce, HTML généré par un plugin) :

```vrn
target ".product-card .price" { text l strong accent }
target ".checkout-summary"    { stack gap s; pad m; surface sunken; radius m }
```

- Le sélecteur est repris tel quel, après validation : ce doit être une liste de sélecteurs complète, sans `{`, `}` ni `;` hors des chaînes, sans commentaire, et que Lightning CSS analyse. Sinon, `VRN201` à la position de la chaîne, avec, quand le sélecteur est suivi de déclarations, la correction qui ne garde que le sélecteur ([D-054](decisions.md)). Sans cette règle, des déclarations glissées dans le sélecteur échapperaient à `raw max`, `only-theme-values`, `reduced-motion` et `focus-visible`. Les règles `target` sont émises **hors couche**, en fin de `vernis.css` ([D-026](decisions.md)) : placées dans une couche, elles perdraient toujours contre le CSS existant (hors couche), c'est-à-dire précisément sur les éléments qu'elles visent.
- En mode intégration, le sélecteur ne peut pas être global (principe 10, [D-068](decisions.md)). Chaque sélecteur de la liste doit contenir une classe, un id ou un attribut `data-*` du site, hors de `:not()` et `:has()` (un `:is()` ou un `:where()` compte si chacun de ses sélecteurs en contient un), et son sujet (le dernier composé) ne peut pas être `html`, `body` ni `:root`. `target "h3"`, `"*"`, `"a[href]"`, `"div:not(.legacy)"` ou `"body.home"` donnent `VRN214` à la position de la chaîne ; `".product-card h3"`, `"#app > main p"`, `"[data-product] .price"` ou `".card *"` sont acceptés. Quand la liste mêle des sélecteurs ciblés et globaux (`".price, body"`), la correction ne garde que les premiers ; sinon il n'y a pas de correction, puisque seul l'auteur connaît la classe qui délimite la zone. En mode création, Vernis possède la page (reset, bloc `page`) : un `target` global y reste permis.
- Conséquence : **`vernis.css` doit être chargé après le CSS du site**. Elles s'appliquent alors à spécificité égale ; si le CSS existant utilise un sélecteur plus spécifique, il gagne encore, et le vérificateur le voit dans le rendu.
- Les mêmes garanties s'appliquent aux éléments ciblés, qui entrent dans le périmètre de `check` (doc 03 §3.4).

## 5. Coexister avec le CSS existant

- Les classes générées par Vernis ne touchent que les éléments qui les portent. Seuls les blocs `target` agissent sur des éléments existants, et ils sont vérifiés comme le reste.
- Le reste du CSS Vernis est placé dans des `@layer`. En CSS, **les styles hors couche l'emportent sur les styles en couche** : en cas de conflit sur une même propriété, le CSS existant gagne, ce qui protège les pages existantes.
- En contrepartie, un CSS global existant (`h3 { margin: … }`) peut écraser un composant Vernis. Le vérificateur le voit dans le rendu (débordement, contraste…). La garantie `no-cascade-conflict` (v1) le signalera explicitement.
- Pas de reset, pas de sélecteur global (un `target` global est refusé, §4), pas de `color-scheme`, des variables préfixées `--v-` et un préfixe de classe configurable, pour éviter les collisions.
- **Préfixe** : `v-` entre en collision avec des bibliothèques existantes (Vuetify génère `v-btn`, `v-card`…), ce qui ferait échouer `known-classes`. Sur un tel site, choisir un autre préfixe dans la configuration (`"prefix": "vn-"`).
- Si le site utilise lui-même des `@layer`, l'ordre relatif des couches dépend de l'ordre de déclaration : c'est une question ouverte (doc 07).

## 6. Commencer par mesurer : `vernis audit`

Avant d'écrire une seule ligne de `.vrn`, on peut lancer les garanties de rendu et les politiques sur les pages existantes :

```bash
vernis audit --pages "http://localhost:8000/" "http://localhost:8000/panier" --format json
```

`audit` mesure `contrast`, `fits`, `tap` et `text >=` sur **toute** la page (pas de périmètre), avec le jeu intégré ou, si une configuration est fournie et que son fichier `entry` existe (`style/theme.vrn` inclus par `use`, par exemple), ses `defaults` et les valeurs de sa `policy` : `text >= 14px` y est alors mesuré sur tout le site ([D-050](decisions.md)). `summary.rules` dit quel jeu a servi. Les règles qui portent sur la source (`only-theme-values`, `radius only …`, `raw max`) ne s'appliquent pas, ni les `ensures` des composants. On obtient l'état de référence du site et un argument concret pour adopter l'outil.

Sans fichier `.vrn`, les seuils se donnent en options (`--tap 24 --text 12 --fits 375..1440 --contrast AA`) ou dans une configuration, avec des exceptions motivées (`ignore`, doc 04 §7, [D-095](decisions.md)).

## 7. Déroulé type : une nouvelle fonctionnalité sur un gros site

1. Le projet contient déjà `style/theme.vrn` (le `theme from` et la `policy`), maintenu par l'humain, et une configuration en `"mode": "integrate"`.
2. L'agent charge les *skills* `vernis-authoring` et `vernis-integration` (2 583 et 902 tokens), puis lit `theme.vrn` : quelques centaines de tokens.
3. Il écrit le composant de la fonctionnalité (`style/compare-table.vrn`, inclus par `use`) et le template qui l'utilise.
4. Il lance `vernis check --pages <URL de la fonctionnalité> --format json`.
5. Il corrige à partir des diagnostics, jusqu'au vert.
6. Il relance avec `--screenshots captures/` : la pull request contient le `.vrn`, le rapport `vernis-report.json` et les captures aux différentes largeurs.
7. L'humain relit **les contrats, les zones `raw` et les captures**, pas le CSS.

## 8. Déroulé type : un petit site généré par IA

1. `vernis init --hue 210 --mood vivid`.
2. L'agent écrit les composants et les pages HTML.
3. `vernis check --format json` en boucle jusqu'au vert.
4. (v1) `vernis explore` pour proposer plusieurs ambiances à l'humain.
