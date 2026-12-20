# Retour de revue — prototype v0 de Vernis

> Revue indépendante du 19 décembre 2026, faite selon [`revue-v0-brief.md`](revue-v0-brief.md), sur le commit `7cb1a22` (J0 à J9 et le brief). Aucun fichier du dépôt n'a été modifié, sauf celui-ci. Aucun appel à l'API Anthropic, aucune expérience E2 ou E3 lancée. Les projets d'essai ont été créés dans le dossier temporaire du système. Le seul service extérieur consulté est la documentation publique de l'API, pour vérifier la valeur de l'en-tête `anthropic-version` du test de budget (`2026-10-21` : valeur correcte).
>
> Dans ce document, **démontré** signifie : reproduit par une commande, ou lu dans le code avec un cas d'entrée précis. **Probable** signifie : déduit du code, sans reproduction.

## 1. Verdict

**Non en l'état, mais proche.** L'outillage est sérieux : 508 tests verts, une sortie déterministe, des diagnostics de bonne qualité, et la boucle « check puis première correction » converge en 8 itérations sur un projet neuf. Il reste cependant un défaut bloquant. Quand le CSS est injecté (`inject: true`, le défaut), les transitions de `interactive` faussent la mesure de contraste : `vernis check` signale un `VRN500` faux et instable sur le `button` même que crée `vernis init` (R-001). Trois défauts majeurs s'y ajoutent :
- l'anneau de focus est invisible sur tout bouton `surface accent` (R-002) ;
- un sélecteur `target` permet de contourner `raw max 0` et `only-theme-values` (R-003) ;
- le serveur local plante sur une URL mal encodée (R-005).

Il faut corriger R-001 à R-005 avant de lancer E2 et E3, sinon elles mesureraient en partie des défauts de l'outil.

**Nombre de constats** : 1 bloquant, 4 majeurs, 16 mineurs, 6 suggestions (27 au total).

## 2. Résultats des commandes

Les mesures viennent d'une machine Windows 11, avec Node 26.13.1 et Git Bash.

