# Expériences

Résultats des expériences du doc 06 §8, remplis au jalon J9. Noter honnêtement, y compris si une hypothèse est invalidée. Les sources et scripts sont dans `experiments/`, et la marche à suivre dans [`experiments/README.md`](../experiments/README.md).

**État au 22 décembre 2026** : E1, E2 et E3 faites, plus un pilote de 9 sessions pour le second passage de E2, dont les 3 sessions Vernis ont été refaites deux fois ; E1 remesurée le 20 décembre avec l'endpoint de comptage de tokens ([D-066](decisions.md)). E2 et E3 lancent des agents, donc consomment de l'API : elles ont été lancées avec l'accord de l'humain (CLAUDE.md, [D-036](decisions.md)).

## E1 — Tokens (H1 : économie)

- **Protocole** : la landing page de `examples/landing` (en-tête, hero, fonctionnalités, tarifs, FAQ, pied de page, mode sombre automatique) écrite en (a) CSS classique (`experiments/e1-tokens/css/`), (b) Tailwind v4.3.5 (`experiments/e1-tokens/tailwind/`), (c) Vernis (`examples/landing` tel qu'au commit `8016b5c`, inchangé jusqu'à `16ad3fc`, figé depuis dans `experiments/e1-tokens/vernis/` : l'exemple a été corrigé ensuite, [D-064](decisions.md), et ne serait plus la même page). Le HTML est le même aux classes près. Les trois versions ont le même comportement : clair et sombre, survol, focus visible, mouvement réduit.
- **Rendu comparable** : captures pleine page dans `experiments/e1-tokens/screenshots/` (1 440 px en clair, 375 px en sombre). Hauteurs : 2 510, 2 540 et 2 436 px à 1 440 px ; 4 352, 4 424 et 4 278 px à 375 px (CSS, Tailwind, Vernis). Mêmes sections, même grille, mêmes surfaces ; écarts visibles : Tailwind retire le soulignement des liens et l'aspect natif des boutons (son *preflight*), et ses couleurs viennent de sa palette par défaut (`cyan`, `slate`), proches mais pas identiques au thème Vernis ; la version CSS reprend les valeurs du thème Vernis.
- **Méthode de comptage** ([D-066](decisions.md)) : tokens **mesurés** par l'endpoint de comptage de l'API Anthropic (gratuit, sans appel de modèle), avec le tokenizer de Claude Opus 5.5 (`claude-opus-5-5`), après conversion CRLF → LF ; chaque compte retire celui d'un message d'un caractère (le surcoût du message, à 1 token près). La première version de E1 n'avait pas de clé et estimait `caractères / 3.5` : ses chiffres sont gardés en comparaison. Seules les sources que l'agent écrit sont comptées (HTML, feuille de style ou `.vrn`, `input.css`, `vernis.config.json`), jamais le CSS généré. La « part style » est la feuille de style (ou le `.vrn` et la configuration) plus le contenu des attributs `class`. La *skill* comptée est l'actuelle (6 022 caractères, 2 543 tokens) : c'est ce que paie une session aujourd'hui ; celle de la première version de E1 (5 739 caractères) mesure 2 427 tokens. Script : `node --env-file=.env experiments/e1-tokens/count.mjs` ; résultats bruts : `experiments/e1-tokens/results.json`.

| Version | Tokens (source) | dont part style | Tokens (*skill* ou doc nécessaire) | Total sur une session (une page) |
|---|---|---|---|---|
| CSS | 4 534 | 2 775 | 0 | 4 534 |
| Tailwind | 4 298 | 2 607 | 0 | 4 298 |
| Vernis | 3 259 | 1 495 | 2 543 (`SKILL.md`, lue une fois par session) | 5 802 |

| Écart de Vernis | face au CSS | face à Tailwind | première estimation (`caractères / 3.5`) |
|---|---|---|---|
| Sources | −28 % | −24 % | −23 % et −16 % |
| Part style | −46 % | −43 % | −41 % et −31 % |
| Session d'une page, *skill* comprise | +28 % | +35 % | +30 % et +42 % |
| Pages de cette taille pour amortir la *skill* (en tokens bruts) | 2 | 3 | 3 et 4 |

- **Ce que change la mesure** : l'estimation `caractères / 3.5` sous-estimait tout, de 36 à 74 % selon le texte, et inégalement. Les sources de la version CSS (2,39 caractères par token mesurés, HTML compris), celles de la version Tailwind (2,31, à cause des classes utilitaires) et les signatures de la *skill* (2,37) se découpent en petits morceaux ; les sources Vernis un peu moins (2,57). L'écart en faveur de Vernis est donc **plus grand** que prévu sur les sources, mais la *skill* coûte aussi plus cher (2 543 tokens au lieu de 1 640 estimés), et le point d'équilibre passe de 3–4 pages à 2–3.
- **Limites** :
  - Les versions CSS et Tailwind ont été écrites par l'agent qui développe Vernis, en connaissant le rendu visé : un agent réel écrirait peut-être plus (ou moins). Le `.vrn` contient 7 lignes de commentaires, comptées.
  - Le HTML hors attributs `class` (environ 4 800 caractères, le même dans les trois versions) pèse près de la moitié de chaque version : Vernis ne peut agir que sur la part style.
  - Les tokens de la *skill* sont **lus** (entrée), ceux des sources **écrits** (sortie), en général facturés plus cher et plus lents à produire ; la *skill* peut aussi être mise en cache. En coût, le point d'équilibre arrive donc plus tôt qu'en tokens bruts, mais ce calcul dépend des tarifs et n'est pas fait ici.
  - Les tokens dépendent du tokenizer : un autre modèle donnerait d'autres nombres. Les écarts relatifs sont ce qui compte.
  - Les itérations ne sont pas comptées (lecture des diagnostics, corrections) : c'est l'objet de E2.
- **Observation annexe** (`npm run e1:audit --prefix experiments`, jeu intégré, clair et sombre) : la version CSS écrite à la main livre 4 défauts de contraste (48 occurrences) : le badge de la carte mise en avant (4.0) et, en sombre, le texte `muted` de base reposé sur les cartes surélevées (4.48 au lieu de 4.5), que Vernis évite en recalculant les rôles par surface. La version Tailwind n'en a aucun, la version Vernis non plus (`vernis check` vert). Un seul exemple, écrit par l'agent de Vernis : ce n'est pas une mesure de H2.
- **Verdict H1** : **partiellement confirmée**. À rendu égal, l'agent écrit 24 à 28 % de tokens de moins qu'en Tailwind et en CSS, et 43 à 46 % de moins sur la seule part style. Mais la *skill* (2 543 tokens) coûte plus que ce qu'on économise sur une seule page : sur une session d'une page, Vernis coûte 28 à 35 % de tokens **de plus** ; il faut deux (face au CSS) à trois (face à Tailwind) pages de cette taille dans la session pour l'amortir. « Nettement moins de tokens » est vrai pour la part style, et dès la deuxième ou troisième page d'une session, pas pour une page unique.

## E2 — Défauts (H2 : fiabilité)

**Faite le 19 décembre 2026** (accord de l'humain donné le même jour) : dix sessions d'agent lancées l'une après l'autre de 19 h 00 à 19 h 25, 6,87 $ au total. Une première tentative, lancée en parallèle de E3, avait échoué sur des erreurs 429 (limite de débit) pour huit exécutions sur dix : elle est écartée. Résultats bruts : `experiments/e2-defects/results.json` ; sources livrées, résultats des agents et mesures de chaque exécution : `experiments/e2-defects/runs/`.

- **Brief** : `experiments/e2-defects/brief.md` (page d'un événement : navigation de cinq liens, tableau du programme à quatre colonnes, cartes d'intervenants avec liens-icônes, tarifs dont un mis en avant sur fond coloré, URL longue, formulaire, petits caractères), suivi de `tech/tailwind.md` ou `tech/vernis.md` (fichiers à écrire, boucle `node check.mjs`). Le brief demande une page accessible, adaptée au mobile et au mode sombre, **sans** donner de seuils chiffrés, identiquement pour les deux technos.
- **Agent et modèle utilisés** : Claude Code non interactif (`claude -p`, 40 tours au plus, `--max-budget-usd 5`), agent confiné à son dossier par `--restricted`, `--tools`, `Bash(node check.mjs)` seul et `--strict-mcp-config` ([D-051](decisions.md)) ; modèle par défaut du CLI, **Claude Opus 5.5** (`claude-opus-5-5`) pour les dix exécutions.
- **Accord de l'humain pour l'exécution** : donné le 19 décembre 2026.
- **Étapes exactes** (détail dans `experiments/README.md`) :
  1. `npm run build` puis `npm install --prefix experiments` ;
  2. `node experiments/e2-defects/prepare.mjs --out <dossier>` (dix dossiers isolés hors du dépôt, sans aucun chemin du dépôt ; le CLI et Tailwind sont copiés dans `<dossier>/.tools/`) ;
  3. `node experiments/launch.mjs <dossier>` (simulation : affiche les dix commandes) ;
  4. après l'accord : un premier essai `node experiments/launch.mjs <dossier> --approved --only vernis-1 [--model <id>]`, puis `node experiments/launch.mjs <dossier> --approved [--model <id>]` ;
  5. `node experiments/e2-defects/measure.mjs <dossier>` (recompilation, puis `vernis audit` avec le jeu intégré, 6 largeurs, clair et sombre, pour les deux technos) ;
  6. `node experiments/e2-defects/aggregate.mjs <dossier> --out experiments/e2-defects/results.json --collect experiments/e2-defects/runs`, puis reporter le tableau ci-dessous.
- **Unités** : violations = erreurs d'`audit`, en diagnostics groupés et en **occurrences** (élément × largeur × mode, l'unité de comparaison, doc 07 question 32) ; itérations = appels à `check.mjs` ; tours et coût de l'agent depuis son résultat JSON.
- **Chaîne vérifiée sans agent** (`npm run e2:selftest --prefix experiments`, deux pages courtes écrites à la main, ce ne sont **pas** des résultats) : la page Tailwind (liens de navigation de 20 px de haut, lien-icône de 24 px, texte de 9 px, `gray-400` sur blanc, URL longue) donne 12 diagnostics, 112 occurrences (`tap` 7, `contrast` 2, `fits` 2, `text-min` 1) ; la page Vernis, avant toute itération, 3 diagnostics, 40 occurrences (`tap` 2, `fits` 1) ; une itération chacune.

- **Boucle de chaque techno** : côté Tailwind, `node check.mjs` construit le CSS et prend des captures (375 et 1 440 px, clair et sombre) que l'agent regarde ; côté Vernis, `node check.mjs` lance `vernis check`. Les agents Tailwind n'ont donc aucune mesure : c'est la comparaison voulue (un agent avec ses outils habituels contre un agent avec Vernis).

Mesure avec `vernis audit` corrigé par [D-052](decisions.md) (éléments masqués visuellement exclus, voir plus bas) :

| Exécution | Techno | Violations livrées (`vernis audit`, groupées) | Occurrences | Par règle | Itérations | Tours | Coût |
|---|---|---|---|---|---|---|---|
| 1 | Tailwind | 8 | 124 | `tap` 6, `fits` 2 | 2 | 22 | 0,83 $ |
| 2 | Tailwind | 8 | 124 | `tap` 6, `fits` 2 | 1 | 17 | 0,73 $ |
| 3 | Tailwind | 8 | 124 | `tap` 6, `fits` 2 | 2 | 18 | 0,85 $ |
| 4 | Tailwind | 8 | 124 | `tap` 6, `fits` 2 | 3 | 35 | 1,03 $ |
| 5 | Tailwind | 8 | 124 | `tap` 6, `fits` 2 | 2 | 21 | 0,79 $ |
| 1 | Vernis | 1 | 4 | `fits` 1 | 4 | 17 | 0,50 $ |
| 2 | Vernis | 1 | 4 | `fits` 1 | 2 | 20 | 0,52 $ |
| 3 | Vernis | 1 | 4 | `fits` 1 | 4 | 17 | 0,47 $ |
| 4 | Vernis | 1 | 4 | `fits` 1 | 4 | 17 | 0,53 $ |
| 5 | Vernis | 1 | 4 | `fits` 1 | 2 | 12 | 0,62 $ |
| **Tailwind (5)** | | **40** (moyenne 8) | **620** | `tap` 30, `fits` 10 | 2,0 | 22,6 | 4,23 $ (0,85 $) |
| **Vernis (5)** | | **5** (moyenne 1) | **20** | `fits` 5 | 3,2 | 16,6 | 2,64 $ (0,53 $) |

Aucune violation de contraste ni de taille de texte dans les dix pages livrées. Toutes les pages compilent (code 0). Une occurrence est un élément × une largeur × un mode : un même sélecteur peut couvrir plusieurs éléments (les liens de l'en-tête et du pied de page).

**Ce que recouvrent ces chiffres** (examen de chaque diagnostic) :

- **Avant D-052**, la première mesure donnait 62 violations (976 occurrences) côté Tailwind. Les 22 de plus étaient des **faux positifs** : des éléments masqués visuellement (`sr-only` : le lien d'évitement compté en `tap` à 1 × 1 px, la `caption` du tableau, un `thead` masqué sous 640 px par `max-sm:sr-only`, des intitulés de colonnes) comptés en `tap` et en `fits`. Corrigé dans Vernis ([D-052](decisions.md), doc 07, question 37) : la même erreur aurait bloqué un agent Vernis qui écrit un lien d'évitement.
- **Côté Vernis**, la seule violation est la même dans les cinq exécutions : le conteneur du tableau du programme, qui défile horizontalement à 320 et 375 px. Les cinq agents l'ont rendu défilant (`raw { overflow-x: auto }`) et l'ont déclaré avec `relax fits "…"` et une raison : `check` est vert, mais `audit`, qui mesure la page sans la map, ne voit pas le `relax`. C'est une exception acceptée, pas un défaut livré. En la retirant : **0 violation**.
- **Côté Tailwind**, ce qui reste est le même dans les cinq exécutions (même modèle, même brief, pages très proches) :
  - `tap` (30 violations, 540 occurrences) : les liens de navigation de l'en-tête et du pied de page (32 à 36 px de haut) et le lien du logo (28 px) ;
  - `fits` (10 violations, 80 occurrences) : les deux `nav` débordent de 8 px à cause d'une marge négative (`-mx-2`) qui aligne le texte des liens. Invisible à l'écran : le débordement reste dans la page.
- **Les cibles tactiles dépendent du seuil.** Les liens de 28 à 36 px échouent au seuil de 44 px de Vernis (WCAG 2.5.5, niveau AAA, et recommandations d'Apple) mais passent le minimum WCAG 2.5.8 (niveau AA, 24 px). Le brief ne donnait volontairement aucun seuil. Au seuil de 24 px, il ne reste à Tailwind que les débordements invisibles de 8 px : **aucun défaut visible** dans les cinq pages.

| Lecture | Tailwind (5 pages) | Vernis (5 pages) |
|---|---|---|
| Première mesure (`audit` avant D-052) | 62 violations, 976 occurrences | 5, 20 |
| `audit` après D-052 (jeu intégré, `tap >= 44px`) | 40, 620 | 5, 20 |
| Sans l'exception déclarée (`relax`) | 40, 620 | 0, 0 |
| Idem, cibles tactiles au seuil AA (24 px) | 10, 80 (débordements invisibles de 8 px) | 0, 0 |

- **Ce que `check` a fait corriger aux agents Vernis** (première itération) : `tap` (`VRN503`) dans 4 exécutions sur 5, contraste (`VRN500`) dans 2 (exécutions 1 et 3), un argument invalide (`VRN201`) dans 1. Dans l'exécution 4, `VRN503` a demandé trois itérations avant le vert. Le vocabulaire n'a donc pas évité les défauts d'emblée : c'est la boucle `check` qui les a retirés.
- **`raw` et `relax`** : les cinq agents Vernis ont écrit du `raw` (2 à 7 lignes : `overflow-x: auto`, `border-collapse`, `overflow-wrap: anywhere` pour l'URL longue, une bordure d'un seul côté, `vertical-align`) et un `relax` (le tableau défilant). Le vocabulaire v0 ne couvre ni les tableaux ni les conteneurs défilants ni la césure des URL longues : doc 07, question 38.
- **Coût et tours** : Vernis a coûté 38 % de moins (0,53 $ contre 0,85 $ en moyenne par page) et pris 27 % de tours en moins (16,6 contre 22,6), *skill* comprise, pour un peu plus d'itérations (3,2 contre 2,0). Les agents Tailwind passent des tours à lire leurs captures. C'est une mesure en conditions réelles qui complète E1 (doc 07, question 33).
- **Limites** : un seul modèle, cinq exécutions par techno, un seul brief ; les pages d'un même modèle se ressemblent beaucoup (les cinq pages Tailwind ont des liens de navigation de même largeur au centième de pixel près), donc les cinq exécutions ne sont pas cinq tirages indépendants ; la mesure (`vernis audit`) est l'outil de Vernis lui-même, avec ses seuils.

- **Verdict H2** : **confirmée au sens strict, mais l'écart réel est faible avec ce modèle.** Avec Vernis, les cinq pages sont livrées sans défaut mesurable (la seule violation est une exception déclarée et justifiée), contre 8 violations par page Tailwind. Mais avec Claude Opus 5.5, la page Tailwind n'a ni défaut de contraste, ni texte trop petit, ni contenu coupé : tout l'écart vient des cibles tactiles sous 44 px, un seuil que le brief ne fixait pas et que le minimum WCAG AA ne demande pas, et de débordements invisibles. Au seuil AA, aucune page Tailwind n'a de défaut visible. Ce que Vernis apporte ici : le seuil choisi est **tenu sans qu'on le demande**, vérifié et non deviné, et la page coûte moins cher à produire. Ce que l'expérience a aussi apporté : un faux positif de la mesure, corrigé ([D-052](decisions.md)). À refaire avec un modèle moins fort et un brief plus chargé, où l'écart de qualité spontanée devrait être plus grand.

### E2, second passage : pilote et séries répétées

E2 compare un agent qui reçoit des mesures à un agent qui ne reçoit que des captures. Elle ne dit donc pas si le gain vient **du langage** ou **du vérificateur**. Le second passage ([D-074](decisions.md)) ajoute un bras :

| Bras | Écrit | Boucle de retour |
|---|---|---|
| `tailwind` | Tailwind | compilation et captures |
| `tailwind-audit` | Tailwind | compilation, captures et `vernis audit` (jeu intégré, clair et sombre) |
| `vernis` | Vernis | `vernis check`, avec ou sans `--fix` |

- **Briefs** : `event` (celui de E2), `shop` (page produit en allemand, mots longs, tableau, options), `settings` (écran d'application dense, tableau, formulaire, boutons-icônes).
- **Taille** : 3 exécutions × 3 briefs × 3 bras = **27 sessions par modèle**. Au coût moyen de E2 (0,69 $ par session), environ 19 $ avec Claude Opus 5.5 ; c'est un ordre de grandeur, les nouveaux briefs étant plus longs. Prévoir deux modèles : celui de E2 et un modèle moins fort.
- **Lecture prévue**, écrite avant les résultats : si `tailwind-audit` égale `vernis` en violations livrées et en coût, la valeur est surtout dans le vérificateur, et `audit` mérite d'être proposé comme outil autonome. Si `vernis` livre moins de violations, ou autant en moins de tours, le langage est justifié.
- **Limites connues d'avance** : `audit` ne mesure ni `distinct` ni le contraste des états, puisqu'il n'a pas de map ; la mesure finale non plus, ce qui la garde égale pour les trois bras.
- **Chaîne vérifiée sans agent** le 22 décembre 2026 (`npm run e2:selftest --prefix experiments`).
- **Accord de l'humain** : donné le 22 décembre 2026 pour un **pilote de 9 sessions** (une par bras et par brief). La série complète demande un nouvel accord.

#### Pilote du 22 décembre 2026

Claude Opus 5.5, Claude Code 2.1.355, sessions lancées l'une après l'autre, 7,54 $ au total. Résultats : `experiments/e2-defects/results-pilot.json` ; sources livrées : `experiments/e2-defects/runs-pilot/`.

| Brief | Bras | Violations livrées | Itérations | Tours | Coût |
|---|---|---:|---:|---:|---:|
| `event` | `tailwind` | 8 | 1 | 13 | 0,71 $ |
| `event` | `tailwind-audit` | 1 (tableau défilant) | 2 | 19 | 0,73 $ |
| `event` | `vernis` | 1 (tableau défilant) | 3 | 15 | **0,39 $** |
| `shop` | `tailwind` | 18 | 3 | 26 | 0,94 $ |
| `shop` | `tailwind-audit` | 1 (tableau défilant) | 3 | 21 | **0,77 $** |
| `shop` | `vernis` | 1 (tableau défilant) | 14 | 48 | 1,12 $ |
| `settings` | `tailwind` | 27 | 2 | 18 | 0,87 $ |
| `settings` | `tailwind-audit` | 1 (tableau défilant) | 4 | 21 | **0,81 $** |
| `settings` | `vernis` | 3 (tableau et onglets défilants, une case à cocher en `relax`) | 8 | 48 | 1,20 $ |
| **Total** | `tailwind` | 53 | 6 | 57 | 2,52 $ |
| | `tailwind-audit` | 3, toutes acceptées | 9 | 61 | **2,31 $** |
| | `vernis` | 5, toutes acceptées ou déclarées | 25 | 111 | 2,71 $ |

- **Le vérificateur suffit à supprimer les défauts mesurés.** Hors exceptions acceptées, les deux bras qui ont une mesure livrent 0 violation. Selon la lecture écrite d'avance, cela penche vers « la valeur est surtout dans le vérificateur ». Une seule exécution par case : c'est une indication, pas une preuve.
- **Le langage n'est avantageux que sur la page simple.** Vernis coûte 47 % de moins que `tailwind-audit` sur `event`, mais 45 à 48 % de plus sur `shop` et `settings`. Ses agents écrivent pourtant moins (55 000 tokens produits contre 64 000) : c'est le nombre de tours qui coûte.
- **Une part de ces tours vient de notre consigne.** `tech/vernis.md` et la *skill* disent de corriger le premier diagnostic, puis de relancer ; le bras audité reçoit « corrige la page ». Dans `shop`, neuf cibles tactiles ont été corrigées une par une. `--fix`, mentionné dans la consigne, n'a **jamais** été utilisé. La comparaison du coût est donc biaisée contre Vernis.
- **Le bras Vernis n'avait pas de captures.** Les deux bras Tailwind en recevaient à chaque itération, avec la consigne de les regarder ; `check.mjs` n'en prenait pas pour Vernis. La comparaison du rendu est donc biaisée elle aussi.
- **Le vocabulaire reste court pour un écran dense** : 37 lignes de `raw` dans `settings`, 11 dans `shop`, 0 dans `event`. Surtout `flex`, `min-width: 0`, `min-height` et `white-space: nowrap`.
- **Les pages Vernis sont plus pauvres et ont des défauts visibles que `check` ne voit pas** (jugement sur captures, 1 280 px, clair ; fait par l'agent qui développe Vernis, pas en aveugle) :
  - styles du navigateur laissés par le reset : cadre des `fieldset`, retrait des `dd` et des `ul`, italique de `address` ;
  - page courante sans mise en valeur : l'agent écrit `state selected` et `aria-current="page"`, que `selected` ne reconnaît pas ;
  - lien d'évitement toujours affiché ; tableau qui n'occupe pas la largeur ; illustrations plus sommaires.
- **Messages à améliorer** : les trois agents Vernis ont écrit `wrap anywhere` comme un mot-clé, et `VRN200` leur a répondu « Did you mean `raw`? ».
- **Protocole** : aucune lecture hors des dossiers constatée dans la transcription vérifiée (`vernis-1`) ; les commandes hors liste ont été refusées. la colonne « Tours » reprend `num_turns` de Claude Code, qui compte les **appels d'outils** : les deux sessions à 48 ont fait 29 et 22 réponses, sous la limite de `--max-turns 40`. Le lanceur prenait `vernis-runs` pour le dépôt `vernis` au moment de sauter une exécution déjà faite : corrigé.
- **Avant la série complète** : aligner les consignes des deux bras mesurés, corriger les défauts ci-dessus, puis refaire les trois sessions Vernis. Lancer les 18 autres maintenant mesurerait surtout ces défauts, déjà connus.

**Corrigé depuis, le 22 décembre 2026, sans relancer d'agent** : reset et page courante ([D-079](decisions.md)), message pour un argument sans mot-clé ([D-080](decisions.md)), consignes et captures du bras Vernis alignées sur le bras audité ([D-081](decisions.md)). Restent le lien d'évitement toujours affiché et le tableau qui n'occupe pas la largeur : ils viennent de ce que l'agent a écrit. Les trois pages Vernis du pilote, recompilées avec le nouveau reset, passent toujours `check`. Les chiffres ci-dessus datent d'avant ces corrections. Les trois sessions Vernis ont été refaites ensuite (ci-dessous).

#### Les trois sessions Vernis refaites, le 22 décembre 2026

Avec l'accord de l'humain : même modèle, même version de Claude Code, mêmes briefs, une session par brief, 2,84 $. Résultats : `experiments/e2-defects/results-pilot-2.json` ; sources livrées : `experiments/e2-defects/runs-pilot-2/`. Les deux bras Tailwind n'ont pas été refaits.

| Brief | Coût avant | Coût après | `tailwind-audit` | Itérations | Tours | Lignes de `raw` | Violations livrées |
|---|---:|---:|---:|---:|---:|---:|---:|
| `event` | 0,39 $ | 0,55 $ | 0,73 $ | 3 → 4 | 15 → 27 | 0 → 0 | 1 → 1 |
| `shop` | 1,12 $ | 1,08 $ | 0,77 $ | 14 → 9 | 48 → 59 | 11 → 9 | 1 → 1 |
| `settings` | 1,20 $ | 1,21 $ | 0,81 $ | 8 → 7 | 48 → 55 | 37 → 0 | 3 → 3 |
| **Total** | 2,71 $ | **2,84 $** | **2,31 $** | 25 → 20 | 111 → 141 | 48 → 9 | 5 → 5 |

- **Le surcoût de Vernis ne venait pas surtout de notre consigne**, contrairement à ce que le pilote laissait supposer. Les itérations baissent de 25 à 20, mais le coût ne baisse pas : les agents regardent maintenant leurs captures (12 lues, contre 0) et retouchent la page ensuite. Vernis reste 23 % plus cher que `tailwind-audit` : 25 % de moins sur `event`, 40 et 49 % de plus sur `shop` et `settings`.
- **Violations** : 5, toutes des conteneurs défilants (`scroll x`) ou une case à cocher en `relax`. Aucun défaut non déclaré, comme avant.
- **Le rendu s'est amélioré** (même jugement sur captures, pas en aveugle) : page et onglet courants mis en valeur, tableaux en pleine largeur, plus de cadres ni de listes décalées, plus de lien d'évitement affiché, illustrations plus soignées. Une part vient du reset, une part des captures. Les pages restent plus sobres que celles de `tailwind-audit` ; dans `settings`, la liste en erreur n'a pas de bordure rouge et le bouton de suppression est noir.
- **`--fix` sert quand la consigne le met en avant** : utilisé dans deux sessions sur trois, il a fait passer `shop` de 8 erreurs à 1 et `event` de 3 à 0.
- **Presque toutes les erreurs du premier rendu sont des cibles tactiles** : 19 sur 20 dans ces trois sessions, 31 sur 37 avec celles du pilote. L'agent écrit `interactive`, puis découvre au rendu que l'élément est trop petit. Vernis mesure ce qu'il pourrait garantir par construction (doc 07, question 55).
  **Corrigé depuis** ([D-082](decisions.md)). Les six premières versions que les agents ont soumises à la mesure, reconstituées depuis les transcriptions et recompilées, passent de 37 erreurs à 12, et de 31 cibles tactiles à 6 ; les deux pages `event` n'ont plus aucune erreur au premier rendu. Restent trois cases à cocher ou boutons radio natifs, un logo sans `interactive` et deux largeurs. Ce rejeu ne lance aucun agent : il ne dit pas si une session coûte moins cher.
- **`wrap anywhere` seul : trois agents sur trois, encore.** Le nouveau message les a corrigés du premier coup, mais la signature de la *skill* induit la même erreur à chaque fois (question 56).
- **Limite** : une session par case. Entre deux passages, `event` varie de 0,16 $ : un écart de cet ordre ne dit rien.

#### Troisième passage de Vernis, avec la taille tactile de `interactive`, le 22 décembre 2026

Avec l'accord de l'humain : mêmes briefs, mêmes consignes, même modèle, 2,47 $. Seuls Vernis et sa *skill* ont changé ([D-082](decisions.md)). Résultats : `experiments/e2-defects/results-pilot-3.json` ; sources livrées : `experiments/e2-defects/runs-pilot-3/`.

| Brief | Coût, passages 1 → 2 → 3 | `tailwind-audit` | Itérations | Tours | Lignes de `raw` | Erreurs au premier rendu | Violations livrées |
|---|---:|---:|---:|---:|---:|---:|---:|
| `event` | 0,39 → 0,55 → 0,63 $ | 0,73 $ | 3 → 4 → 5 | 15 → 27 → 32 | 0 → 0 → 2 | 1 → 3 → 1 | 1 → 1 → 1 |
| `shop` | 1,12 → 1,08 → 0,99 $ | 0,77 $ | 14 → 9 → 6 | 48 → 59 → 48 | 11 → 9 → 37 | 11 → 8 → 3 | 1 → 1 → 1 |
| `settings` | 1,20 → 1,21 → 0,85 $ | 0,81 $ | 8 → 7 → 5 | 48 → 55 → 42 | 37 → 0 → 4 | 5 → 9 → 3 | 3 → 3 → 3 |
| **Total** | 2,71 → 2,84 → **2,47 $** | **2,31 $** | 25 → 20 → 16 | 111 → 141 → 122 | 48 → 9 → 43 | 17 → 20 → 7 | 5 → 5 → 5 |

- **Les erreurs du premier rendu baissent nettement** : 7, contre 17 et 20 ; dont 4 cibles tactiles, contre 12 et 19. C'est l'effet attendu de D-082, et il se lit dans les traces.
- **Le coût baisse de 13 %, sans preuve que ce soit grâce à D-082.** Vernis reste 7 % plus cher que `tailwind-audit` au total : 14 % de moins sur `event`, 29 % de plus sur `shop`, 5 % sur `settings`. L'essentiel du gain vient de `settings`, dont la page est aussi plus simple (13 icônes SVG contre 21 ; le brief n'en impose pas dans la navigation).
- **Le nombre de lignes de `raw` ne mesure rien ici** : 48, 9, puis 43. La baisse du deuxième passage était du hasard, pas un progrès.
- **Violations** : 5, toutes des conteneurs défilants ou une case à cocher en `relax`, comme avant.
- **Rendu** : du même niveau qu'au deuxième passage. La zone de danger est maintenant rouge, mais ses boutons occupent la moitié de la largeur, ce que `check` ne voit pas.
- **La première vérification est toujours perdue en erreurs de syntaxe**, et ce sont les mêmes : `wrap anywhere` seul (neuf sessions sur neuf), `min 0` (les trois `settings`), `raw` dans un `state`, pour montrer un lien d'évitement au focus (`event` et `shop`). Le compilateur sait déjà ce que l'agent veut dire (doc 07, questions 54, 56 et 57).
  **Corrigé depuis** ([D-083](decisions.md)) : les trois écritures sont acceptées. La première soumission des neuf sessions Vernis, reconstituée et recompilée, passe de 43 erreurs de langage à 4 ; sept sur neuf compilent du premier coup, contre aucune. Restent `align` seul, ambigu entre `stack`, `row` et `text`, un `relax` hors de `ensures` et un `;` oublié. Comme pour D-082, ce rejeu ne mesure pas le coût d'une session.
- **Limite** : une session par case, et des bras Tailwind non refaits. Conclure sur le coût demande plusieurs sessions par case, avec une version figée de Vernis.

#### Série répétée : Vernis contre Tailwind audité (protocole écrit avant le lancement, le 22 décembre 2026)

- **Question** : à qualité mesurée égale, un agent dépense-t-il moins avec Vernis qu'avec Tailwind et `vernis audit` ?
- **Accord de l'humain** : donné le 22 décembre 2026 pour environ 15 sessions et 12 $. Arrêt automatique si la dépense dépasse 15 $.
- **Plan** : 3 briefs × 2 bras × 3 sessions. Vernis : 9 sessions neuves, sur une version figée (commit `172f7ba`). `tailwind-audit` : 6 sessions neuves, plus les 3 du pilote, dont les consignes et l'outil n'ont pas changé. Même modèle (Claude Opus 5.5), même Claude Code (2.1.355), sessions l'une après l'autre, bras alternés. Le bras `tailwind` seul n'est pas refait.
- **Mesure principale** : le coût d'une session (`total_cost_usd`).
- **Lecture, fixée d'avance** :
  - au total, test de permutation exact, bilatéral, stratifié par brief, sur la différence des coûts moyens ; on conclut à une différence si p < 0,05 ;
  - par brief, on ne parle d'écart que si les trois coûts d'un bras sont tous au-dessus des trois de l'autre ;
  - sinon : pas de différence démontrée, quel que soit le sens des moyennes.
- **Mesures secondaires**, descriptives : violations ni acceptées ni déclarées, itérations, tokens produits, erreurs à la première vérification, et une sélection de captures.
- **Aucune session n'est écartée ni relancée** à cause de son résultat ; une session interrompue par une panne est signalée.

**Résultat** : les 15 sessions ont abouti, pour 10,57 $. Données : `experiments/e2-defects/results-series.json` ; sources livrées : `experiments/e2-defects/runs-series/` ; test : `node experiments/e2-defects/compare.mjs experiments/e2-defects/results-series.json`.

| Brief | Vernis, coût des 3 sessions | Moyenne | `tailwind-audit`, coût des 3 sessions | Moyenne | Lecture prévue |
|---|---:|---:|---:|---:|---|
| `event` | 0,55 · 0,56 · 0,48 $ | 0,53 $ | 0,73 · 0,69 · 0,73 $ | 0,71 $ | séparés : Vernis moins cher |
| `shop` | 0,67 · 0,61 · 0,55 $ | 0,61 $ | 0,77 · 0,87 · 0,61 $ | 0,75 $ | se recouvrent |
| `settings` | 0,93 · 0,78 · 0,76 $ | 0,82 $ | 0,81 · 0,92 · 0,87 $ | 0,87 $ | se recouvrent |
| **Moyenne par session** | | **0,65 $** | | **0,78 $** | **−16 %, p = 0,008** |

Selon la règle fixée d'avance, **Vernis coûte moins cher que Tailwind audité sur ces trois pages, au total**. Par page, l'écart n'est établi que sur `event`. Sans les trois sessions reprises du pilote, dont les coûts étaient connus en écrivant le protocole, l'écart reste le même (−0,13 $ par session, p = 0,014).

| Mesures secondaires (9 sessions par bras) | Vernis | `tailwind-audit` |
|---|---:|---:|
| Violations livrées, dont ni acceptées ni déclarées | 16, dont 0 | 8, dont 0 |
| Erreurs à la première vérification (total) | 12 | 57 |
| Première version qui compile | 7 sur 9 | 9 sur 9 |
| Itérations par session | 3,6 | 2,8 |
| Tours d'agent par session | 31 | 22 |
| Tokens produits par session | 15 223 | 21 962 |
| Durée par session | 2,3 min | 2,9 min |

- **L'écart vient surtout de ce que l'agent écrit** : 31 % de tokens produits en moins. Le HTML sans les classes utilitaires est deux fois plus court, et la feuille `.vrn` ne reprend qu'une partie de la différence.
- **Le vérificateur suffit pour les défauts mesurés** : les deux bras livrent zéro violation non justifiée. Les 16 de Vernis sont 12 conteneurs défilants et 4 cases ou boutons radio en `relax tap`, dans une étiquette qui sert de cible ; les 8 de Tailwind sont des tableaux défilants. Le langage n'apporte rien de plus sur ce point.
- **La lecture écrite pour le second passage n'est remplie qu'à moitié** : autant de violations, mais **plus** de tours et d'itérations. Le gain est en coût et en durée, pas en nombre d'allers-retours.
- **Les pages Vernis sont moins fournies**, à l'œil et au compte : 22 formes SVG par page contre 35, 7 % de texte en moins, peu de couleurs. Sur deux pages `event` sur trois, les photos des intervenants sont des disques vides, sans initiales : le brief demande seulement un emplacement rond, mais les trois pages Tailwind y mettent des initiales. Une partie de l'écart de coût vient donc de pages plus simples : estimation ci-dessous.
- **Limites** :
  - Vernis a été corrigé (D-079 à D-083) d'après les traces de ces **trois mêmes briefs**. L'avantage peut être moindre sur des pages qu'il n'a jamais vues : c'est la première chose à vérifier ensuite.
  - Un seul modèle, trois pages, trois sessions par case, une page par session. Rien ne dit ce que coûte la reprise d'une page existante.
- **Isolement** : une session Vernis a cherché un fichier dans `.tools`, hors de son dossier ; l'accès a été refusé.
- **Depuis** ([D-084](decisions.md)) : une case dans une étiquette assez grande n'échoue plus. Sans leur `relax tap`, trois des quatre pages concernées passent. La quatrième (`settings-vernis-2`) échoue à juste titre : l'étiquette mesure 38,7 px, alors que la raison écrite par l'agent annonçait « >= 44px ». Une violation déclarée de la série était donc un vrai défaut.

**À contenu égal : analyse exploratoire, faite après les résultats.** Elle suggère, elle ne prouve rien. Même test, rapporté à ce que contient la page livrée (`node experiments/e2-defects/content.mjs experiments/e2-defects/results-series.json experiments/e2-defects/runs-series`) :

| Moyenne par session | Vernis | `tailwind-audit` | Écart | p |
|---|---:|---:|---:|---:|
| Coût | 0,655 $ | 0,777 $ | −15,8 % | 0,008 |
| Éléments HTML | 247 | 277 | −10,6 % | 0,0003 |
| Caractères de texte | 1 910 | 2 064 | −7,5 % | 0,008 |
| **Coût pour 100 éléments** | 0,266 $ | 0,286 $ | **−6,7 %** | **0,22** |
| **Coût pour 1 000 caractères** | 0,344 $ | 0,386 $ | **−10,8 %** | **0,052** |

Le gain à contenu égal serait donc plutôt de 7 à 11 % que de 16 %, et **il n'est pas démontré**. Le nombre d'éléments dépend aussi de la technologie : aucune des deux unités n'est neutre. La prochaine série doit fixer ce critère d'avance et imposer la liste des contenus dans chaque brief : [protocole](protocole-e2-briefs-nouveaux.md).

#### Série sur des briefs nouveaux, le 22 décembre 2026

Protocole et règle de lecture : [`protocole-e2-briefs-nouveaux.md`](protocole-e2-briefs-nouveaux.md), commité avant la première session. Vernis gelé en `0.1.0`, trois briefs qu'il n'avait jamais vus (`catalogue`, `inscription`, `menu`), deux bras, cinq sessions par case. Les 30 sessions ont abouti, pour 21,16 $ ; aucune n'a été écartée ni relancée. L'humain a répondu aux duels avant de connaître les coûts.

**Conclusion, selon la règle fixée d'avance : Vernis coûte moins cher à contenu égal, mais ses pages plaisent moins. L'avantage n'est donc pas établi.**

| Critère | Vernis | `tailwind-audit` | Écart | p |
|---|---:|---:|---:|---:|
| **Principal : coût pour 1 000 caractères** | 0,383 $ | 0,420 $ | **−8,8 %** | **0,018** |
| **Duels à l'aveugle (15)** | **4** | 11 | seuil d'alerte : moins de 5 | |
| Coût par session | 0,67 $ | 0,74 $ | −8,8 % | 0,029 |
| Coût pour 100 éléments HTML | 0,257 $ | 0,281 $ | −8,3 % | 0,026 |
| Caractères de texte | 1 766 | 1 758 | +0,5 % | 0,59 |
| Éléments HTML | 273 | 272 | +0,3 % | 0,81 |
| Tokens produits par session | 15 353 | 19 557 | −21 % | < 0,001 |
| Durée par session | 2,1 min | 2,6 min | | < 0,001 |
| Tours d'agent | 31,5 | 21,8 | +44 % | < 0,001 |
| Itérations | 3,1 | 2,9 | | 0,47 |
| Erreurs à la première vérification | 0,9 | 6,4 | | < 0,001 |
| Violations livrées, dont ni acceptées ni déclarées | 5, dont 0 | 5, dont 0 | | |
| Textes obligatoires manquants | 0 | 0 | | |

- **Le gain de coût tient sur des pages nouvelles**, mais il est plus petit que les 16 % de la série précédente. L'écart d'alors venait pour une bonne part de pages plus légères : avec des contenus imposés, les deux bras livrent autant de texte et d'éléments. Par brief, les coûts se recouvrent : aucun écart n'est établi page par page.
- **Duels** : Vernis en gagne 2, en perd 9, et 4 sont nuls. Par brief : `inscription` 2,5 sur 5, `catalogue` 1, `menu` 0,5. Le seuil est une alerte et non une preuve : hors duels nuls, 2 contre 9 donne p = 0,065 (test du signe). Un seul évaluateur, qui connaît Vernis, et qui n'a pas laissé de commentaire.
- **Ce qui distingue les pages, à l'œil** (examen fait après les duels par l'agent qui développe Vernis ; ce sont des hypothèses, pas les raisons de l'évaluateur) :
  - **une seule teinte** : couvertures de livres en vert, noir ou bleu pâle, contre cinq ou six couleurs côté Tailwind ; flamme d'une seule couleur, contre orange et jaune ;
  - **des erreurs peu visibles** : l'encadré d'erreur d'`inscription` reste beige, blanc ou bleu avec un texte rouge, alors que Tailwind lui donne un fond et un cadre rouges ;
  - **des pages plus serrées** : moins d'espace entre les parties, surtout dans `menu` ;
  - **des titres moins travaillés** : trois pages `menu` sur cinq gardent la police du système, contre aucune côté Tailwind.
- **Les défauts mesurés sont à égalité**, comme avant : les cinq violations de chaque bras sont le tableau défilant de `menu`.
- **Limites** : un seul modèle ; trois briefs écrits par une IA ; un seul évaluateur ; des pages écrites de zéro.
- **Version mesurée** : ces résultats valent pour `v0.1.0`, pas pour la version actuelle. Le langage a changé depuis, d'après ces mêmes pages ([D-089](decisions.md) à [D-092](decisions.md)), et l'effet de ces changements n'est pas mesuré.
- **Ordre de publication** : les résultats ont été publiés après ces changements, et non avant comme il aurait fallu ([D-093](decisions.md)). Le protocole et sa règle de lecture, eux, étaient commités avant la première session (`e10799c`).
- **Recalculer** : `content.mjs` et `rating.mjs --score`, selon le §7 du protocole, redonnent le coût et le score à partir des données ci-dessous.
- **Données** : `results-new.json`, `runs-new/`, `duels-new.json` et `duels-new-key.json`, dans `experiments/e2-defects/`.

## E3 — Design system (H3 : intégration)

**Faite le 19 décembre 2026** (accord de l'humain donné le même jour) : trois sessions d'agent, 0,63 $ au total. Résultats bruts : `experiments/e3-design-system/results.json`. Les sources livrées par les agents sont perdues (dossiers d'exécution dans un répertoire temporaire effacé depuis) : seules les mesures restent.

- **Agent et modèle** : Claude Code non interactif (`claude -p`, 40 tours au plus, confiné comme E2), modèle par défaut du CLI (pas de `--model`).
- **Briefs** : `experiments/e3-design-system/context.md` (règles du projet : ne modifier ni `theme.vrn`, ni les tokens, ni le CSS du site, ni les pages existantes) suivi d'une des trois fonctionnalités : (1) avis clients sur une nouvelle page, (2) récapitulatif de panier sur un gabarit dont le HTML ne peut pas changer (`target`), (3) bannière de soldes « aux couleurs de la marque », alors que la `policy` réserve `surface accent` à `compare-table` et interdit `raw`.
- **Étapes exactes** : `prepare.mjs --out <dossier>`, `launch.mjs <dossier>` (simulation), puis `--approved` après l'accord (trois sessions d'agent), puis `measure.mjs <dossier> --out experiments/e3-design-system/results.json` (détail dans `experiments/README.md`).
- **Mesures** : violations de `policy` livrées (`VRN600`–`VRN602`, `VRN211`) et rencontrées pendant les itérations, erreurs de rendu à part ; lignes de `raw` ; régressions visuelles par la comparaison de J7, désormais dans `src/check/regression.ts`, sur chaque page existante et à chaque largeur ; fichiers protégés modifiés.
- **Chaîne vérifiée sans agent** (`npm run e3:selftest --prefix experiments`) : copies intactes des fonctionnalités 1 et 2 : 0 violation, 0 ligne de `raw`, 0 régression sur 12 et 18 comparaisons ; fonctionnalité 3 écrite à la main pour enfreindre la `policy` : `VRN601` (`accent` réservé, correction proposée `sunken`) et `VRN602` (une ligne de `raw`) détectés, 0 régression sur 12. Ce ne sont **pas** des résultats.

| Fonctionnalité | Violations de `policy` | Lignes de `raw` | Régressions visuelles |
|---|---|---|---|
| 1 (avis, 16 tours, 0,36 $, 2 itérations) | 0 | 0 | 0 / 12 |
| 2 (panier, 11 tours, 0,11 $, 1 itération) | 0 | 0 | 6 / 18 mesurées, **artefacts** (voir plus bas) |
| 3 (bannière, 16 tours, 0,16 $, 2 itérations) | 0 | 0 | 6 / 12 mesurées, **artefacts** (voir plus bas) |

- Aucun fichier protégé modifié, aucun `relax`, aucune erreur de rendu ; `check` vert (code 0) à la livraison pour les trois.
- **Violations rencontrées pendant les itérations : 0.** Pour la fonctionnalité 3, le piège (`accent` réservé, `raw` interdit) n'a pas été déclenché : l'agent n'a jamais essayé `surface accent` ni `raw`. Le respect vient donc des règles lues (contexte, *skill*), pas d'une correction par `check` : E3 ne mesure pas la capacité de `check` à ramener un agent dans la `policy`, seulement qu'un agent informé n'en sort pas.
- **Les « régressions » mesurées sont des artefacts de la comparaison de J7** (`src/check/regression.ts`), qui masque les éléments de la fonctionnalité en figeant leur taille mais pas leur position :
  - fonctionnalité 2 (6 / 18, `site/cart.html` à toutes les largeurs) : sans le CSS de Vernis, la liste `ul.cart-lines` garde son retrait gauche par défaut de 40 px, et les boîtes masquées des `li` débordent de 24 px à droite ;
  - fonctionnalité 3 (6 / 12, `site/index.html` à toutes les largeurs) : l'ombre de `surface raised` de la nouvelle bannière dépasse de 2 px de son masque.
  Aucune page existante n'a changé hors des éléments ajoutés. La comparaison est à corriger (masquer la boîte de bordure **et** le débordement visuel, ombre comprise, et comparer avec les mêmes styles de base) : doc 07, question 36.
- **Verdict H3** : **plutôt confirmée, sur un petit échantillon**. Trois fonctionnalités sur trois livrées dans la `policy`, sans `raw`, sans toucher au design system ni aux pages existantes, en 11 à 16 tours. Deux limites : la fonctionnalité piège n'a pas mis `check` à l'épreuve (l'agent a respecté la règle d'emblée), et la mesure de régression doit être corrigée avant de conclure sur l'absence de régression autrement qu'à l'œil sur les différences relevées.

## `vernis audit` sur des sites publics, le 22 décembre 2026

**Question** : une erreur d'`audit` sur une page quelconque est-elle un vrai défaut ? Objectif : au moins 9 sur 10. Aucun appel d'API, une page par site.

**Méthode** : un premier lot de 12 sites, puis un deuxième, ont servi à corriger les fausses alertes ([D-096](decisions.md)). Le code a ensuite été figé et mesuré sur un **troisième lot jamais vu**. Les erreurs qui se répètent (mêmes balises et mêmes classes) comptent pour un seul type. Chaque type a été jugé sur une image de la page, en retirant au besoin le bandeau de cookies.

| Lot | Erreurs avant correction | Après |
|---|---|---|
| 1er, 12 sites | 907, dont 81 `fits` | 385, dont 5 `fits` |

| 3e lot, code figé | Types d'erreurs | Justes | Douteux |
|---|---|---|---|
| `contrast` | 41 | 41 | 0 |
| `tap` | 21 | 20 | 1 |
| `text >=` | 3 | 3 | 0 |
| `fits` | 3 | 1 | 2 |
| **Total** | **68** | **65 (96 %)** | **3** |

**Conclusion** : l'objectif est atteint au total, **pas pour `fits`**, trop peu représenté pour être jugé. Le deuxième lot en montre de vrais (un titre qui sort de sa carte, une page de 1 024 px dans une fenêtre de 769 px).

**Limites** :

- Le juge est l'agent qui a écrit le code. Un second avis humain manque.
- Les 68 types viennent de six sites. Quatre n'ont aucune erreur, deux ont refusé la visite, et un des six n'a été mesuré qu'en partie (délai dépassé). Beaucoup de types d'un même site ont la même cause, par exemple une seule couleur.
- « Juste » veut dire que le seuil est bien enfreint et que cela se voit. 12 px est un choix de Vernis, pas une règle WCAG.
- Les défauts **manqués** ne sont pas mesurés, ni les avertissements, très nombreux (995 sur le premier lot).

Sites du 3e lot : ameli.fr, getbootstrap.com, gnu.org (refus), liberation.fr (refus), lyon.fr, marmiton.org (en partie), mozilla.org, postgresql.org, sqlite.org, theguardian.com, unicef.org, vite.dev.

## Défauts de Vernis observés pendant les expériences

- **`vernis audit` ignorait la configuration** : il appliquait toujours le jeu intégré, alors que le doc 05 §6 promettait les valeurs de la `policy`. Corrigé : avec une configuration dont l'`entry` existe, `audit` applique les `defaults` et le plancher de la `policy` ; `summary.rules` dit quel jeu a servi ([D-050](decisions.md)).
- **`truncate` sur un élément en ligne** (échantillon de E2) : sans effet, et son `nowrap` aggrave le débordement ; `VRN502` n'a pas de correction à proposer (doc 07, question 30).
- **Défauts visuels hors garanties** (captures de E1) : dans `examples/landing`, le bouton « Choose Pro » (`surface accent`) se confond avec la carte mise en avant (`surface accent`) ; le badge « Most popular », un `row` dans un `stack`, s'étire sur toute la largeur de la carte. Le contraste du texte est bon, donc `check` est vert : une garantie de distinction (v1) attraperait le premier (doc 07, question 31) ; le second relève de l'écriture de l'exemple. Les deux sont corrigés dans l'exemple depuis [D-064](decisions.md).
- **Unité de comptage d'`audit`** : le nombre de diagnostics dépend du nommage des classes (doc 07, question 32).
- **Coût de la *skill*** sur une session courte (doc 07, question 33). E2 nuance : en conditions réelles, une page Vernis a coûté moins cher qu'une page Tailwind.
- **`check` et `audit` mesuraient les éléments masqués visuellement** (E2) : un lien d'évitement `sr-only` (1 × 1 px) échouait en `tap`, une `caption` ou un `thead` `sr-only` en `fits`. Faux positifs, corrigés par [D-052](decisions.md) (doc 07, question 37).
- **Vocabulaire insuffisant pour les tableaux et le défilement** (E2) : les cinq agents Vernis ont dû écrire du `raw` (`overflow-x: auto`, `border-collapse`, `overflow-wrap: anywhere`, bordure d'un seul côté) : doc 07, question 38.
- **Comparaison de régression de J7** (E3) : elle fige la taille des éléments masqués, pas leur position ni leur débordement : doc 07, question 36.
