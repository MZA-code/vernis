# 03 — Les garanties

## 1. Où elles se déclarent, et laquelle s'applique

| Où | Portée | Peut être assouplie ? |
|---|---|---|
| jeu intégré (§1.1) | chaque composant et chaque `target` | oui, par `defaults` ou par un composant (avec `relax`) |
| `defaults { ensures { } }` | chaque composant et chaque `target` | oui, par un composant, avec `relax` |
| `<composant> { ensures { } }` | ce composant, ses parties, ses variantes et ses états | — |
| `policy { }` | tout le projet | **jamais** (règle du design system) |

Chaque garantie est identifiée par sa **règle** : `contrast`, `fits`, `tap`, `text-min` (syntaxe `text >= …`), `only-theme-values`, `reduced-motion`, `css-budget`, `known-classes`, `focus-visible`. La valeur effective d'une règle pour un composant se calcule ainsi ([D-016](decisions.md)) :

1. On part du **jeu intégré**.
2. `defaults` **remplace règle par règle** les valeurs qu'il cite, dans un sens comme dans l'autre (c'est le choix du projet). Les règles qu'il ne cite pas gardent leur valeur intégrée. `relax <règle> "raison"` dans `defaults` retire une règle du jeu intégré.
3. Le composant peut **renforcer** librement une règle. Pour l'**affaiblir** ou la retirer, il doit écrire `relax <règle> "raison"`, puis éventuellement la nouvelle valeur. Une valeur plus faible sans `relax` produit `VRN210`, avec le `relax` à ajouter en suggestion.
4. La `policy` s'applique **en dernier, comme un plancher** : la valeur effective est la plus stricte entre celle obtenue et celle de la politique. Relâcher une règle fixée par une politique produit `VRN211`.

```vrn
carousel {
  row gap m
  ensures { relax fits "défilement horizontal volontaire" }
}
```

La raison est obligatoire (`VRN210` sinon) et reprise dans le rapport (`summary.relaxed`, et une ligne `relaxed …` au format texte, doc 04 §5). La règle se nomme comme le mot-clé de la garantie : `relax contrast`, `relax fits`, `relax tap`, `relax text` (pour `text >= …`), `relax only-theme-values`, `relax reduced-motion`.

« Plus strict » signifie : pour `contrast`, plus exigeant sur le texte courant **et** sur le grand texte (`AA` demande 4.5 et 3 pour le grand texte, `AAA` 7 et 4.5, `contrast >= N` N partout) : `AAA` est plus strict que `AA`, et `contrast >= 4.5` que `AA` ; quand chacun est plus strict quelque part (`AAA` et `contrast >= 5`), le plancher de la `policy` donne le plus grand ratio pour tout texte (`contrast >= 7`) ([D-067](decisions.md)) ; pour `fits`, une plage qui en contient une autre (si aucune ne contient l'autre, le plancher de la `policy` donne leur union) ; pour `tap` et `text >=`, une valeur plus grande ; pour les règles sans valeur, présente plus stricte qu'absente. Les longueurs se convertissent en px avec 1rem = 1em = 16px ; un cran (`text >= xs`) avec le thème.

Le bloc `page`, et tout ce qui n'appartient à aucun composant ni `target`, suit le jeu obtenu après `defaults` et la `policy`.

### 1.1 Jeu intégré

- **Règles par composant** : `contrast AA`, `fits 320..1920`, `tap >= 44px`, `text >= xs`, `only-theme-values`, `reduced-motion`.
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
| Zones tactiles | `tap >= 44px` | rendu | voir §3.2 (WCAG 2.2 : 24 px au niveau AA, 44 px au niveau AAA) | ✅ |
| Taille de texte minimale | `text >= s` · `text >= 14px` | rendu | `font-size` calculée de chaque élément visible (§3.5) qui contient directement du texte non vide ; une valeur d'échelle est convertie en px avec le thème | ✅ |
| Valeurs du thème uniquement | `only-theme-values` | statique | aucune couleur, aucun espacement ni aucune taille littérale dans la source, hors positions typées `LENGTH` (principe 5) et blocs `raw`. Relâchée avec `relax`, la valeur littérale est compilée telle quelle | ✅ |
| Mouvement réduit | `reduced-motion` | statique | toute transition ou animation générée est neutralisée sous `prefers-reduced-motion: reduce` ; un bloc `raw` qui déclare `transition…` ou `animation…` (valeur autre que `none` ou `0s`) est signalé, sauf s'il contient lui-même une règle `@media (prefers-reduced-motion: reduce)` ; les commentaires du bloc sont ignorés ([D-067](decisions.md)) | ✅ |
| Budget CSS | `css-budget 30kb` | statique (projet) | taille du CSS produit, **minifié** puis compressé en gzip (niveau 9) ; 1 kb = 1 000 octets | ✅ |
| Classes connues | `known-classes` | rendu (projet) | sur le DOM rendu de chaque page : toute classe qui commence par le préfixe existe dans `vernis.map.json` (sinon erreur, avec la classe connue la plus proche) ; un composant jamais rencontré donne un avertissement | ✅ |
| Focus visible | `focus-visible` | statique en v0, rendu en v1 | v0 : tout élément `interactive` reçoit un anneau de focus (par construction), posé sur une surface avec laquelle il contraste (doc 04 §2.1, [D-053](decisions.md)) ; un bloc `raw` d'un composant `interactive` qui le retire (`outline: none`, `outline: 0`, `outline: 0 solid red`, `outline-style: none`, `outline-width: 0`) est signalé ; v1 : navigation au clavier et comparaison des styles calculés | ⚠️ partiel |
| Pas de chevauchement | `no-overlap` | rendu | intersections entre boîtes sœurs dans le flux | v1 |
| Longueur de ligne | `measure <= 75ch` | rendu | largeur des blocs de texte rapportée à la taille de police | v1 |
| Stabilité | `no-layout-shift` | rendu | `PerformanceObserver` (CLS) au chargement | v1 |
| Conflit de cascade | `no-cascade-conflict` | rendu | une propriété déclarée par Vernis est écrasée par du CSS existant | v1 |
| Résistance au contenu | `stress` | rendu | textes doublés, mots longs sans coupure, langue RTL injectés avant la mesure | v1 |

### 3.1 Mesure de `fits`

- **Largeurs testées** : celles de `viewports` (configuration, doc 04 §7) comprises dans la plage. Il n'y a pas d'autre liste. Hauteur de la fenêtre : `viewportHeight` (800 px par défaut).
- **Page** : `document.documentElement.scrollWidth <= clientWidth + 1`.
- **Éléments** : pour chaque élément dans le périmètre (§3.4), `scrollWidth <= clientWidth + 1`. La tolérance de 1 px absorbe les arrondis de sous-pixel.
- **Exemptions** : les éléments produits par `truncate` (texte coupé volontairement) ne sont pas mesurés (détectés par `text-overflow: ellipsis` ou `-webkit-line-clamp`), ni les éléments masqués visuellement (§3.5).
- **Élément signalé** : seuls les éléments qui débordent **sans descendant qui déborde lui-même** sont signalés : un conteneur trop étroit pour ses enfants l'est, pas ses ancêtres. Le débordement de la page n'est signalé que si aucun élément ne l'explique.

### 3.2 Mesure de `tap`

- **Éléments mesurés** : `a[href]`, `button`, `input` (sauf `type="hidden"`), `select`, `textarea`, `[role="button"]`, `[tabindex]` (sauf `-1`), et les composants `interactive`.
- **Exemptions** : les éléments en `display: inline` (liens dans un paragraphe : exception « inline » du critère WCAG 2.5.8), les éléments invisibles (`display: none`, `visibility: hidden`, taille nulle, ou masqués visuellement, §3.5) et les éléments désactivés.
- **Mesure** : la largeur **et** la hauteur de la boîte englobante sont supérieures ou égales au seuil.

### 3.3 Mesure de `contrast`

- Le mode sombre est émulé par Playwright (`colorScheme: "dark"`).
- Le contraste, comme toutes les mesures de rendu, est mesuré sur l'**état stable** de la page : transitions et animations finies terminées, animations infinies annulées, quel que soit le moment où le CSS arrive (injecté ou lié). Une couleur intermédiaire, par exemple pendant la transition de `interactive`, n'est jamais mesurée (doc 04 §4, point 3, [D-051](decisions.md)).
- `contrast AA` et `contrast AAA` reprennent le verdict d'axe-core (`color-contrast`, `color-contrast-enhanced`), qui tient compte du grand texte (3 en AA, 4.5 en AAA). Un seuil numérique (`contrast >= 5`) est comparé au ratio mesuré par axe pour chaque nœud, quelle que soit la taille du texte.
- Sans bloc `page`, le fond du mode sombre est celui du canevas du navigateur, qui n'est pas une surface Vernis : axe ne sait pas le lire (`VRN501`) et les rôles n'y sont pas garantis. Une page Vernis en mode création déclare donc `page { surface base }`.
- Les nœuds qu'axe ne sait pas trancher (`incomplete` : fond en dégradé ou en image, superpositions) ne font **pas** échouer : ils produisent l'avertissement `contrast-unverified` (`VRN501`), qui invite à vérifier la capture.

### 3.4 Périmètre de `vernis check`

`check` ne signale que les éléments **dont Vernis est responsable** : ceux qui portent une classe préfixée connue, ceux qu'un `target` sélectionne, et leurs descendants. En mode création, le bloc `page` stylise `body` : toute la page est donc dans le périmètre. Les défauts hors périmètre sont seulement **comptés** dans le résumé (`summary.outsideScope`) ; `vernis audit` sert à les examiner. Un élément sans classe est rattaché à la source de son plus proche ancêtre connu.

### 3.5 Éléments masqués visuellement

Un élément est **masqué visuellement** quand lui-même ou l'un de ses ancêtres découpe tout ce qu'il peint : `clip-path: inset(…)` dont les retraits se rejoignent (`inset(50%)`), `clip: rect(…)` sans surface sur un élément positionné en `absolute` ou `fixed`, ou une boîte d'au plus 1 × 1 px qui masque son débordement. C'est le motif `sr-only` des textes réservés aux lecteurs d'écran (liens d'évitement, légendes de tableau). Rien de ces éléments n'est à l'écran : `fits`, `tap` et `text >=` ne les mesurent pas, et axe-core les exclut déjà de `contrast`. Un lien d'évitement qui devient visible au focus n'est mesuré que dans l'état sans focus : la mesure de l'état `:focus` est en v1 ([D-052](decisions.md)).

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

- Les échelles nommables sont `space`, `text`, `radius`, `surface` et `color` (les rôles).
- Les valeurs neutres (`0` pour `space`, `none` pour `radius` et `surface`) restent toujours permises par `only` : elles n'ajoutent rien au design ([D-045](decisions.md)).
- Une réservation s'applique aussi aux `target`, qui ne figurent jamais dans la liste des composants.
- La correction proposée est la valeur permise la plus proche dans l'ordre de l'échelle (la plus petite en cas d'égalité), jamais une valeur neutre.
- Une restriction s'applique **partout** : composants, parties, variantes, états et `target`. Par exemple, `surface accent only in button badge` refuse `variant featured { surface accent }` dans `card`.
- Une restriction `only` s'applique aussi aux **valeurs littérales**, même relâchées : avec `space only s m l`, `pad 13px` produit `VRN600`, que le composant ait écrit `relax only-theme-values` ou non (une politique ne s'assouplit pas, principe 2). La correction proposée est le cran permis le plus proche de la valeur littérale. Sur une échelle que la `policy` ne restreint pas, une valeur littérale relâchée est compilée telle quelle (§3). La correction de `VRN400` ne propose jamais une valeur que la `policy` refuserait ([D-055](decisions.md)).
- Les lignes de `raw` se comptent comme au doc 02 §7 (lignes non vides et pas uniquement des commentaires), en additionnant tous les blocs du composant, y compris ceux de ses parties, variantes et états.
- Violations : `VRN600` (restriction d'échelle), `VRN601` (réservation), `VRN602` (limite de `raw`). Ce sont des erreurs statiques.

## 6. Limites assumées

- Les garanties de rendu sont **empiriques** : on mesure un ensemble de largeurs et de pages, on ne prouve rien pour toutes les largeurs possibles. C'est moins fort que les preuves de Rattle, mais mesurable dès aujourd'hui.
- L'**esthétique** n'est pas garantie. Elle passe par `explore` et le jugement humain.
- Une garantie ne vaut que pour les **pages vérifiées** : la liste des pages fait partie de la configuration.
- `text >= xs` (jeu intégré) ne protège que contre les tailles **hors échelle** (`raw`, CSS existant) : `xs` est le plus petit cran. Sa valeur en pixels dépend du thème (10,24 px avec `base 16px` et `scale 1.25`).