| Commande | Résultat |
|---|---|
| `npm run typecheck` | vert (0,8 s) |
| `npm run test:unit` | 15 fichiers, **431 tests réussis, 1 sauté** (le test de budget par l'API, faute de clé), 1,4 s |
| `npm run test:render` | 4 fichiers, **77 tests réussis**, 18,1 s |
| `npm test` | **508 réussis, 1 sauté**, 18,5 s |
| `npm run build` | vert (0,9 s) |
| `check` sur `examples/landing` | `ok: true` : 0 erreur, 0 avertissement, 1 page × 6 largeurs × 2 modes, 2,7 s |
| `check` sur `examples/ds-integration` | `ok: true` : 0 diagnostic, 2 pages, mode clair seulement, `outsideScope: 3` (les défauts volontaires du site) |
| `npm run skill` | `SKILL.md` régénéré à l'identique : `git status` reste vide, 5 739 caractères, environ 1 640 tokens estimés |
| Performance de `build` (50 composants, en mémoire) | 12 ms en moyenne (objectif : moins de 200 ms) ; 0,63 s par la CLI, démarrage de Node compris |
| Performance de `check` (10 pages × 6 largeurs × 2 modes) | **16,9 s** (objectif : moins de 15 s), voir R-012 |
| Entrée en CRLF avec BOM (copie de `landing`) | CSS et map **identiques à l'octet** à ceux de la version LF ; aucun CR dans la sortie |

## 3. Critères d'acceptation (doc 06 §10)

| Critère | État | Preuve |
|---|---|---|
| `vernis check` passe au vert sur les deux exemples | **tenu**, avec une réserve | Commandes du §2. Réserve : le bouton principal du hero de `landing` a un anneau de focus invisible, qu'aucune garantie ne voit (R-002). |
| Toutes les fixtures défectueuses sont détectées, avec le bon code et la bonne position | **tenu** | `fixtures-syntax`, `fixtures-static` et `render/fixtures` comparent le code et la ligne:colonne exacts. Mais les fixtures n'ont laissé passer R-001 que parce qu'aucune ne combine CSS injecté, `interactive` et `surface` (R-019). |
| Le test en boucle fermée de J6 passe | **tenu** | `tests/render/closed-loop.test.ts`, au moins 25 cas, des trois familles. Réserves : une première correction peut traiter le symptôme et ajouter un avertissement (R-010), et la correction de `VRN405` peut casser le CSS (R-011). |
| CSS déterministe, y compris entre Windows, macOS et Linux, et sans dépendance | **partiel** | Vérifié sous Windows seulement. Confirmé ici : deux compilations identiques, CRLF et BOM sans effet, LF, aucun `\` dans la map ni dans le rapport de `check`. Restent `localeCompare` dans `css-budget` (R-016) et l'absence de tout test multiplateforme. |
| Le mode intégration ne modifie pas le rendu de la page existante hors de la fonctionnalité et des `target` | **tenu** sur l'exemple | `integrate.test.ts` : 2 pages × 6 largeurs comparées pixel à pixel, plus un test qui prouve que la comparaison peut échouer. La méthode (taille figée des éléments masqués) est consignée dans D-048 et reportée au doc 06 §5 (voir le §5.1). |
| La *skill* fait moins de 2 000 tokens | **partiel** | 5 739 caractères, soit 1 640 tokens à 3,5 caractères par token, mais 1 913 à 3 caractères par token. Le texte est fait surtout de signatures et de ponctuation : la marge est incertaine (R-025). Pas de mesure par l'API. |
| Résultats de E1, E2 et E3 documentés | **partiel** | E1 fait et honnête (H1 seulement partiellement confirmée). E2 et E3 sont préparées, sans résultats. |

## 4. Jalons

**J0 — Amorçage : tenu.** Commit `9cee2a6`. Le dépôt a un `package.json` avec les scripts du doc 06 §3, un `tsconfig` strict (plus `noUncheckedIndexedAccess` et `exactOptionalPropertyTypes`), un `.gitattributes` en `eol=lf` et un `.gitignore`. Les scripts npm n'utilisent pas de shell POSIX. Les versions sont figées. Manque : `@types/culori` n'est consigné nulle part (R-009).

**J1 — Schéma, lexer, parseur, AST : tenu.**
- Les exemples des docs 02, 03 et 05 sont analysés par `docs-examples.test.ts`, et l'exemple `explore` produit `VRN105`.
- Les 15 fichiers invalides sont dans `fixtures/syntax`, avec code, ligne et colonne exacts.
- Le parseur reprend après une erreur. Il lance une exception `Recover` en interne, mais toujours rattrapée.
- J'ai essayé une vingtaine d'entrées malformées : aucun plantage du parseur. En revanche, trois erreurs de l'utilisateur sortent en `VRN903` (« erreur interne »), sans position : un sélecteur `target` invalide (R-003), un sélecteur vide, et une police dont le nom finit par `\` (R-006).
- Les tests seraient bien en échec si un code ou une position changeait.

**J2 — Générateur de thème : tenu.** `theme.test.ts` couvre les 120 jeux de paramètres, soit 240 thèmes avec les deux modes, sur les couleurs telles qu'émises (arrondies et dans le gamut). Le test échouerait si une paire passait sous la cible. Écart : la marge de 0,05 du fond `accent` (D-046, point 8) n'est pas reportée au doc 04 §2.2 (R-009). Défaut de conception que ce test ne peut pas voir : le rôle `accent` de la surface `accent` est blanc, et il sert aussi à colorer l'anneau de focus (R-002).

**J3 — Compilation en CSS : tenu.**
- `examples/landing` est complet : hero, fonctionnalités, tarifs, FAQ, pied de page.
- Des snapshots existent pour `landing` et pour les exemples des docs 02 et 05. La comparaison à l'octet de deux compilations se fait dans un même processus, ce qui est faible (R-019).
- `vernis.map.json` est présent.
- D-044 (sortie imprimée par Vernis) est justifiée et reportée au doc 04 §3.3.
- Manques : un sélecteur `target` n'est pas validé (R-003) ; deux noms différents peuvent produire la même classe sans aucun message (R-014).

**J4 — Garanties statiques et politiques : tenu, avec un trou.**
- Il y a une fixture par règle, et les tests vérifient le code et la position.
- Trou : une valeur littérale relâchée (`relax only-theme-values`) échappe aux restrictions d'échelle de la `policy` (R-004).
- Deux détections sont faciles à tromper : la détection de `prefers-reduced-motion` (R-013) et celle de l'outline retiré (R-011).
- Le départage de `css-budget` utilise `localeCompare` (R-016).

**J5 — Vérificateur de rendu : partiel.**
- Les cinq défauts du jalon sont détectés, les exemples propres passent, et `--screenshots` est testé.
- Mais l'injection du CSS **après** le chargement déclenche les transitions de `interactive` : le contraste est mesuré au milieu de la transition (R-001, bloquant).
- Le serveur local plante sur une URL mal encodée (R-005).
- `VRN902` n'a aucun test (point signalé par l'agent).

**J6 — Diagnostics et suggestions : tenu.**
- La boucle fermée couvre la syntaxe, les garanties statiques et le rendu.
- Les formats texte et JSON suivent le doc 04 §5, avec un snapshot.
- Ma boucle sur un projet neuf (§6) a convergé en 8 itérations.
- Réserves : la correction de contraste traite le symptôme (R-010) ; le `result` des corrections de contraste peut être faux (R-017), celui des corrections de `tap` est approximatif (R-018) ; la correction de `VRN405` peut casser le CSS (R-011) ; l'indication donnée sans correction peut être fausse (R-001).

**J7 — Mode intégration : tenu.**
- `examples/ds-integration` contient l'import DTCG, la `policy`, un `target` et la fonctionnalité.
- La non-régression est vérifiée par 12 comparaisons pixel à pixel, et un test prouve que la comparaison peut détecter un écart.
- Les choix de D-048 sont consignés et reportés dans la spécification.
- Voir le §5.1 pour la question de la taille figée.

**J8 — *Skill* agent : tenu, budget non mesuré.**
- La *skill* est dérivée du schéma, et la régénération est identique à l'octet.
- L'en-tête est valide, l'exemple compile sans diagnostic, et le test vérifie que chaque mot-clé v0 apparaît.
- Le budget n'est qu'estimé (R-025).
- Le générateur importe `cli.ts`, donc Playwright (voir le §5.1).

**J9 — Expériences : partiel, comme annoncé.**
- E1 est faite et honnête.
- E2 et E3 sont préparées, et le lanceur ne fait qu'afficher les commandes sans `--approved` (vérifié dans `experiments/launch.mjs:50`).
- Biais possible de E2 : les dossiers d'exécution contiennent le chemin absolu du dépôt, et les outils de l'agent ne sont pas confinés à ces dossiers (R-021).

**Définition de « terminé » (doc 08 §6)** :
- un commit par jalon, plus deux commits de documentation et le commit D-043 : conforme ;
- décisions consignées de D-040 à D-050 ;
- spécification mise à jour, sauf les écarts du §7.

## 5. Constats

Les constats sont triés par gravité. Chaque fichier cité est relatif à la racine du dépôt.

### R-001 — bloquant — Le CSS injecté déclenche les transitions et fausse le contraste mesuré
- **Où** : `src/check/check.ts:223-241` (`goto(..., 'load')` ligne 223, `addStyleTag` ligne 235, puis sonde et axe sans attendre) ; `src/compile/emit.ts:141-145` (`transition` posée par `interactive`) ; indication trompeuse en `src/check/check.ts:434-437`.
- **Description** :
  - Quand la page ne lie pas `dist/vernis.css` (cas par défaut, `inject: true`), le CSS est ajouté après le premier rendu.
  - Chaque élément `interactive` a une `transition` sur `background-color` et `color` : son fond et son texte passent alors en 150 ms des couleurs du navigateur à celles du thème.
  - axe mesure pendant cette transition. Résultat : un `VRN500` **faux et instable** (ratio mesuré à 3, puis 2,15, d'une exécution à l'autre) sur un bouton `surface accent` parfaitement lisible, c'est-à-dire le `button` que crée `vernis init`.
  - L'indication du message est fausse : « give it a surface » s'adresse à un élément qui en a déjà une.
  - **Démontré.**
- **Reproduire** (dans un dossier temporaire) :
  - `vernis.config.json` : `{ "entry": "main.vrn", "pages": ["index.html"], "viewports": [1024], "schemes": ["light"] }` ;
  - `main.vrn` : `page { surface base; text m }` et `button { pad x l y m; text m medium; surface accent; interactive }` ;
  - `index.html` : une page sans `<link>`, avec `<button class="v-button">Buy now</button>` ;
  - `vernis check` donne `error VRN500` 6 fois sur 6, avec un ratio mesuré de 3, 3, 3, 2,15, 3 et 3.
  - Contre-épreuves : la même page avec `<link rel="stylesheet" href="dist/vernis.css">` est verte, et le même composant sans `interactive` est vert.
  - Mesure directe : après `addStyleTag`, le fond et la couleur calculés du bouton ont encore des valeurs intermédiaires à 38, 84, 132 et 179 ms.
- **Correction proposée** :
  - Injecter le CSS avant le premier rendu : `page.route` sur le document HTML pour y insérer un `<style>` en fin de `<head>`, ou `addInitScript`.
  - À défaut, terminer les animations avant toute mesure : `document.getAnimations().forEach(a => a.finish())` après l'injection. Émuler `reducedMotion: 'reduce'` neutraliserait aussi les transitions de Vernis, mais changerait les conditions du rendu.
  - Ajouter une fixture de rendu « CSS injecté + `interactive` + `surface accent` » qui doit rester verte.
  - Revoir l'indication de `contrast` quand l'élément a déjà une `surface`.
- **Référence** : principe 1 ; doc 04 §4, point 3 ; doc 03 §3.3.

### R-002 — majeur — Anneau de focus invisible sur les éléments `interactive` en `surface accent`
- **Où** : `src/compile/emit.ts:144` (`outline: 2px solid var(--v-accent)`, décalé de 2px) ; `src/theme/generate.ts:185` et `:191` (le rôle `accent` d'une surface est cherché dans la teinte, et retombe sur `fg` quand aucune clarté ne convient : sur la surface `accent`, c'est le blanc).
- **Description** :
  - L'anneau prend la couleur du rôle `accent` de la surface courante, comme le prescrit le doc 04 §2.1. Sur `surface accent`, ce rôle vaut le texte de l'accent, c'est-à-dire le blanc pour toutes les teintes hors jaunes.
  - Or l'anneau est décalé de 2px : il est dessiné **hors** de l'élément, sur le fond du parent.
  - Mesures en mode clair (teintes 250, 28 et 210) : contraste 1,04 sur `base` ; sur `raised`, blanc sur blanc. En mode sombre, pour les jaunes (teinte 100) : 1,24.
  - Concrètement, le bouton du hero de `landing` (« Start for free ») et le bouton de `vernis init` ont un focus clavier invisible, alors que `focus-visible` est annoncé « par construction » (doc 03 §3).
  - **Démontré** : calcul sur le thème généré, et mesure dans Chromium par tabulation sur `examples/landing/index.html`, qui donne `outline: oklch(1 0 0) solid 2px offset 2px` avec un fond de parent transparent sur la page `base`.
- **Reproduire** : construire `landing`, ouvrir la page dans Chromium, appuyer sur Tab jusqu'à « Start for free », puis lire `getComputedStyle(document.activeElement).outlineColor`.
- **Correction proposée** : colorer l'anneau avec le rôle du **parent**, par exemple une variable `--v-ring` posée par `surface` à la valeur de l'`accent` de la surface englobante. Autre solution : un anneau double (`outline` et `box-shadow` contrastés) qui ne dépend pas du fond. Modifier le doc 04 §2.1 et ajouter un test : contraste ≥ 3 entre l'anneau et le fond de chaque surface parente (WCAG 1.4.11).
- **Référence** : doc 04 §2.1 (« Focus ») ; doc 03 §3 (`focus-visible`) ; principe 3.

### R-003 — majeur — Le sélecteur `target` n'est pas validé : injection de CSS et contournement de la `policy`
- **Où** : `src/resolve/validate.ts:98-100` (aucune vérification du sélecteur) ; `src/compile/compile.ts:171-180` et `src/compile/rules.ts:42` (sélecteur imprimé tel quel).
- **Description** :
  - `target ".x { background: #f0f; transition: all 3s; outline: none } .y" { pad m }` compile **sans aucun diagnostic**, même avec `policy { raw max 0 }`.
  - Le CSS arbitraire se retrouve hors couche, à la fin de `vernis.css`. Il échappe à `raw max`, à `only-theme-values`, à `reduced-motion` et à `focus-visible`, et n'apparaît pas dans le décompte de `raw`.
  - Un sélecteur simplement invalide (`"..bad"`, `""`) produit un `VRN903` « Internal error », sans position.
  - **Démontré.**
- **Reproduire** : le fichier ci-dessus, en mode `integrate`, avec `vernis build` : sortie `✓ 0 errors` et, à la fin du CSS, `.x { background: #f0f; … } .y {`.
- **Correction proposée** : valider le sélecteur dès la résolution. Il doit former une liste de sélecteurs complète, sans `{`, `}` ni `;` hors chaînes, et être analysable par Lightning CSS seul (`.sel{}`). En cas d'échec : `VRN201` à la position de la chaîne. Ajouter une fixture.
- **Référence** : principes 2 et 7 ; doc 05 §4 ; CLAUDE.md (diagnostic avec position, `VRN903` réservé aux bugs).

### R-004 — majeur — Une valeur littérale relâchée échappe aux restrictions d'échelle de la `policy`
- **Où** : `src/guarantees/static.ts:39-45` (un argument littéral fait `continue` avant la vérification de la `policy`).
- **Description** :
  - Avec `policy { radius only s m; space only s m l }`, un composant qui écrit `ensures { relax only-theme-values "legacy" }` puis `pad 13px; radius 3px` compile sans erreur.
  - La `policy` est donc contournée par un `relax` du composant, sauf si elle déclare elle-même `only-theme-values`.
  - Le doc 03 dit qu'une restriction « s'applique partout » (§5) mais aussi qu'une valeur littérale relâchée « est compilée telle quelle » (§3) : la spécification ne tranche pas.
  - **Démontré.**
- **Reproduire** : `policy { radius only s m }`, puis `card { ensures { relax only-theme-values "x" }; radius 3px }`, puis `vernis build` : `✓ 0 errors`.
- **Correction proposée** : une échelle restreinte par `only` refuse aussi les littéraux (`VRN600`, avec le cran permis le plus proche en correction). Autre solution : `relax only-theme-values` produit `VRN211` dès que la `policy` restreint une échelle. À consigner, avec la clarification du doc 03 §5.
- **Référence** : principe 2 (« Une politique ne peut pas être assouplie par un composant ») ; doc 03 §1, point 4, et §5.

### R-005 — majeur — Le serveur local plante sur une URL mal encodée
- **Où** : `src/check/server.ts:45` (`decodeURIComponent` sans `try`, dans une fonction asynchrone lancée avec `void`).
- **Description** :
  - Une ressource de la page dont l'URL contient un `%` invalide, par exemple `<img src="/%E0%A4%A">`, lève une `URIError` non rattrapée.
  - Le processus s'arrête avec une trace de pile et le code 1 (comme une garantie violée), sans rapport, sans JSON et sans `vernis-report.json`.
  - **Démontré.**
- **Reproduire** : une page avec `<img src="/%E0%A4%A" alt="">`, puis `vernis check` : `URIError: URI malformed at …/server.js:37`.
- **Correction proposée** : rattraper l'erreur et répondre 400. Plus généralement, mettre le corps du gestionnaire dans un `try` qui répond 500.
- **Référence** : CLAUDE.md (« pas d'exception pour une erreur de l'utilisateur ») ; doc 04 §5 (sortie JSON toujours valide).

### R-006 — mineur — Nom de police terminé par `\` : `VRN903`
- **Où** : `src/theme/generate.ts:238` (seul `"` est échappé).
- **Description** : `fonts { body "Evil\\" }` produit une chaîne CSS non fermée, que Lightning CSS refuse : `VRN903` « Internal error », sans position. **Démontré.**
- **Correction proposée** : échapper `\` puis `"`, ou refuser les caractères de contrôle et `\` (`VRN300` à la position de la chaîne).
- **Référence** : CLAUDE.md (format des diagnostics).

### R-007 — mineur — Un paramètre de thème invalide n'arrête pas la compilation (code de sortie 1)
- **Où** : `src/resolve/validate.ts:314` (`VRN201` devient `VRN300`) ; `src/schema/diagnostics.ts:144` (`isUsageError` exclut `VRN3xx`) ; `src/theme/params.ts:46`.
- **Description** :
  - `theme { hue 360.5 }` donne `VRN300` et un code de sortie 1. Le CSS est quand même écrit, avec la teinte par défaut 250.
  - Or la même faute dans un composant donnerait `VRN201` et un code 2.
  - Le doc 04 §1 dit qu'une erreur de schéma arrête le pipeline. D-047, point 7 justifie que la génération ne plante pas, mais pas le code de sortie.
  - **Démontré.**
- **Correction proposée** : traiter `VRN300` comme une erreur d'usage (code 2, pipeline arrêté), ou le consigner explicitement dans le doc 04 §6.

### R-008 — mineur — Plages de valeurs non bornées
- **Où** : `src/schema/keywords.ts:236` (`base`) et `:202` (`ratio`).
- **Description** :
  - `base 0px` est accepté : tous les crans de texte valent `0rem`, et `text >= xs` vaut 0, si bien que rien n'est signalé.
  - `ratio 0/0` est émis tel quel.
  - **Démontré.**
- **Correction proposée** : borner `base` (par exemple de 10 à 32 px) et refuser un `ratio` nul.

### R-009 — mineur — Écarts à la spécification et dépendance non consignés
- **Description** :
  - **La marge de 0,05 du fond `accent`** (D-046, point 8) n'apparaît pas au doc 04 §2.2 et §2.3 (`grep 0.05` dans le doc 04 ne trouve rien).
  - **L'organisation du dépôt** du doc 06 §4 (`src/checks/static`, `src/checks/render`, `src/verify/`, `tests/snapshots/`) n'est pas celle du code (`src/check/`, `src/guarantees/`, `src/fix/`, `tests/unit/__snapshots__`). Aucune décision ne le consigne.
  - **Le champ `emit` du schéma** (doc 08 §3) est absent : l'émission vit dans `src/compile/emit.ts`, aiguillée par le nom du mot-clé.
  - **`@types/culori` 4.0.1** figure dans `package.json` sans décision.
- **Correction proposée** : une entrée D-051 qui reporte ces écarts dans les docs 04, 06 et 08.
- **Référence** : CLAUDE.md (« Toute nouvelle dépendance est une décision » ; ne pas modifier la spécification sans la consigner) ; doc 08 §6.

### R-010 — mineur — La correction de contraste traite le symptôme et ajoute un avertissement
- **Où** : `src/check/fixes.ts:125-140` et `src/check/check.ts:434-437` (`rawSetsColors` ne regarde que le `raw` de l'élément lui-même).
- **Description** :
  - Pendant ma boucle (§6), `card { raw { color: #9ab } }` rendait illisible `card.title`.
  - La première correction proposée, « Add `surface raised` » sur la partie, fait disparaître `VRN500`. Mais elle donne au titre un fond blanc et une ombre, et provoque un nouveau `VRN501` (« partially obscured »).
  - Ni le message ni la correction ne désignent la vraie cause, le `raw` de l'ancêtre.
  - **Démontré.**
- **Correction proposée** : quand un ancêtre propriétaire porte un `raw` qui fixe `color` ou `background`, le désigner dans le message et ne pas proposer de `surface`. Proposer une surface sans ombre (`base`, `sunken`) avant `raised`. Faire échouer la boucle fermée quand un avertissement nouveau apparaît.
- **Référence** : doc 04 §4 (table des suggestions) ; principe 6.

### R-011 — mineur — La correction de `VRN405` peut casser le CSS
- **Où** : `src/guarantees/static.ts:163` (l'expression régulière n'est pas ancrée sur `;`).
- **Description** :
  - `raw { outline: 0 solid red; }` dans un composant `interactive` est bien détecté.
  - Mais la correction ne supprime que `outline: 0 `, et laisse `solid red;`. La recompilation échoue alors en `VRN107`.
  - **Démontré.**
- **Correction proposée** : supprimer la déclaration entière, jusqu'au `;` ou à la `}`. Ajouter ce cas aux fixtures.
- **Référence** : doc 04 §5 (« La première suggestion doit être directement applicable »).

### R-012 — mineur — `check` dépasse l'objectif de performance
- **Où** : `src/check/check.ts:238` et `:270` (la sonde complète tourne deux fois par visite, la seconde seulement pour rattacher les sélecteurs d'axe).
- **Description** : 10 pages × 6 largeurs × 2 modes prennent 16,9 s (objectif : 15 s, doc 04 §8). Le résultat dépend de la machine. **Démontré** sur ce poste.
- **Correction proposée** : une seconde passe qui ne fait que rattacher les sélecteurs (une fonction `owners` séparée), ou lancer axe avant la sonde unique.

### R-013 — mineur — Un commentaire suffit à neutraliser `reduced-motion`
- **Où** : `src/guarantees/static.ts:131` (`raw.css.includes('prefers-reduced-motion')`).
- **Description** : `raw { /* prefers-reduced-motion handled elsewhere */ transition: all 1s; }` ne produit pas `VRN401`. **Démontré.**
- **Correction proposée** : retirer les commentaires avant le test, et exiger une règle `@media (prefers-reduced-motion: reduce)`.

### R-014 — mineur — Collision de classes sans message
- **Où** : `src/compile/compile.ts:138`, `:151` et `:157`.
- **Description** : un composant `a--b` et la variante `b` du composant `a` produisent la même classe `.v-a--b`. La seconde entrée écrase la première dans la map, sans aucun message (de même pour les noms qui contiennent `__`). **Démontré** : compilation sans diagnostic.
- **Correction proposée** : interdire `--` et `__` dans les noms de composant, de partie et de variante (`VRN201`), ou signaler la collision (`VRN203`).

### R-015 — mineur — Chemins absolus et `\` dans le rapport des erreurs de configuration
- **Où** : `src/cli.ts:134-139` ; `src/config.ts:87`, `:92` et `:97`.
- **Description** : un `VRN900` cite le chemin absolu Windows, par exemple `C:\\Users\\…\\bad.json`, dans `message`. La sortie JSON dépend donc de la machine et contient des `\`. **Démontré.**
- **Correction proposée** : citer le chemin relatif au dossier courant, avec des `/`.
- **Référence** : CLAUDE.md, section Environnement (« n'écris jamais de `\` dans la map ou le rapport »).

### R-016 — mineur — `localeCompare` dans le départage de `css-budget`
- **Où** : `src/guarantees/static.ts:338`.
- **Description** : le message de `VRN402` départage les composants de même taille avec `localeCompare`, qui dépend de la langue du système. D-047 l'a remplacé ailleurs par l'ordre des points de code.
- **Correction proposée** : réutiliser `compareText` de `report.ts`.
- **Référence** : principe 11 ; D-047, point 5.

### R-017 — mineur (probable) — `result` faux pour la correction « Use role fg »
- **Où** : `src/check/fixes.ts:120`.
- **Description** : le contraste annoncé est calculé avec le `fg` de la surface **de l'élément**, à défaut celui de `base`. Pour une partie posée sur un parent `surface accent` (par exemple `card--featured .card__body`), `var(--v-fg)` vaut en réalité le texte de l'accent. Le chiffre annoncé est donc faux, même si la correction fonctionne. Lu dans le code, non reproduit.
- **Correction proposée** : faire lire par la sonde la valeur calculée de `--v-fg` sur l'élément.

### R-018 — mineur — `result` approximatif pour `tap`
- **Où** : `src/check/fixes.ts:68` ; `src/check/check.ts:374-386`.
- **Description** :
  - `result` vaut `max(mesure, seuil)` (« about 44×44px »), et non la taille que donneront les crans choisis, qui sont arrondis vers le haut.
  - `measured` vient du pire échantillon, alors que la correction combine la largeur la plus petite et la hauteur la plus petite du groupe, qui peuvent venir d'échantillons différents. L'incohérence signalée par l'agent de J7 est réelle.
  - De plus, sur un élément de largeur fixe (`width 30px`, avec `box-sizing: border-box`), augmenter `pad` ne grandit pas la boîte : la correction ne corrige pas. **Probable.**
- **Correction proposée** : calculer `result` à partir des crans retenus, et annoncer la mesure combinée dans le message.

### R-019 — mineur — Tests trop faibles sur des points sensibles
- **Description** :
  - Aucune fixture de rendu ne combine CSS injecté, `interactive` et `surface` : c'est pourquoi R-001 est passé.
  - Aucun test sur la couleur de l'anneau de focus (R-002).
  - Le test de déterminisme compile deux fois dans un même processus.
  - Le catalogue du doc 04 §5 n'est pas comparé à `CATALOG` (il est recopié à la main dans la spécification).
  - `VRN902` n'a pas de test.
- **Correction proposée** : ajouter ces tests. Pour `VRN902`, une option interne qui donne le chemin de l'exécutable (doc 07, question 20).

### R-020 — mineur — Le plancher de contraste de la `policy` ne compare que les ratios
- **Où** : `src/guarantees/values.ts:56-59` et `:74-85`.
- **Description** :
  - Avec `policy { contrast >= 4.5 }` et un composant en `contrast AA`, les ratios sont égaux : `AA` est gardé. Or `AA` admet 3 pour le grand texte, et la politique, qui demande 4,5 partout, n'est pas tenue.
  - Même chose pour `contrast AAA` (4,5 pour le grand texte) face à `contrast >= 5`.
  - C'est conforme à la définition de « plus strict » du doc 03 §1, mais cette définition est incomplète. Lu dans le code.
- **Correction proposée** : quand la `policy` donne un seuil numérique, le comparer aussi au seuil du grand texte, ou appliquer les deux mesures. À trancher dans le doc 03 §1.

### R-021 — mineur (probable) — Biais possible de E2 : agents non confinés à leur dossier
- **Où** : `experiments/lib.mjs:8` (le `check.mjs` de chaque exécution contient le chemin absolu de `dist/cli.js`) ; `experiments/launch.mjs:28` (`Read`, `Glob` et `Grep` sans restriction de chemin).
- **Description** : D-050 affirme que « l'agent ne lit ni Vernis ni les autres exécutions ». Rien ne l'empêche pourtant de lire la spécification ou les autres dossiers, puisqu'il en voit le chemin.
- **Correction proposée** : copier `dist/` dans chaque dossier d'exécution, ou passer par un lien neutre, et restreindre les outils au dossier courant. À défaut, consigner le biais dans `experiences.md`.

### R-022 — suggestion — `npm test` appelle l'API dès qu'une clé est présente
- **Où** : `tests/unit/skill.test.ts:55-64`.
- **Description** : le test envoie `SKILL.md` à l'endpoint de comptage dès que `ANTHROPIC_API_KEY` est défini. C'est conforme au doc 06 §9, mais un développeur qui a une clé dans son environnement consomme de l'API et envoie un fichier du dépôt sans le vouloir.
- **Correction proposée** : rendre l'appel explicite, par exemple avec `VERNIS_COUNT_TOKENS=1`.

### R-023 — suggestion — Chemins de `use` et de `theme from` hors du projet
- **Où** : `src/resolve/load.ts:64` ; `src/theme/import.ts:51`.
- **Description** : `use "../../x.vrn"` sort du dossier de la configuration sans aucun message. Ce n'est pas dangereux (le fichier est seulement analysé), mais la map et le rapport contiennent alors des chemins en `../`. Un chemin absolu (`/etc/x.vrn`) est silencieusement traité comme relatif.
- **Correction proposée** : un avertissement quand le chemin sort du dossier de la configuration, et un refus des chemins absolus.

### R-024 — suggestion — `vernis init` ne crée pas de page
- **Où** : `src/cli.ts:234-250`.
- **Description** : le premier `vernis check` après `init` répond `VRN901` « No page matches "*.html" », avec le code 2.
- **Correction proposée** : créer un `index.html` minimal qui lie `dist/vernis.css`, ce qui éviterait aussi R-001, ou le dire dans le message de `init`.

### R-025 — suggestion — Contenu et budget de la *skill*
- **Description** :
  - `contrast AA|AAA` apparaît deux fois : une fois dans le jeu intégré, une fois dans « Other forms ».
  - La redéfinition des rôles par les surfaces, la clé `pages` et l'obligation de lier `dist/vernis.css` sont absentes.
  - L'estimation varie de 1 640 tokens (3,5 caractères par token) à 1 913 (3 caractères par token), et à environ 1 600 en morceaux lexicaux : le budget de 2 000 n'est pas garanti.
- **Correction proposée** : mesurer avec l'endpoint dès qu'une clé est disponible (avec l'accord de l'humain), dédupliquer les formes, et ajouter une ligne sur la configuration.

### R-026 — suggestion — `text >= 14px` écrit hors d'un `ensures`
- **Description** : dans un composant, `text >= 5px` donne un `VRN201` générique (« Invalid argument `>=` for `text` »), sans dire que cette forme appartient à `ensures`. **Démontré.**
- **Correction proposée** : quand une forme existe pour ce mot-clé dans un autre contexte, le dire, comme le fait déjà `VRN209`.

### R-027 — suggestion — Le format texte répète le message sans correction
- **Où** : `src/report/report.ts:122`.
- **Description** : sans correction, la ligne 3 d'un diagnostic de rendu reprend tout le message, mesure comprise, alors que la ligne 2 l'a déjà donnée. C'est un choix documenté (ligne 103), mais il allonge la sortie sans information nouvelle.
- **Correction proposée** : en ligne 3, n'afficher que l'indication (`hint`).

### 5.1 Évaluation des points signalés par les agents d'implémentation (brief §4.6)

| Point | Évaluation |
|---|---|
| **J3, D-044** : sortie imprimée par Vernis | **Justifié et consigné** (doc 04 §3.3). Lightning CSS valide toujours la sortie entière (une erreur y est un `VRN903`). Défaut lié : le sélecteur `target` n'est validé qu'à ce stade, d'où R-003. |
| **J5** : `surface none` rend les rôles du parent | **Justifié** (défaut réel du bouton `ghost`), consigné et reporté au doc 04 §2.5. |
| **J5** : marge de 0,05 sur le fond accent | Justifié par l'arrondi 8 bits d'axe, mais **non reporté dans la spécification** (R-009). |
| **J5** : sans `page`, fond sombre du navigateur | Consigné (question 19), et le doc 03 §3.3 demande `page { surface base }`. Comme `init` et la *skill* l'écrivent, le risque est faible. Un avertissement quand `page` manque en mode création serait simple et utile. |
| **J5** : `VRN902` sans test | Exact, voir R-019. |
| **J5** : seul l'élément le plus profond qui déborde est signalé | Conforme au doc 03 §3.1 et justifié. |
| **J6** : trois suggestions de `fits` retirées | **Justifié** : un *switcher* passe toujours à la ligne, `grid min` utilise `min(…, 100%)` et `measure` est un maximum. Consigné (D-047) et reporté au doc 04 §4. |
| **J6** : position des diagnostics de rendu sur la déclaration que modifie la première correction | Conforme au doc 04 §4, point 5. Pratique pour l'agent, vérifié dans ma boucle. |
| **J6** : `"<reason>"` laissé tel quel | Le texte compile, donc un agent pressé peut le laisser (question 23). La *skill* l'interdit. Un avertissement sur la chaîne exacte ne coûterait rien et attraperait les oublis. |
| **J6** : élément sans classe, pas de correction | Acceptable en v0. Le message le dit clairement (vérifié dans ma boucle : « give it a part »). |
| **J6** : ratios mesurés dans le snapshot | Les valeurs viennent des couleurs CSS calculées, pas de pixels : risque faible. Le risque est plutôt dans les tailles en px des cas `tap` et `fits`, qui dépendent des polices système. |
| **J7** : taille figée des éléments masqués | **Lecture acceptable**, consignée (D-048) et reportée au doc 06 §5. Limite : par construction, le test ne voit pas un `target` qui change la taille de l'élément visé et décale la page. Le critère l'exclut d'ailleurs explicitement (éléments des `target` masqués). À rappeler dans le doc 05 §4. |
| **J7** : intégration sans `theme from` | Cohérent avec le principe 10. Question produit 24. |
| **J7** : valeur dérivée remplacée par le texte de la surface | Cohérent avec « défauts sûrs ». La perte de sens de la couleur est réelle (question 25). |
| **J7** : pas de `VRN305` pour un thème importé, polices en `inherit`, pas de rampe de gris | Consignés et reportés au doc 05 §2.1 et §2.2. `--v-font-*: inherit` fonctionne : la variable devient invalide, `font-family` repasse à `unset`, donc est héritée. |
| **J7** : taille mesurée et taille annoncée incohérentes pour `tap` | **Confirmé**, R-018. |
| **J8** : budget estimé | R-025. |
| **J8** : le générateur importe `cli.ts`, donc Playwright | Mineur (coût de chargement seulement). Déplacer les constantes `EXIT_*` dans un module sans dépendance. |
| **J8** : ce que le budget a fait sortir de la *skill* (question 28) | Liste honnête. Le manque le plus gênant pour un agent est l'obligation de lier `dist/vernis.css` (R-001, R-025). |
| **J9** : `audit` applique `defaults` et `policy` | Justifié par le doc 05 §6, consigné, testé. |
| **J9** : `prepare()` et regroupement de la comparaison dans `src/check/regression.ts` et `src/util/png.ts` | Bonne application de la règle de source unique. |
| **J9** : Tailwind dans `experiments/package.json` | Justifié, consigné, hors des dépendances de Vernis. |
| **J9** : options `claude -p` jamais exécutées | À valider par un essai à vide avec l'accord de l'humain. Voir aussi R-021 sur le confinement des agents. |
| **J9** : biais de E1 et E2 | Bien documentés. J'ajoute R-021. |
| **J9** : `truncate` sur un élément en ligne | Défaut réel (question 30). Le plus simple : un avertissement de la sonde quand `truncate` porte sur une boîte `display: inline`. |
| **J9** : bouton accent sur carte accent | Défaut réel. R-002 en est un cas voisin et plus grave : celui-là, une règle de construction suffit à le corriger. |
| **J9** : déterminisme vérifié sous Windows seulement | Confirmé. J'ai vérifié en plus l'indépendance à CRLF et au BOM. |

## 6. Expérience agent (brief §4.5)

Le projet neuf est dans le dossier temporaire du système. J'ai lancé `vernis init --hue 160 --mood vivid`, écrit les composants `nav`, `card` et `chip`, et une page `index.html` qui lie `dist/vernis.css`. Défauts introduits volontairement :
- lien de navigation trop petit (`pad 2px`) ;
- valeurs littérales (`pad 16px`) ;
- `raw` avec `transition` et une couleur `#9ab` peu contrastée ;
- rangée d'étiquettes qui déborde à 320 px ;
- bouton de 23 px ;
- classe inconnue `v-buton`.

**Premier `check --format json`** (quelques secondes) : 9 erreurs et 2 avertissements, chacun bien localisé. `VRN503` pointe sur `pad 2px` (ligne 24, colonne 30), `VRN403` sur `index.html:18:15` avec « Did you mean `v-button` ? », et `VRN502` sur la déclaration `row` de `card.tags`. Les messages sont clairs, en anglais, et nomment l'élément (`nav.link`, `card.tags`).

**Boucle** : à chaque itération, j'ai appliqué la première correction du premier diagnostic qui en avait une, avec `applyEdits` de `dist/`. Le compteur ci-dessous est celui des erreurs avant l'itération.

| Itération | Erreurs | Correction appliquée |
|---|---|---|
| 1 | 9 | `VRN503` `nav.link` : `pad 2px` devient `pad x s y m`. Corrige aussi le `VRN400` du même `2px`. |
| 2 | 7 | `VRN403` : `v-buton` devient `v-button` dans le HTML. Fait aussi disparaître le `VRN503` attribué à `card`. |
| 3 | 5 | `VRN503` `chip` : `pad x 3xs y m`. |
| 4 | 4 | `VRN500` `card.title` : « Add `surface raised` ». Corrige l'erreur mais ajoute un `VRN501` (R-010). |
| 5 | 3 | `VRN502` `card.tags` : « Let the row wrap ». |
| 6 | 2 | `VRN400` `card` : `16px` devient `m`. |
| 7 | 1 | `VRN401` : bloc `@media (prefers-reduced-motion: reduce)` inséré dans le `raw`. |
| 8 | 0 | 2 avertissements restent (`VRN501` sur le titre, `VRN406`). |

Toutes les corrections étaient directement applicables et ont fait disparaître leur diagnostic. **Frictions** :
1. La correction de contraste traite le symptôme (le titre reçoit fond et ombre) et laisse en place la vraie cause, la couleur du `raw` de `card` (R-010).
2. Le `VRN501` final dit « check the screenshot », ce qu'un agent sans vision ne peut pas faire. Il ne dit pas non plus qu'il vient de la correction précédente.
3. `result: "about 44×44px"` ne correspond pas à la taille réelle obtenue (R-018).
4. La ligne 3 répète le message quand il n'y a pas de correction (R-027).
5. Dans un second essai, une page **sans** `<link>` produit sur le bouton de `init` un `VRN500` faux et sans correction (R-001). C'est la friction la plus grave : l'agent ne peut s'en sortir qu'en relâchant `contrast`, ou en trouvant seul qu'il doit lier le CSS.

**La *skill* lue comme un agent** : elle suffit pour écrire du Vernis correct en mode création. Le vocabulaire, les échelles, la boucle et l'exemple sont clairs, et je n'ai pas eu besoin de la spécification pour la boucle ci-dessus. Il manque :
- l'obligation de lier `dist/vernis.css` et de lister les pages dans `pages` ;
- la redéfinition des rôles par `surface`, qui explique pourquoi `text muted` reste lisible sur une carte accent ;
- le fait qu'une forme `text >= …` ne s'écrit que dans `ensures` (R-026).

## 7. Écarts à la spécification

| Écart | Consigné ? |
|---|---|
| Marge de 0,05 sur le fond `accent` (D-046, point 8), absente du doc 04 §2.2 et §2.3 | dans `decisions.md` : oui ; dans la spécification : **non** |
| Organisation du dépôt et des tests (doc 06 §4, doc 08 §4) différente du code | **non** |
| Pas de champ `emit` dans le schéma (doc 08 §3) | **non** |
| Dépendance `@types/culori` 4.0.1 | **non** |
| `VRN300` : code 1 et compilation poursuivie avec la valeur par défaut, alors que le doc 04 §1 dit qu'une erreur de schéma arrête le pipeline | partiel (D-041, point 2 et D-047, point 7, mais le doc 04 §1 et §6 n'en parlent pas) |
| Sélecteur `target` non validé (le doc 05 §4 dit « repris tel quel », sans règle de validité) | **non** (lacune de la spécification, R-003) |
| Contradiction du doc 03 : restriction d'échelle « partout » (§5) contre littéral relâché « compilé tel quel » (§3) | **non** (R-004) |
| « Plus strict » pour `contrast` défini par le seul ratio (doc 03 §1), incompatible avec le seuil du grand texte | **non** (R-020) |
| Anneau de focus « dans la couleur du rôle accent de la surface courante » (doc 04 §2.1) : règle conforme au code, mais défectueuse | **non** (R-002) |
| Isolement des agents de E2 affirmé par D-050, non garanti par le lanceur | **non** (R-021) |
| Catalogue des codes du doc 04 §5 recopié à la main, sans test de cohérence avec `CATALOG` (le doc 04 dit que la documentation en dérive) | **non** (R-019). Les deux concordent aujourd'hui. |

Je n'ai trouvé **aucune fonctionnalité v1 implémentée par erreur** : `when`, `explore` et les formats `tailwind` et `style-dictionary` produisent `VRN105`. Je n'ai pas trouvé non plus de fonctionnalité v0 manquante : vocabulaire du doc 06 §2, CLI, configuration et catalogue sont complets.

## 8. Questions pour l'humain

1. **Lancement de E2 et E3** : je recommande de **ne pas** les lancer avant la correction de R-001, qui fausserait le nombre d'itérations des agents Vernis qui oublient le `<link>`, et de R-021 (confinement des agents). Il faudra ensuite choisir le modèle (`--model`) et le budget, et faire un essai à vide de `claude -p` sur un seul dossier.
2. **Mesure du budget de la *skill*** : autoriser un appel à l'endpoint de comptage (quelques centimes) pour trancher R-025, et décider si l'appel automatique de `npm test` reste en place (R-022).
3. **Couleur de l'anneau de focus** (R-002) : variable `--v-ring` venant de la surface parente, ou anneau double indépendant du fond ? C'est un choix visible dans le rendu.
4. **`policy` et valeurs littérales** (R-004) : la `policy` doit-elle refuser tout littéral sur une échelle restreinte, ou interdire `relax only-theme-values` dès qu'une échelle est restreinte ?
5. **Seuils numériques de contraste dans une `policy`** (R-020) : un `contrast >= 4.5` de politique doit-il valoir aussi pour le grand texte ?
6. **Validation des sélecteurs `target`** (R-003) : se limiter à une syntaxe valide, ou interdire aussi les sélecteurs globaux (`*`, `body`, `html`) en mode intégration, au nom du principe 10 ?
7. **`vernis init`** : faut-il créer une page de départ (R-024) ?
8. **Code de sortie de `VRN3xx`** (R-007) : faut-il un code 2 pour les erreurs de paramètres de thème et de fichier de tokens, comme pour les autres erreurs de source ?

## Suivi

Ajouté après la revue, sans modifier ce qui précède. Corrigés à la demande de l'humain ([D-051](decisions.md)) :

| Constat | État | Correction |
|---|---|---|
| R-001 | corrigé | CSS injecté avant le premier rendu (`addInitScript`, à `DOMContentLoaded`) ; transitions et animations amenées à leur état stable avant toute mesure, CSS injecté ou lié ; indication de `contrast` revue pour un élément qui a déjà une `surface`. Fixtures `contrast/injected-interactive-surface` et `contrast/surface-overridden-by-page-css`, et test qui vérifie cinq fois de suite le projet de `vernis init` (CSS injecté et lié) sans `VRN500` (R-019, en partie). |
| R-005 | corrigé | `400` pour une URL mal encodée, `500` pour toute autre erreur d'une requête ; tests du serveur et de `check` sur une page avec `<img src="/%E0%A4%A">`. |
| R-021 | corrigé, vérifié au lancement de E2 (doc 07, question 34) | Dossiers d'exécution sans aucun chemin du dépôt (CLI, dépendances et Tailwind copiés dans `.tools/`, vérification à la préparation et au lancement) ; agents lancés avec `--restricted`, `--tools`, `Bash(node check.mjs)` seul, `--permission-prompts none` et `--strict-mcp-config` (doc 07, question 34). |

Ensuite, le 19 décembre 2026 au soir :

- **E2 et E3 lancées** avec l'accord de l'humain, et documentées dans [`experiences.md`](experiences.md) : le critère « résultats de E1, E2 et E3 documentés » est rempli.
- **Faux positif trouvé par E2 et corrigé** : `check` et `audit` mesuraient les éléments masqués visuellement (`sr-only`) en `tap`, `fits` et `text >=` ([D-052](decisions.md), fixture `tap/visually-hidden`).

Puis, à la demande de l'humain :

| Constat | État | Correction |
|---|---|---|
| R-002 | corrigé | Anneau de focus dessiné dans l'élément quand celui-ci peint sa surface, hors de l'élément sinon : il est toujours posé sur la surface dont il prend le rôle `accent` (propriété non héritée `--v-ring-offset`, [D-053](decisions.md)). Test de rendu : contraste ≥ 3 de chaque anneau de `landing` et de `ds-integration`, en clair et en sombre (avant la correction : 1,04 sur « Start for free », 1,14 sur les boutons de `compare-table`). |
| R-003 | corrigé | Sélecteur de `target` validé : liste de sélecteurs complète, sans `{`, `}` ni `;` hors chaînes, analysable par Lightning CSS ; sinon `VRN201` à la position de la chaîne, avec la correction qui ne garde que le sélecteur ([D-054](decisions.md)). Fixtures `schema/target-selector-injection` et `schema/target-selector-invalid`. |
| R-004 | corrigé | Une restriction `only` de la `policy` refuse aussi les valeurs littérales, même relâchées (`VRN600`, cran permis le plus proche en correction) ; la correction de `VRN400` ne propose plus de valeur refusée par la `policy` ([D-055](decisions.md)). Fixture `policy/relaxed-literal`. |

Restaient ouverts les constats mineurs R-006 à R-020 et les suggestions R-022 à R-027, traités le 20 décembre 2026 à la demande de l'humain ([D-067](decisions.md)) :

| Constat | État | Correction |
|---|---|---|
| R-006 | corrigé | `\` puis `"` échappés dans le nom de police. Fixture `theme/font-backslash`. |
| R-007 | corrigé | `VRN300` est une erreur d'usage (code 2, pipeline arrêté) ; la borne la plus proche en correction. Fixture `theme/hue-out-of-range`. |
| R-008 | corrigé | `base` de 10 à 32 px ; `ratio` à terme nul refusé. Fixtures `theme/base-out-of-range`, `schema/ratio-zero`. |
| R-009 | corrigé | Marge de 0.05 au doc 04 §2.2, organisation réelle au doc 06 §4, absence de `emit` au doc 08 §3 (avec un test d'émission par mot-clé), `@types/culori` consigné. |
| R-010 | corrigé | `raw` d'un ancêtre désigné, sans surface proposée ; jamais `raised` ; la boucle fermée échoue sur un avertissement nouveau. Fixture `contrast/raw-color-on-ancestor`. |
| R-011 | corrigé | Toute la déclaration est supprimée. Fixture `focus-visible/outline-shorthand`. |
| R-012 | corrigé | Seconde passe réduite au rattachement des sélecteurs ; 6 pages à la fois : 12,0 s au lieu de 15,0 s sur 10 pages × 6 largeurs × 2 modes (axe-core domine le temps). |
| R-013 | corrigé | Commentaires ignorés, vraie règle `@media` exigée. Fixture `reduced-motion/comment-only`. |
| R-014 | corrigé | `--` et `__` interdits dans les noms (`VRN201`). Fixture `schema/class-name-collision`. |
| R-015 | corrigé | Chemin relatif au dossier courant, avec des `/`. |
| R-016 | corrigé | `compareText` partagé. |
| R-017 | corrigé | `--v-fg` lu sur l'élément par la sonde. Test `tests/unit/render-fixes.test.ts`. |
| R-018 | corrigé | `result` calculé depuis les crans ; mesure combinée dans le message ; largeur fixe portée au seuil. Fixture `tap/fixed-width`. |
| R-019 | corrigé | Test du catalogue du doc 04 ; test de `VRN902` (option interne `executablePath`). |
| R-020 | corrigé | Le seuil du grand texte entre dans « plus strict » (doc 03 §1). |
| R-021 | déjà corrigé | D-051. |
| R-022 | corrigé | `npm run skill:tokens` seulement (`VERNIS_COUNT_TOKENS=1`). |
| R-023 | corrigé | Chemin absolu refusé ; `VRN213` hors du projet. |
| R-024 | déjà corrigé | D-058. |
| R-025 | corrigé | Doublon retiré, ligne `pages` ajoutée ; 2 574 tokens mesurés (budget 2 600, D-065). |
| R-026 | corrigé | Contexte de la forme indiqué, correction `ensures { … }`. Fixture `schema/guarantee-outside-ensures`. |
| R-027 | corrigé | Troisième ligne réduite à l'indication. |

Puis, à la demande de l'humain (question 6 du §8) :

| Constat | État | Correction |
|---|---|---|
| R-003, question 6 | corrigé | En mode intégration, un sélecteur de `target` doit contenir une classe, un id ou un attribut `data-*` du site, et ne peut pas viser `html`, `body` ni `:root` : sinon `VRN214`, avec une correction qui garde les sélecteurs ciblés de la liste ([D-068](decisions.md)). |
