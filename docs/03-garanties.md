# 03 — Les garanties

## 1. Où elles se déclarent, et laquelle s'applique

| Où | Portée | Peut être assouplie ? |
|---|---|---|
| jeu intégré (§1.1) | chaque composant et chaque `target` | oui, par `defaults` ou par un composant (avec `relax`) |
| `defaults { ensures { } }` | chaque composant et chaque `target` | oui, par un composant, avec `relax` |
| `<composant> { ensures { } }` | ce composant, ses parties, ses variantes et ses états | — |
| `policy { }` | tout le projet | **jamais** (règle du design system) |

Chaque garantie est identifiée par sa **règle** : `contrast`, `fits`, `tap`, `text-min` (syntaxe `text >= …`), `distinct`, `only-theme-values`, `reduced-motion`, `css-budget`, `known-classes`, `focus-visible`. La valeur effective d'une règle pour un composant se calcule ainsi ([D-016](decisions.md)) :

1. On part du **jeu intégré**.
2. `defaults` **remplace règle par règle** les valeurs qu'il cite, dans un sens comme dans l'autre (c'est le choix du projet). Les règles qu'il ne cite pas gardent leur valeur intégrée. `relax <règle> "raison"` dans `defaults` retire une règle du jeu intégré.
3. Le composant peut **renforcer** librement une règle. Pour l'**affaiblir** ou la retirer, il doit écrire `relax <règle> "raison"`, puis éventuellement la nouvelle valeur. Une valeur plus faible sans `relax` produit `VRN210`, avec le `relax` à ajouter en suggestion.
4. La `policy` s'applique **en dernier, comme un plancher** : la valeur effective est la plus stricte entre celle obtenue et celle de la politique. Relâcher une règle fixée par une politique produit `VRN211`.

```vrn
chart {
  min 48rem
  ensures { relax fits "graphique large, lu en paysage" }
}
```

La raison est obligatoire et doit être une vraie raison : absente, vide ou laissée à `"<reason>"` (ce qu'insèrent nos propres corrections), elle produit `VRN210` ([D-070](decisions.md)). Elle est reprise dans le rapport (`summary.relaxed`, et une ligne `relaxed …` au format texte, doc 04 §5). La règle se nomme comme le mot-clé de la garantie : `relax contrast`, `relax fits`, `relax tap`, `relax text` (pour `text >= …`), `relax distinct`, `relax only-theme-values`, `relax reduced-motion`.

« Plus strict » signifie : pour `contrast`, plus exigeant sur le texte courant **et** sur le grand texte (`AA` demande 4.5 et 3 pour le grand texte, `AAA` 7 et 4.5, `contrast >= N` N partout) : `AAA` est plus strict que `AA`, et `contrast >= 4.5` que `AA` ; quand chacun est plus strict quelque part (`AAA` et `contrast >= 5`), le plancher de la `policy` donne le plus grand ratio pour tout texte (`contrast >= 7`) ([D-067](decisions.md)) ; pour `fits`, une plage qui en contient une autre (si aucune ne contient l'autre, le plancher de la `policy` donne leur union) ; pour `tap`, `text >=` et `distinct`, une valeur plus grande (`distinct` seul est le plus faible) ; pour les règles sans valeur, présente plus stricte qu'absente. Les longueurs se convertissent en px avec 1rem = 1em = 16px ; un cran (`text >= xs`) avec le thème.

Le bloc `page`, et tout ce qui n'appartient à aucun composant ni `target`, suit le jeu obtenu après `defaults` et la `policy`.

### 1.1 Jeu intégré

- **Règles par composant** : `contrast AA`, `fits 320..1920`, `tap >= 44px`, `text >= xs`, `distinct`, `only-theme-values`, `reduced-motion`.
- **Règles de projet**, toujours actives : `known-classes`, `focus-visible`. `css-budget` n'est actif que s'il est déclaré, dans `policy` ou dans `defaults`. Les règles de projet ne peuvent pas apparaître dans l'`ensures` d'un composant (`VRN209`).

### 1.2 Thème et garanties

Le `contrast` du thème est la **cible de génération** (doc 04 §2). Le `contrast` d'une garantie est **mesuré**. Une garantie plus stricte que le thème (`contrast AAA` dans `ensures` avec un thème `AA`) produit l'avertissement `VRN305` : le thème ne la tiendra pas par construction.

## 2. Deux familles

- **Statiques** : vérifiées sur la source et le CSS produit, en quelques millisecondes.
- **Mesurées sur le rendu** : vérifiées dans Chromium sur les pages réelles, pour chaque largeur d'écran et chaque mode (clair et sombre).

## 3. Catalogue

| Garantie | Syntaxe | Famille | Comment c'est mesuré | v0 |
|---|---|---|---|---|
| Contraste | `contrast AA` · `contrast AAA` · `contrast >= 4.5` | rendu (+ statique sur le thème) | règle `color-contrast` d'axe-core (`color-contrast-enhanced` pour `AAA`) sur chaque page, dans chaque mode ; pour un seuil numérique, comparaison avec le ratio que fournit axe pour chaque nœud. Le générateur de thème vérifie aussi chaque paire rôle-surface à l'avance | ✅ |
| Pas de débordement | `fits 320..1920` | rendu | voir §3.1 | ✅ |
| Zones tactiles | `tap >= 44px` | rendu, et par construction pour `interactive` | voir §3.2 (WCAG 2.2 : 24 px au niveau AA, 44 px au niveau AAA) | ✅ |
| Taille de texte minimale | `text >= s` · `text >= 14px` | rendu | `font-size` calculée de chaque élément visible (§3.5) qui contient directement du texte non vide ; une valeur d'échelle est convertie en px avec le thème | ✅ |
| Distinction | `distinct` · `distinct >= 3` | rendu | voir §3.6 | ✅ |
| Valeurs du thème uniquement | `only-theme-values` | statique | aucune couleur, aucun espacement ni aucune taille littérale dans la source, hors positions typées `LENGTH` (principe 5) et blocs `raw`. Relâchée avec `relax`, la valeur littérale est compilée telle quelle | ✅ |
| Mouvement réduit | `reduced-motion` | statique | toute transition ou animation générée est neutralisée sous `prefers-reduced-motion: reduce` ; un bloc `raw` qui déclare `transition…` ou `animation…` (valeur autre que `none` ou `0s`) est signalé, sauf si une règle `@media (prefers-reduced-motion: reduce)` du même bloc la neutralise vraiment : même famille de propriétés, même sélecteur, placée après (ou `!important`), sans autre condition. Le bloc est analysé par Lightning CSS : ni la casse, ni les commentaires, ni les échappements ne trompent la règle ([D-069](decisions.md)) | ✅ |
| Budget CSS | `css-budget 30kb` | statique (projet) | taille du CSS produit, **minifié** puis compressé en gzip (niveau 9) ; 1 kb = 1 000 octets | ✅ |
| Classes connues | `known-classes` | rendu (projet) | sur le DOM rendu de chaque page : toute classe qui commence par le préfixe existe dans `vernis.map.json` (sinon erreur, avec la classe connue la plus proche) ; un composant jamais rencontré donne un avertissement | ✅ |
| Focus visible | `focus-visible` | statique en v0, rendu en v1 | v0 : tout élément `interactive` reçoit un anneau de focus (par construction), posé sur une surface avec laquelle il contraste (doc 04 §2.1, [D-053](decisions.md)) ; un bloc `raw` d'un composant `interactive` qui le retire (`outline: none`, `outline: 0`, un style, une largeur ou une couleur qui le rend invisible, `transparent` compris, `all: unset`), sur l'élément ou dans une règle imbriquée, est signalé ([D-069](decisions.md)). Quand le style ou la largeur vient d'une variable inconnue de Vernis (`outline: var(--x)`), qui peut valoir `none`, c'est l'avertissement `VRN408` ([D-077](decisions.md)) ; v1 : navigation au clavier et comparaison des styles calculés | ⚠️ partiel |
| Pas de chevauchement | `no-overlap` | rendu | intersections entre boîtes sœurs dans le flux | v1 |
| Longueur de ligne | `measure <= 75ch` | rendu | largeur des blocs de texte rapportée à la taille de police | v1 |
| Stabilité | `no-layout-shift` | rendu | `PerformanceObserver` (CLS) au chargement | v1 |
| Conflit de cascade | `no-cascade-conflict` | rendu | une propriété déclarée par Vernis est écrasée par du CSS existant | v1 |
| Résistance au contenu | `stress` | rendu | textes doublés, mots longs sans coupure, langue RTL injectés avant la mesure | v1 |

### 3.1 Mesure de `fits`

- **Largeurs testées** : celles de `viewports` (configuration, doc 04 §7) comprises dans la plage, puis un **balayage** réservé à `fits` ([D-069](decisions.md)) : chaque page, dans le premier mode, est redimensionnée aux bornes de chaque plage `fits` en vigueur, tous les 80 px entre elles, et à 1 px de part et d'autre de chaque seuil de largeur des règles `@media` des feuilles de style lisibles. Une plage qui ne contient aucune largeur configurée est donc mesurée quand même. Un défaut trouvé par le balayage n'est rapporté que si le même élément n'échoue pas déjà à une largeur configurée ; `where.viewports` donne alors la plus petite largeur en échec, la pire et la plus grande. `summary.fitsWidths` compte les largeurs mesurées. Hauteur de la fenêtre : `viewportHeight` (800 px par défaut).
- **Page** : `document.documentElement.scrollWidth <= clientWidth + 1`.
- **Éléments** : pour chaque élément dans le périmètre (§3.4), `scrollWidth <= clientWidth + 1`. La tolérance de 1 px absorbe les arrondis de sous-pixel.
- **Exemptions** : les éléments qui déclarent `scroll x`, tant qu'ils défilent vraiment (`overflow-x` calculé à `auto` ou `scroll`) ; leur contenu reste mesuré, et la page aussi. Un conteneur défilant écrit en `raw` n'est pas exempté : il demande `scroll x` ou un `relax`. De même, les éléments produits par `truncate` (texte coupé volontairement) ne sont pas mesurés (détectés par `text-overflow: ellipsis` ou `-webkit-line-clamp`), ni les éléments masqués visuellement (§3.5).
- **Élément signalé** : seuls les éléments qui débordent **sans descendant qui déborde lui-même** sont signalés : un conteneur trop étroit pour ses enfants l'est, pas ses ancêtres. Le débordement de la page n'est signalé que si aucun élément ne l'explique.
- **Dans `audit`** ([D-095](decisions.md), [D-096](decisions.md)), rien ne dit ce que la page voulait. Seul est signalé ce qui se voit :
  - la **page défile** en largeur : l'élément qui tient dans la page alors que son contenu en sort ;
  - du **contenu est coupé** par `overflow: hidden` ou `clip` : une ligne de texte, un champ, un bouton, un tableau ou un cadre coupé de plus de 4 px. Une image rognée ne compte pas ;
  - du **texte sort d'une boîte peinte** (fond ou bordure) de plus de 4 px.

  Une marge négative ou une zone invisible qui dépasse n'est donc pas un défaut. Une zone qui défile exprès (`overflow-x: auto` ou `scroll`) et qui tient elle-même dans la page est acceptée, avec deux avertissements possibles : le clavier ne peut pas l'atteindre (`VRN506`), ou elle défile dans les deux sens. Un contenu coupé qu'un script déplace (`transform`, `touch-action: pan-y` : les diapositives d'un carrousel) ne donne qu'un avertissement. **Limites** : un contenu **entièrement** hors d'une boîte qui le masque, ou un texte qui déborde d'une boîte sans fond ni bordure, passe inaperçu.

### 3.2 Mesure de `tap`

- **Éléments mesurés** : `a[href]`, `button`, `input` (sauf `type="hidden"`), `select`, `textarea`, `[role="button"]`, `[tabindex]` (sauf `-1`), et les composants `interactive`.
- **Exemptions** : les éléments en `display: inline` (liens dans un paragraphe : exception « inline » du critère WCAG 2.5.8), les éléments invisibles (`display: none`, `visibility: hidden`, taille nulle, ou masqués visuellement, §3.5) et les éléments désactivés.
- **Mesure** : la largeur **et** la hauteur de la boîte englobante sont supérieures ou égales au seuil.
- **Cases à cocher et boutons radio** ([D-084](decisions.md)) : un clic sur l'étiquette agit sur la case, elles forment donc une seule cible. La taille mesurée est celle que couvrent ensemble la case et ses `<label>` visibles, autour d'elle ou liés par `for`, sans compter le vide qui les sépare. Le diagnostic et sa correction portent sur l'étiquette ; sans étiquette, `VRN503` en demande une. Un `relax tap` ou un seuil plus bas compte sur la case comme sur l'étiquette.
- **Dans `audit`** ([D-095](decisions.md), [D-096](decisions.md)) : sans seuil demandé, une cible est une erreur sous 24 px et un avertissement de 24 à 44 px. L'**exception d'espacement** du critère WCAG 2.5.8 s'applique : une cible plus petite, dont le cercle de 24 px ne touche aucune autre cible, ne donne qu'un avertissement. Ne sont pas mesurés un élément rendu focalisable par `tabindex` seul (sans rôle interactif, ni `onclick`, ni curseur `pointer`) et un élément entièrement hors de la page, comme un lien d'évitement avant le focus. Un gestionnaire posé par `addEventListener` n'est pas visible : un tel élément sans rôle échappe à la mesure.
- **Par construction** ([D-082](decisions.md)) : un élément `interactive` d'un composant reçoit le seuil en vigueur comme taille minimale, sur chaque axe où son contenu reste centré (doc 04 §3.3). `relax tap` la retire. La mesure reste faite partout : elle couvre les autres axes, les éléments sans `interactive` (un logo cliquable), les cases à cocher et boutons radio, les `target` et ce qu'un `raw` réduit.

### 3.3 Mesure de `contrast`

- Le mode sombre est émulé par Playwright (`colorScheme: "dark"`).
- Le contraste, comme toutes les mesures de rendu, est mesuré sur l'**état stable** de la page : transitions et animations finies terminées, animations infinies annulées, quel que soit le moment où le CSS arrive (injecté ou lié). Une couleur intermédiaire, par exemple pendant la transition de `interactive`, n'est jamais mesurée (doc 04 §4, point 3, [D-051](decisions.md)).
- Dans `audit`, une page qui ne peint aucun fond reçoit, le temps de la mesure, celui que le navigateur affiche déjà (`Canvas`) : axe-core le croit blanc, même en mode sombre ([D-096](decisions.md)).
- `contrast AA` et `contrast AAA` reprennent le verdict d'axe-core (`color-contrast`, `color-contrast-enhanced`), qui tient compte du grand texte (3 en AA, 4.5 en AAA). Un seuil numérique (`contrast >= 5`) est comparé au ratio mesuré par axe pour chaque nœud, quelle que soit la taille du texte.
- Sans bloc `page`, le fond du mode sombre est celui du canevas du navigateur, qui n'est pas une surface Vernis : axe ne sait pas le lire (`VRN501`) et les rôles n'y sont pas garantis. Une page Vernis en mode création déclare donc `page { surface base }`.
- **États** ([D-069](decisions.md)) : avant toute mesure au repos, la souris sort de la page, qu'un élément soit survolé ou non ([D-075](decisions.md)). Puis, pour chaque bloc `state hover`, `focus` ou `active` qui déclare une `surface` ou une couleur de `text`, ou dont un `raw` peut changer les couleurs (`color`, `background…`, `opacity`, `filter`, une variable… ; [D-083](decisions.md)), la pseudo-classe est forcée sur les éléments concernés et le contraste de ces éléments et de leur contenu est mesuré, à la plus petite et à la plus grande largeur, dans chaque mode. Le diagnostic est placé sur le bloc `state`, avec `where.state`. Un élément déjà en échec au repos n'est pas signalé une seconde fois. `disabled`, `selected` et `expanded` suivent un attribut : ils sont mesurés quand la page le porte. Seul le contraste est mesuré dans un état.
- Dans un élément `scroll x`, axe ne peut pas lire le texte défilé hors de vue : l'avertissement est retiré quand le même élément a été mesuré à une autre largeur dans le même mode ; sinon il reste.
- Les nœuds qu'axe ne sait pas trancher (`incomplete` : fond en dégradé ou en image, superpositions) ne font **pas** échouer : ils produisent l'avertissement `contrast-unverified` (`VRN501`), qui invite à vérifier la capture.

### 3.4 Périmètre de `vernis check`

`check` ne signale que les éléments **dont Vernis est responsable** : ceux qui portent une classe préfixée connue, ceux qu'un `target` sélectionne, et leurs descendants. En mode création, le bloc `page` stylise `body` : toute la page est donc dans le périmètre. Les défauts hors périmètre sont seulement **comptés** dans le résumé (`summary.outsideScope`) ; `vernis audit` sert à les examiner. Un élément sans classe est rattaché à la source de son plus proche ancêtre connu.

**Hors de portée** : le contenu des `<iframe>` et des *shadow DOM* n'est mesuré par aucune règle. Le résumé les compte (`summary.unmeasured`, et une ligne `not measured: …` au format texte), pour que le vert ne passe pas pour une preuve ([D-069](decisions.md)).

### 3.5 Éléments masqués visuellement

Un élément est **masqué visuellement** quand lui-même ou l'un de ses ancêtres découpe tout ce qu'il peint : `clip-path: inset(…)` dont les retraits se rejoignent (`inset(50%)`), `clip: rect(…)` sans surface sur un élément positionné en `absolute` ou `fixed`, ou une boîte d'au plus 1 × 1 px qui masque son débordement. C'est le motif `sr-only` des textes réservés aux lecteurs d'écran (liens d'évitement, légendes de tableau). Rien de ces éléments n'est à l'écran : `fits`, `tap` et `text >=` ne les mesurent pas, et axe-core les exclut déjà de `contrast`. Un lien d'évitement qui devient visible au focus n'est mesuré que dans l'état sans focus : son `tap` et son `fits` dans l'état `:focus` sont en v1 ([D-052](decisions.md)).

### 3.6 Mesure de `distinct`

Un bouton de la couleur de la carte qui le porte a un texte lisible, donc passe `contrast`, mais ne ressemble plus à un bouton (doc 07, question 31, [D-073](decisions.md)).

- **Éléments mesurés** : les éléments déclarés `interactive` (composant, partie, variante ou `target`), visibles et non désactivés, qui peignent un fond. Sans fond, un élément est un texte interactif : rien à distinguer. `audit`, sans map, ne sait pas lesquels le sont et ne mesure pas cette règle.
- **Mesure** : le plus grand contraste entre ce qui entoure l'élément (fonds de ses ancêtres, superposés jusqu'au premier opaque) et son fond ou l'une de ses bordures. Une image ou un dégradé, sur l'élément ou autour : pas de mesure.
- **`distinct`** (jeu intégré) : échoue quand rien ne sépare l'élément de son entourage, c'est-à-dire un contraste sous 1.02 et aucune ombre. Les surfaces d'un thème généré sont toujours plus éloignées (1.04 au moins).
- **`distinct >= N`** : le contraste doit atteindre N, sans compter l'ombre. `distinct >= 3` est le critère WCAG 1.4.11.
- **Limite** : l'entourage est celui du DOM. Un élément positionné au-dessus d'un autre qui n'est pas son ancêtre est comparé au mauvais fond.

