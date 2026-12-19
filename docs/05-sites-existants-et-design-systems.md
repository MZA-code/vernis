# 05 — Sites existants et design systems

Vernis doit servir aussi bien un petit site généré de A à Z par une IA que l'ajout d'une fonctionnalité sur un gros site qui a déjà son design system, ses règles et des années de CSS.

## 1. Deux modes

| | Création (`"mode": "create"`) | Intégration (`"mode": "integrate"`) |
|---|---|---|
| Thème | généré (`theme { hue … }`) | importé (`theme from …`) |
| Reset CSS | oui | **non** |
| Couches | `vernis.reset` à `vernis.raw` | `vernis.theme` à `vernis.raw`, sous le CSS existant |
| Couche thème | variables, `color-scheme`, modes clair et sombre | **uniquement** des variables `--v-*` |
| Bloc `page` | oui | ignoré (avertissement `VRN212`) |
| Règles | `defaults` | `policy` (non négociable) + `defaults` |
| Ciblage | classes générées | classes générées **et** sélecteurs existants (`target`, hors couche) |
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

Formats d'entrée :

| Format | Exemple | Ce que deviennent les variables Vernis | v0 |
|---|---|---|---|
| `dtcg` | JSON au format du Design Tokens Community Group du W3C (`$value`, `$type`, alias `{color.brand.600}`) | **valeurs copiées**, alias résolus : un fichier DTCG ne définit aucune variable CSS | ✅ |
| `css-vars` | fichier CSS déclarant des propriétés personnalisées (`--brand-600: …`) | **références** : `--v-accent: var(--brand-600)` ; une évolution du design system se propage sans recompiler | ✅ |
| `tailwind` | configuration ou thème Tailwind | — | v1 |
| `style-dictionary` | sortie Style Dictionary | — | v1 |

### 2.1 Sémantique de `map`

- **Source** : un `PATH` de tokens (`color.brand.600`) pour `dtcg` ; une chaîne contenant le nom de la propriété pour `css-vars` (`map "--brand-600" -> accent`). Le joker `*` n'est admis qu'en dernier segment (`spacing.*`, `"--space-*"`).
- **Cible** : un rôle (`bg`, `fg`, `muted`, `accent`, `success`, `warning`, `danger`), une échelle entière (`space`, `text`, `radius`) ou un cran précis (`space.m`, `text.xl`, `radius.s`), ou une police (`font.body`, `font.display`, `font.mono`).
- **Joker vers une échelle** : `map spacing.* -> space` associe chaque token `spacing.<suffixe>` dont le suffixe **est un nom de cran Vernis** (`spacing.m` → `space.m`). Les autres sont ignorés. Si les noms diffèrent (`spacing.100`), on mappe cran par cran : `map spacing.100 -> space.m`.
- **Rôles requis** : `bg`, `fg`, `accent`. Les autres se **dérivent** s'ils ne sont pas mappés, avec `color-mix()` en `oklch` (pour garder le lien avec les variables d'origine) :

| Rôle ou surface | Dérivation par défaut |
|---|---|
| `muted` | 70 % `fg`, 30 % `bg` |
| `border-subtle`, `border-strong` | 12 % et 45 % de `fg` dans `bg` |
| surface `raised` | fond = `bg` |
| surface `sunken` | fond = 94 % `bg`, 6 % `fg` |
| surface `inverse` | fond = `fg`, texte = `bg` |
| surface `accent` | fond = `accent`, texte = `bg` ou `fg`, celui qui contraste le plus (calculé à l'import sur les valeurs résolues) |

- `success`, `warning`, `danger`, les crans d'échelle et les polices ne sont requis **que s'ils sont utilisés** par la source. Un rôle ou un cran utilisé mais ni mappé ni dérivable produit `VRN303`, qui liste les tokens candidats (même `$type`, ou même famille de noms).
- Sans polices mappées, `--v-font-*` vaut `inherit`. Les ombres et la durée reprennent les valeurs du mode création (doc 04 §2.1).
- Les échelles importées peuvent porter d'autres noms : `map` fait la traduction. L'agent continue d'écrire `pad m`, quel que soit le nom côté design system.

### 2.2 Contrastes et modes

- Les contrastes du thème importé (rôles × surfaces, comme la matrice du doc 04 §2.3) sont calculés dès l'import, sur les valeurs résolues. Un design system qui ne passe pas la cible produit l'avertissement `VRN304` : il est **signalé, jamais modifié**. Le rendu mesuré (`contrast`) reste, lui, une erreur.
- En v0, le mode intégration ne gère **qu'un seul jeu de valeurs** (clair) : `schemes` vaut `["light"]` par défaut. La prise en charge des modes d'un design system est une question ouverte (doc 07).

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

- Le sélecteur est repris tel quel. Les règles `target` sont émises **hors couche**, en fin de `vernis.css` ([D-026](decisions.md)) : placées dans une couche, elles perdraient toujours contre le CSS existant (hors couche), c'est-à-dire précisément sur les éléments qu'elles visent.
- Conséquence : **`vernis.css` doit être chargé après le CSS du site**. Elles s'appliquent alors à spécificité égale ; si le CSS existant utilise un sélecteur plus spécifique, il gagne encore, et le vérificateur le voit dans le rendu.
- Les mêmes garanties s'appliquent aux éléments ciblés, qui entrent dans le périmètre de `check` (doc 03 §3.4).

## 5. Coexister avec le CSS existant

- Les classes générées par Vernis ne touchent que les éléments qui les portent. Seuls les blocs `target` agissent sur des éléments existants, et ils sont vérifiés comme le reste.
- Le reste du CSS Vernis est placé dans des `@layer`. En CSS, **les styles hors couche l'emportent sur les styles en couche** : en cas de conflit sur une même propriété, le CSS existant gagne, ce qui protège les pages existantes.
- En contrepartie, un CSS global existant (`h3 { margin: … }`) peut écraser un composant Vernis. Le vérificateur le voit dans le rendu (débordement, contraste…). La garantie `no-cascade-conflict` (v1) le signalera explicitement.
- Pas de reset, pas de sélecteur global, pas de `color-scheme`, des variables préfixées `--v-` et un préfixe de classe configurable, pour éviter les collisions.
- **Préfixe** : `v-` entre en collision avec des bibliothèques existantes (Vuetify génère `v-btn`, `v-card`…), ce qui ferait échouer `known-classes`. Sur un tel site, choisir un autre préfixe dans la configuration (`"prefix": "vn-"`).
- Si le site utilise lui-même des `@layer`, l'ordre relatif des couches dépend de l'ordre de déclaration : c'est une question ouverte (doc 07).

## 6. Commencer par mesurer : `vernis audit`

Avant d'écrire une seule ligne de `.vrn`, on peut lancer les garanties de rendu et les politiques sur les pages existantes :

```bash
vernis audit --pages "http://localhost:8000/" "http://localhost:8000/panier" --format json
```

`audit` mesure `contrast`, `fits`, `tap` et `text >=` sur **toute** la page (pas de périmètre), avec le jeu intégré ou, si une configuration est fournie, les valeurs de sa `policy`. Les règles qui portent sur la source (`only-theme-values`, `radius only …`, `raw max`) ne s'appliquent pas. On obtient l'état de référence du site et un argument concret pour adopter l'outil.

## 7. Déroulé type : une nouvelle fonctionnalité sur un gros site

1. Le projet contient déjà `style/theme.vrn` (le `theme from` et la `policy`), maintenu par l'humain, et une configuration en `"mode": "integrate"`.
2. L'agent charge la *skill* Vernis et lit `theme.vrn` : quelques centaines de tokens.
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