## 4. Gravité

- **Erreur** : la commande échoue (code de sortie 1).
- **Avertissement** : signalé sans faire échouer, sauf avec `--strict`.

Par défaut, toutes les garanties ci-dessus sont des erreurs, sauf le composant inutilisé (`known-classes`), `contrast-unverified` et l'usage de `raw`, qui sont des avertissements.

## 5. Politiques de design system

`policy` accepte les mêmes garanties, plus quelques règles propres au design system :

```vrn
policy {
  contrast AA
  text >= s
  tap >= 44px
  radius only s m                      # seuls ces arrondis sont autorisés
  surface accent only in button badge  # l'accent est réservé à ces composants
  raw max 0                            # CSS brut interdit
}
```

| Règle | Forme | Effet | v0 |
|---|---|---|---|
| Restriction d'échelle | `<échelle> only <valeurs…>` | restreint les valeurs autorisées d'une échelle | ✅ |
| Réservation | `<échelle> <valeur> only in <composants…>` | réserve une valeur à certains composants | ✅ |
| Limite de `raw` | `raw max N` | limite le nombre de lignes de `raw` par composant ou par `target` | ✅ |

- Les échelles nommables sont `space`, `text`, `radius`, `surface` et `color` (les rôles, dans `text` et dans `border danger`). La correction d'un `border` de ton refusé est `border strong` ; une surface de ton n'est ni remplacée par une autre, ni proposée à la place d'une autre ([D-089](decisions.md)). Un accent supplémentaire n'est proposé qu'à la place d'un autre ([D-090](decisions.md)) ; réserver `accent` ne réserve pas `accent2`.
- Les valeurs neutres (`0` pour `space`, `none` pour `radius` et `surface`) restent toujours permises par `only` : elles n'ajoutent rien au design ([D-045](decisions.md)).
- Une réservation s'applique aussi aux `target`, qui ne figurent jamais dans la liste des composants.
- La correction proposée est la valeur permise la plus proche dans l'ordre de l'échelle (la plus petite en cas d'égalité), jamais une valeur neutre.
- Une restriction s'applique **partout** : composants, parties, variantes, états et `target`. Par exemple, `surface accent only in button badge` refuse `variant featured { surface accent }` dans `card`.
- Une restriction `only` s'applique aussi aux **valeurs littérales**, même relâchées : avec `space only s m l`, `pad 13px` produit `VRN600`, que le composant ait écrit `relax only-theme-values` ou non (une politique ne s'assouplit pas, principe 2). La correction proposée est le cran permis le plus proche de la valeur littérale. Sur une échelle que la `policy` ne restreint pas, une valeur littérale relâchée est compilée telle quelle (§3). La correction de `VRN400` ne propose jamais une valeur que la `policy` refuserait ([D-055](decisions.md)).
- Les lignes de `raw` se comptent comme au doc 02 §7 (lignes non vides et pas uniquement des commentaires), en additionnant tous les blocs du composant, y compris ceux de ses parties, variantes et états.
- Violations : `VRN600` (restriction d'échelle), `VRN601` (réservation), `VRN602` (limite de `raw`). Ce sont des erreurs statiques.

## 6. Limites assumées

- Les garanties de rendu sont **empiriques** : on mesure un ensemble de largeurs et de pages (`fits` à une vingtaine de largeurs, le reste aux largeurs configurées), on ne prouve rien pour toutes les largeurs possibles. C'est moins fort que les preuves de Rattle, mais mesurable dès aujourd'hui.
- L'**esthétique** n'est pas garantie. Elle passe par `explore` et le jugement humain.
- Une garantie ne vaut que pour les **pages vérifiées** : la liste des pages fait partie de la configuration.
- `text >= xs` (jeu intégré) ne protège que contre les tailles **hors échelle** (`raw`, CSS existant) : `xs` est le plus petit cran. Dans un thème généré, aucun cran ne descend sous 12 px, quels que soient `base` et `scale` ([D-070](decisions.md)) ; dans un thème importé, `xs` vaut ce que dit le design system.
