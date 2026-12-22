# Journal des décisions

Chaque décision qui complète ou modifie la spécification est consignée ici, **et** reportée dans le document de spécification concerné. Ce journal explique *pourquoi* ; la spécification dit *quoi*.

Modèle :

```markdown
## D-xxx — Titre court
- **Date** : AAAA-MM-JJ
- **Décision** : …
- **Raison** : … (principe invoqué si possible)
- **Docs touchés** : …
```

Les décisions D-001 à D-039 proviennent de la revue du 19 décembre 2026 ([`revue-2026-12-19.md`](revue-2026-12-19.md)).

## Index

Une ligne par décision ; en italique, ce qu'une décision ultérieure a remplacé ou complété.

- [D-001](#d-001--langue-du-code-et-des-messages) Langue du code et des messages
- [D-002](#d-002--hiérarchie-des-documents-et-procédure-de-décision) Hiérarchie des documents et procédure de décision
- [D-003](#d-003--règles-lexicales) Règles lexicales
- [D-004](#d-004--lecture-brute-de-raw) Lecture brute de `raw`
- [D-005](#d-005--séparateurs-répétables-et-noms-réservés) Séparateurs répétables et noms réservés
- [D-006](#d-006--imbrication-par-contexte) Imbrication par contexte
- [D-007](#d-007--schéma-indexé-par-contexte) Schéma indexé par contexte
- [D-008](#d-008--sémantique-de-use) Sémantique de `use`
- [D-009](#d-009--when-et-explore-en-v0) `when` et `explore` en v0
- [D-010](#d-010--précisions-du-vocabulaire) Précisions du vocabulaire
- [D-011](#d-011--valeurs-par-défaut-du-thème) Valeurs par défaut du thème
- [D-012](#d-012--échelles-chiffrées) Échelles chiffrées — *tailles de texte complétées par D-070 (plancher de 12 px) et D-092 (grands titres), espaces par D-091*
- [D-013](#d-013--effet-chiffré-de-mood) Effet chiffré de `mood`
- [D-014](#d-014--variables---v--normatives) Variables `--v-*` normatives
- [D-015](#d-015--surfaces-rôles-locaux-et-matrice-de-contraste) Surfaces, rôles locaux et matrice de contraste
- [D-016](#d-016--précédence-des-garanties) Précédence des garanties
- [D-017](#d-017--règles-de-projet-et-css-budget) Règles de projet et `css-budget`
- [D-018](#d-018--mesure-de-fits) Mesure de `fits` — *complétée par D-052, D-069 (balayage) et D-073 (`scroll x`)*
- [D-019](#d-019--mesure-de-tap) Mesure de `tap`
- [D-020](#d-020--contraste--incomplete-et-thème) Contraste : `incomplete` et thème
- [D-021](#d-021--périmètre-de-check) Périmètre de `check` — *complétée par D-069 (iframes)*
- [D-022](#d-022--format-unique-des-diagnostics-et-catalogue-de-codes) Format unique des diagnostics et catalogue de codes
- [D-023](#d-023--corrections-sous-forme-de-modifications-de-texte) Corrections sous forme de modifications de texte
- [D-024](#d-024--sortie-json-et-ordre) Sortie JSON et ordre
- [D-025](#d-025--couche-thème-en-intégration) Couche thème en intégration
- [D-026](#d-026--target-hors-couche) `target` hors couche
- [D-027](#d-027--import-de-tokens-et-map) Import de tokens et `map`
- [D-028](#d-028--modes-en-intégration) Modes en intégration
- [D-029](#d-029--options-de-cli-et-fichiers-produits) Options de CLI et fichiers produits
- [D-030](#d-030--configuration) Configuration
- [D-031](#d-031--contenu-du-reset-et-place-de-page) Contenu du reset et place de `page`
- [D-032](#d-032--jalon-j0-et-scripts-npm) Jalon J0 et scripts npm — *scripts complétés par D-072*
- [D-033](#d-033--format-des-fixtures) Format des fixtures
- [D-034](#d-034--critère-de-non-régression-de-j7) Critère de non-régression de J7
- [D-035](#d-035--format-et-budget-de-la-skill) Format et budget de la *skill* — *budget **remplacé** par D-065 ; complétée par D-073*
- [D-036](#d-036--protocole-des-expériences) Protocole des expériences
- [D-037](#d-037--déterminisme-multiplateforme) Déterminisme multiplateforme
- [D-038](#d-038--known-classes-sur-le-dom-rendu) `known-classes` sur le DOM rendu
- [D-039](#d-039--comptage-de-raw-et-portée-des-réservations) Comptage de `raw` et portée des réservations
- [D-040](#d-040--outillage-de-j0) Outillage de J0
- [D-041](#d-041--choix-dimplémentation-de-j1) Choix d'implémentation de J1
- [D-042](#d-042--choix-dimplémentation-de-j2) Choix d'implémentation de J2
- [D-043](#d-043--texte-blanc-sur-laccent) Texte blanc sur l'accent — *complétée par D-073 (couleur de marque)*
- [D-044](#d-044--choix-dimplémentation-de-j3) Choix d'implémentation de J3
- [D-045](#d-045--choix-dimplémentation-de-j4) Choix d'implémentation de J4
- [D-046](#d-046--choix-dimplémentation-de-j5) Choix d'implémentation de J5 — *`@axe-core/playwright` **remplacé** par D-070*
- [D-047](#d-047--choix-dimplémentation-de-j6-diagnostics-et-suggestions) Choix d'implémentation de J6 (diagnostics et suggestions)
- [D-048](#d-048--choix-dimplémentation-de-j7-mode-intégration) Choix d'implémentation de J7 (mode intégration)
- [D-049](#d-049--choix-dimplémentation-de-j8-skill-agent) Choix d'implémentation de J8 (*skill* agent) — *budget **remplacé** par D-065 ; complétée par D-073 (deux *skills*)*
- [D-050](#d-050--choix-dimplémentation-de-j9-expériences) Choix d'implémentation de J9 (expériences) — *comptage de E1 **remplacé** par D-066*
- [D-051](#d-051--corrections-de-la-revue-v0--mesure-sur-létat-stable-serveur-robuste-exécutions-isolées-r-001-r-005-r-021) Corrections de la revue v0 : mesure sur l'état stable, serveur robuste, exécutions isolées (R-001, R-005, R-021)
- [D-052](#d-052--les-éléments-masqués-visuellement-ne-sont-pas-mesurés) Les éléments masqués visuellement ne sont pas mesurés
- [D-053](#d-053--lanneau-de-focus-est-posé-sur-la-surface-dont-il-prend-la-couleur-r-002) L'anneau de focus est posé sur la surface dont il prend la couleur (R-002) — *`@property` **remplacé** par D-070, le reste est en vigueur*
- [D-054](#d-054--le-sélecteur-dun-target-est-validé-r-003) Le sélecteur d'un `target` est validé (R-003)
- [D-055](#d-055--une-restriction-de-la-policy-sapplique-aux-valeurs-littérales-r-004) Une restriction de la `policy` s'applique aux valeurs littérales (R-004)
- [D-056](#d-056--le-déterminisme-entre-systèmes-est-vérifié-par-une-ci-sur-trois-os) Le déterminisme entre systèmes est vérifié par une CI sur trois OS
- [D-057](#d-057--audit-sert-les-pages-hors-de-root-depuis-leur-dossier-commun) `audit` sert les pages hors de `root` depuis leur dossier commun
- [D-058](#d-058--vernis-init-écrit-une-page-de-départ) `vernis init` écrit une page de départ
- [D-059](#d-059--color-dans-un-bloc-de-style-propose-text-rôle) `color` dans un bloc de style propose `text <rôle>`
- [D-060](#d-060--les-liens-prennent-le-thème-pas-le-bleu-du-navigateur) Les liens prennent le thème, pas le bleu du navigateur
- [D-061](#d-061--state-expanded-suit-aussi-details-open) `state expanded` suit aussi `<details open>`
- [D-062](#d-062--la-skill-dit-que-le-vert-est-un-plancher) La *skill* dit que le vert est un plancher
- [D-063](#d-063--un-bouton-du-programme-perd-laspect-du-navigateur) Un bouton du programme perd l'aspect du navigateur
- [D-064](#d-064--exampleslanding-corrigé-de-ses-défauts-visibles) `examples/landing` corrigé de ses défauts visibles
- [D-065](#d-065--le-budget-de-la-skill-passe-à-2-600-tokens-mesurés) Le budget de la *skill* passe à 2 600 tokens mesurés
- [D-066](#d-066--e1-est-mesurée-par-lendpoint-de-comptage-sur-une-version-figée) E1 est mesurée par l'endpoint de comptage, sur une version figée
- [D-067](#d-067--constats-mineurs-de-la-revue-v0-r-006-à-r-027) Constats mineurs de la revue v0 (R-006 à R-027)
- [D-068](#d-068--en-mode-intégration-un-target-ne-peut-pas-être-global) En mode intégration, un `target` ne peut pas être global
- [D-069](#d-069--le-vert-devient-fiable-audit-du-21-décembre-2026-a-001-à-a-007) Le vert devient fiable (audit du 21 décembre 2026, A-001 à A-007) — *point 5 corrigé par D-075*
- [D-070](#d-070--robustesse-et-honnêteté-du-rapport-a-008-à-a-015) Robustesse et honnêteté du rapport (A-008 à A-015)
- [D-071](#d-071--vernis-check---fix-a-017) `vernis check --fix` (A-017)
- [D-072](#d-072--outillage-et-maintenance-a-016-a-018-à-a-021) Outillage et maintenance (A-016, A-018 à A-021)
- [D-073](#d-073--vocabulaire-dune-page-ordinaire-garantie-distinct-couleur-de-marque-seconde-skill-a-023) Vocabulaire d'une page ordinaire, garantie `distinct`, couleur de marque, seconde *skill* (A-023)
- [D-074](#d-074--e2--un-troisième-bras-trois-briefs-a-022) E2 : un troisième bras, trois briefs (A-022)
- [D-075](#d-075--la-souris-sort-toujours-de-la-page-avant-la-mesure-a-024) La souris sort toujours de la page avant la mesure (A-024)
- [D-076](#d-076--check---fix-ne-laisse-jamais-un-essai-non-validé-a-025) `check --fix` ne laisse jamais un essai non validé (A-025)
- [D-077](#d-077--attribut-class-sans-guillemets-et-anneau-de-focus-en-variable-a-026-a-028) Attribut `class` sans guillemets et anneau de focus en variable (A-026, A-028)
- [D-078](#d-078--un-contenu-qui-arrive-après-la-mesure-est-signalé-a-027) Un contenu qui arrive après la mesure est signalé (A-027)
- [D-079](#d-079--les-éléments-du-programme-partent-sans-laspect-du-navigateur--selected-suit-aria-current) Les éléments du programme partent sans l'aspect du navigateur ; `selected` suit `aria-current`
- [D-080](#d-080--un-argument-écrit-sans-son-mot-clé-est-reconnu) Un argument écrit sans son mot-clé est reconnu
- [D-081](#d-081--tous-les-diagnostics-en-une-passe--bras-de-e2-alignés) Tous les diagnostics en une passe ; bras de E2 alignés
- [D-082](#d-082--interactive-donne-la-taille-tactile-minimale) `interactive` donne la taille tactile minimale
- [D-083](#d-083--wrap-anywhere-min-0-et-raw-dans-un-state-sont-acceptés) `wrap anywhere`, `min 0` et `raw` dans un `state` sont acceptés
- [D-084](#d-084--une-case-à-cocher-et-son-étiquette-forment-une-seule-cible) Une case à cocher et son étiquette forment une seule cible
- [D-085](#d-085--un-th-du-programme-saligne-comme-un-td) Un `th` du programme s'aligne comme un `td`
- [D-086](#d-086--vrn406-est-émis-une-fois-par-fichier) `VRN406` est émis une fois par fichier
- [D-087](#d-087--le-langage-est-gelé-en-version-010) Le langage est gelé en version `0.1.0` — *gel **levé** par D-088*
- [D-088](#d-088--le-gel-de-la-version-010-est-levé) Le gel de la version `0.1.0` est levé
- [D-089](#d-089--les-tons-sur-les-surfaces-et-les-bordures) Les tons sur les surfaces et les bordures
- [D-090](#d-090--quatre-accents-supplémentaires) Quatre accents supplémentaires
- [D-091](#d-091--les-grands-espaces-grandissent-avec-la-fenêtre) Les grands espaces grandissent avec la fenêtre
- [D-092](#d-092--des-titres-qui-ont-plus-de-caractère) Des titres qui ont plus de caractère : tailles, lettres, `serif`
- [D-093](#d-093--les-résultats-de-la-série-sur-des-briefs-nouveaux-sont-publiés) Les résultats de la série sur des briefs nouveaux sont publiés
- [D-094](#d-094--vernis-audit-est-présenté-en-premier) `vernis audit` est présenté en premier
- [D-095](#d-095--audit-se-règle-sans-fichier-vrn) `audit` se règle sans fichier `.vrn`
- [D-096](#d-096--audit-ne-signale-que-ce-qui-gêne) `audit` ne signale que ce qui gêne
- [D-097](#d-097--le-langage-est-en-pause-le-temps-de-finir-audit) Le langage est en pause, le temps de finir `audit`

---

## D-001 — Langue du code et des messages
- **Date** : 2026-12-19
- **Décision** : identifiants du code, messages d'erreur, sortie CLI et *skill* en anglais. La spécification reste en français.
- **Raison** : principe 8 (vocabulaire familier aux modèles) ; cohérence avec les mots-clés anglais ; outil destiné à être partagé. Choix validé par l'humain.
- **Docs touchés** : 04 §5, CLAUDE.md.

## D-002 — Hiérarchie des documents et procédure de décision
- **Date** : 2026-12-19
- **Décision** : en cas de conflit, 01 (principes) > 02 à 05 (spécification) > 06 (plan) > 08 (guide) > 00 (historique). Une décision met à jour la spécification **et** ajoute une entrée ici.
- **Raison** : sans hiérarchie, deux agents tranchent différemment ; un journal seul laisserait la spécification périmée.
- **Docs touchés** : CLAUDE.md, 08 §7.

## D-003 — Règles lexicales
- **Date** : 2026-12-19
- **Décision** : lecture de « mots » classés en `RANGE`, `RATIO`, `NUMBER`, `LENGTH` (unités `px rem em ch vw vh svh dvh %`), `BYTES` (`kb`), `PATH`, `IDENT` (`[A-Za-z0-9][A-Za-z0-9-]*`, sensible à la casse). `HEX` existe pour diagnostiquer les couleurs littérales. Commentaire = `#` suivi d'une espace, d'une tabulation, d'un `#` ou d'une fin de ligne. CRLF et BOM acceptés ; positions à partir de 1, colonnes en points de code.
- **Raison** : l'ancienne règle `[a-z][a-z0-9-]*` excluait `2xl`, `3xs`, `AA`, `30kb`, `color.brand.600`, pourtant présents dans les exemples ; `#` comme commentaire avalait silencieusement `text #333`.
- **Docs touchés** : 02 §3.

## D-004 — Lecture brute de `raw`
- **Date** : 2026-12-19
- **Décision** : `raw` suivi de `{` ouvre un bloc lu sans analyse jusqu'à l'accolade appariée (chaînes et commentaires CSS respectés) et validé par Lightning CSS (`VRN107`). Non suivi de `{`, `raw` est une déclaration (`raw max 0`).
- **Raison** : le CSS contient `#`, des accolades imbriquées et des chaînes ; `policy` utilise `raw` comme mot-clé ordinaire.
- **Docs touchés** : 02 §7 et §11.

## D-005 — Séparateurs répétables et noms réservés
- **Date** : 2026-12-19
- **Décision** : l'EBNF admet des séparateurs multiples et en tête de bloc. Les noms de blocs et les mots-clés du schéma ne peuvent pas nommer un composant (`VRN204`).
- **Raison** : l'ancienne règle `block` refusait la mise en forme de tous les exemples ; `theme { }` ou `stack { }` rendaient la grammaire ambiguë.
- **Docs touchés** : 02 §4 et §11.

## D-006 — Imbrication par contexte
- **Date** : 2026-12-19
- **Décision** : tableau du doc 02 §4 (une `part` ne contient pas de `part` ; un `variant` peut surcharger une `part` existante ; un `state` ne contient que des déclarations ; `page` n'accepte que `surface` et `text`).
- **Raison** : l'imbrication n'était pas définie ; c'est la forme la plus simple qui couvre les exemples.
- **Docs touchés** : 02 §4.

## D-007 — Schéma indexé par contexte
- **Date** : 2026-12-19
- **Décision** : chaque mot-clé déclare une signature par contexte (`radius soft` dans `theme`, `radius m` dans un composant, `radius only s m` dans `policy`).
- **Raison** : plusieurs mots-clés changent de sens selon le bloc ; un schéma plat ne peut pas les décrire.
- **Docs touchés** : 02 §4, 08 §3.

## D-008 — Sémantique de `use`
- **Date** : 2026-12-19
- **Décision** : chemin relatif au fichier courant ; développement en profondeur d'abord ; inclusion unique ; cycle (`VRN206`), fichier absent (`VRN205`) et composant dupliqué (`VRN203`) sont des erreurs ; blocs uniques limités au programme entier.
- **Raison** : rien n'était défini ; l'ordre de développement fixe aussi l'ordre de sortie du CSS.
- **Docs touchés** : 02 §2.

## D-009 — `when` et `explore` en v0
- **Date** : 2026-12-19
- **Décision** : reconnus par le parseur, refusés par `VRN105`.
- **Raison** : « parseur complet » contre « hors v0 » ; un refus explicite évite qu'un agent croie la fonctionnalité disponible.
- **Docs touchés** : 02, 06 §2.

## D-010 — Précisions du vocabulaire
- **Date** : 2026-12-19
- **Décision** : `pad [x S] [y S]` (au moins un) ; `width`, `min`, `max` portent sur la taille en ligne ; tous les arguments de `text` sont facultatifs (au moins un) ; `grid min` vaut `16rem` par défaut ; les positions `LENGTH` sont exactement celles du schéma (principe 5 mis à jour).
- **Raison** : l'exemple `pad y 3xl` contredisait la signature ; `min 44px` était ambigu ; le principe 5 oubliait `width` et `grid min`.
- **Docs touchés** : 01, 02 §6.

## D-011 — Valeurs par défaut du thème
- **Date** : 2026-12-19
- **Décision** : `hue 250`, `mood neutral`, `contrast AA`, `scale 1.25`, `base 16px`, `density comfy`, `radius soft`, `fonts system`, `scheme auto`.
- **Raison** : sans défaut, `vernis init` et un thème partiel n'avaient pas de sens défini.
- **Docs touchés** : 02 §9.

## D-012 — Échelles chiffrées
- **Date** : 2026-12-19
- **Décision** : tableau du doc 04 §2.1 (espacements par unité × multiplicateur, exposants de `SIZE`, hauteurs de ligne, graisses, ombres 0 à 3, `lift` = +1, durée `150ms`). Valeurs initiales ajustables, avec consignation.
- **Raison** : les snapshots de J3 exigent des valeurs exactes ; « géométrique selon `density` » ne suffisait pas ; les durées et les ombres étaient citées sans être définies.
- **Docs touchés** : 04 §2.1.

## D-013 — Effet chiffré de `mood`
- **Date** : 2026-12-19
- **Décision** : tableau du doc 04 §2.2, dont `warm` (gris teintés vers 60) et `cool` (vers 250).
- **Raison** : `warm` et `cool` n'avaient aucun effet défini.
- **Docs touchés** : 04 §2.2.

## D-014 — Variables `--v-*` normatives
- **Date** : 2026-12-19
- **Décision** : liste du doc 04 §2.4, dont `--v-surface-<S>-<R>` et les rôles courants. Les anciens noms `--v-on-accent`, `--v-on-accent-muted` et `--v-surface-raised` sont remplacés par `--v-surface-accent-fg`, `--v-surface-accent-muted` et `--v-surface-raised-bg`.
- **Raison** : ces variables sont une API publique (blocs `raw`, CSS des sites) ; `--v-on-accent-muted` était utilisé sans être défini.
- **Docs touchés** : 04 §2.4 et §3.

## D-015 — Surfaces, rôles locaux et matrice de contraste
- **Date** : 2026-12-19
- **Décision** : chaque surface porte une valeur par rôle et par mode, calculée selon le doc 04 §2.3 ; la matrice testée par J2 est 6 rôles × 5 surfaces × 2 modes, plus `border-strong` ≥ 3. `surface` fixe aussi `color`.
- **Raison** : « chaque paire rôle-surface » n'était pas énumérée ; l'accent sert de fond et de texte ; sans `color`, un texte sans rôle explicite héritait d'une couleur déjà calculée et devenait illisible sur `surface accent`.
- **Docs touchés** : 04 §2.3 et §2.5.

## D-016 — Précédence des garanties
- **Date** : 2026-12-19
- **Décision** : jeu intégré → `defaults` (remplace règle par règle) → composant (renforce librement, affaiblit seulement avec `relax`) → `policy` en plancher. Affaiblir sans `relax` : `VRN210` ; relâcher une politique : `VRN211`.
- **Raison** : « la plus stricte l'emporte toujours » contredisait la possibilité de relâcher un défaut.
- **Docs touchés** : 03 §1.

## D-017 — Règles de projet et `css-budget`
- **Date** : 2026-12-19
- **Décision** : `known-classes` et `focus-visible` toujours actifs ; `css-budget` seulement s'il est déclaré ; mesuré sur le CSS minifié, gzip niveau 9, 1 kb = 1 000 octets.
- **Raison** : leur activation par défaut et l'unité n'étaient pas précisées.
- **Docs touchés** : 03 §1.1 et §3.

## D-018 — Mesure de `fits`
- **Date** : 2026-12-19
- **Décision** : largeurs = `viewports` ∩ plage ; hauteur 800 px ; tolérance 1 px ; éléments `truncate` exemptés.
- **Raison** : deux listes de largeurs différentes (doc 03 et doc 04) ; `truncate` échouait par construction.
- **Docs touchés** : 03 §3.1, 04 §7.

## D-019 — Mesure de `tap`
- **Date** : 2026-12-19
- **Décision** : exemption des éléments `display: inline`, invisibles ou désactivés ; la suggestion est le plus petit `pad` suffisant.
- **Raison** : avec `tap >= 44px` par défaut, tout lien dans un paragraphe échouait ; WCAG 2.5.8 exempte les cibles en ligne.
- **Docs touchés** : 03 §3.2, 04 §4.

## D-020 — Contraste : `incomplete` et thème
- **Date** : 2026-12-19
- **Décision** : les nœuds `incomplete` d'axe produisent l'avertissement `VRN501` ; une garantie plus stricte que le thème produit l'avertissement `VRN305`.
- **Raison** : dégradés et images (cas typique de `raw`) donnent des résultats indécidables ; deux sens de `contrast` cohabitaient sans règle.
- **Docs touchés** : 03 §1.2 et §3.3.

## D-021 — Périmètre de `check`
- **Date** : 2026-12-19
- **Décision** : seuls les éléments à classe préfixée, ceux visés par `target`, et leurs descendants produisent des diagnostics ; le reste est compté (`summary.outsideScope`).
- **Raison** : en intégration, les défauts du site existant auraient fait échouer toute vérification.
- **Docs touchés** : 03 §3.4.

## D-022 — Format unique des diagnostics et catalogue de codes
- **Date** : 2026-12-19
- **Décision** : un seul format pour toutes les familles d'erreurs, avec `code`, `severity`, `rule`, `message` ; codes stables `VRN1xx` à `VRN9xx`, catalogue dans `src/schema/diagnostics.ts`.
- **Raison** : CLAUDE.md exigeait un code que le format ne prévoyait pas ; les erreurs de syntaxe et de configuration n'avaient pas de format.
- **Docs touchés** : 04 §5.

## D-023 — Corrections sous forme de modifications de texte
- **Date** : 2026-12-19
- **Décision** : `fix[].edits[]` = `{ file, range { start, end }, newText }`, plage vide = insertion.
- **Raison** : `replace`/`with`/`at` ne permettait ni insertion ni plage exacte, ce qui fragilisait l'application automatique de J6.
- **Docs touchés** : 04 §5.

## D-024 — Sortie JSON et ordre
- **Date** : 2026-12-19
- **Décision** : objet `{ version, ok, summary, diagnostics }` ; tri : gravité, occurrences, fichier, ligne, colonne, code.
- **Raison** : un tableau ne permettait pas de rapporter le résumé (`raw`, troncature, hors périmètre) ; « les plus fréquentes d'abord » n'était pas un ordre total.
- **Docs touchés** : 04 §5.

## D-025 — Couche thème en intégration
- **Date** : 2026-12-19
- **Décision** : uniquement des variables `--v-*` ; ni `color-scheme`, ni reset, ni `page` (`VRN212`).
- **Raison** : `color-scheme: light dark` sur `:root` changeait le rendu des contrôles du site existant.
- **Docs touchés** : 04 §3.2, 05 §1.

## D-026 — `target` hors couche
- **Date** : 2026-12-19
- **Décision** : les règles `target` sont émises hors couche, en fin de `vernis.css`, qui doit être chargé après le CSS du site.
- **Raison** : dans une couche, elles perdaient toujours contre le CSS existant hors couche, c'est-à-dire sur les éléments mêmes qu'elles visent. Solution la plus simple ; à revoir (question 14 du doc 07).
- **Docs touchés** : 04 §3.2, 05 §4.

## D-027 — Import de tokens et `map`
- **Date** : 2026-12-19
- **Décision** : DTCG → valeurs copiées, alias résolus ; `css-vars` → références `var()`. Joker vers une échelle seulement si les suffixes sont des noms de crans, sinon mapping cran par cran. Rôles requis `bg`, `fg`, `accent` ; dérivation des autres par `color-mix()`. Contraste insuffisant à l'import : avertissement `VRN304`.
- **Raison** : un fichier DTCG ne définit pas de variables CSS ; `spacing.* -> space` n'avait pas de sémantique ; `-> neutral` visait un rôle inexistant ; surfaces et `on-accent` n'étaient pas dérivés.
- **Docs touchés** : 05 §2.

## D-028 — Modes en intégration
- **Date** : 2026-12-19
- **Décision** : un seul jeu de valeurs (clair) en v0 ; `schemes` vaut `["light"]` par défaut en intégration.
- **Raison** : DTCG ne normalise pas les modes ; vérifier un mode sombre que le site ne gère pas ne produirait que du bruit.
- **Docs touchés** : 04 §7, 05 §2.2.

## D-029 — Options de CLI et fichiers produits
- **Date** : 2026-12-19
- **Décision** : `--pages`, `--screenshots`, `--minify` ; map, rapport et CSS dans le dossier de `out` ; nommage des captures fixé.
- **Raison** : `check --pages` et les captures étaient utilisés (doc 05, J7) sans être définis.
- **Docs touchés** : 04 §6.

## D-030 — Configuration
- **Date** : 2026-12-19
- **Décision** : `mode` vaut `"create"` ou `"integrate"` ; chemins relatifs au fichier de configuration ; pages-fichiers servies par un serveur HTTP local (`root`) ; clés `viewportHeight` et `root` ajoutées ; Lightning CSS figé, cibles Chrome 111, Firefox 113, Safari 16.4.
- **Raison** : valeur d'intégration inconnue ; `file://` fausse polices et requêtes ; des cibles implicites rendaient les préfixes non déterministes.
- **Docs touchés** : 04 §3.3 et §7.

## D-031 — Contenu du reset et place de `page`
- **Date** : 2026-12-19
- **Décision** : reset minimal listé au doc 04 §3.1 ; le bloc `page` est émis sur `body` dans la couche `vernis.reset`.
- **Raison** : le contenu du reset n'était pas défini ; éviter d'ajouter une couche.
- **Docs touchés** : 04 §3.1.

## D-032 — Jalon J0 et scripts npm
- **Date** : 2026-12-19
- **Décision** : J0 (git, configuration TypeScript, vitest, `.gitattributes`) ; scripts `typecheck`, `test:unit`, `test:render`, `skill`.
- **Raison** : le dossier n'était pas un dépôt git alors que la règle impose un commit par jalon ; séparer les tests navigateur garde les tests unitaires rapides.
- **Docs touchés** : 06 §3 et §5, CLAUDE.md.

## D-033 — Format des fixtures
- **Date** : 2026-12-19
- **Décision** : `fixtures/<règle>/<cas>/{main.vrn, index.html, expected.json}`, avec `closedLoop` ; thème fixe ; liste des 15 cas invalides de J1. Le texte trop petit de J5 passe de 10 px à 9 px.
- **Raison** : J4 à J6 sont pilotés par les données ; avec certains thèmes, 10 px n'est pas sous `xs`.
- **Docs touchés** : 06 §6.

## D-034 — Critère de non-régression de J7
- **Date** : 2026-12-19
- **Décision** : comparaison pixel à pixel avec et sans `vernis.css`, en masquant la fonctionnalité et les éléments visés par `target`.
- **Raison** : « capture identique hors de la zone » contredisait l'usage volontaire de `target`.
- **Docs touchés** : 06 §5.

## D-035 — Format et budget de la *skill*
- **Date** : 2026-12-19
- **Décision** : format Agent Skills (en-tête `name`, `description`) ; budget mesuré par l'API de comptage si une clé existe, sinon `caractères / 3.5` ≤ 1 800.
- **Raison** : « moins de 2 000 tokens » n'était pas mesurable sans clé.
- **Docs touchés** : 06 §5 et §9.

## D-036 — Protocole des expériences
- **Date** : 2026-12-19
- **Décision** : briefs et scripts dans `experiments/` ; accord de l'humain avant toute exécution payante ; résultats dans `docs/experiences.md`.
- **Raison** : E2 et E3 lancent des agents, donc consomment de l'API.
- **Docs touchés** : 06 §8, `experiences.md`.

## D-037 — Déterminisme multiplateforme
- **Date** : 2026-12-19
- **Décision** : sortie en LF, chemins avec `/` dans la map et le rapport, ordre de sortie = ordre de la source (pas de tri alphabétique).
- **Raison** : le développement se fait aussi sous Windows ; « tri stable » ne disait pas sur quelle clé.
- **Docs touchés** : 04 §3.3 et §3.4, 08 §5.

## D-038 — `known-classes` sur le DOM rendu
- **Date** : 2026-12-19
- **Décision** : la règle s'exécute sur le DOM rendu de chaque page ; la doc avertit de la collision du préfixe `v-` avec Vuetify.
- **Raison** : en intégration, les pages sont des URL dont le HTML est souvent produit par JavaScript.
- **Docs touchés** : 03 §3, 05 §5.

## D-039 — Comptage de `raw` et portée des réservations
- **Date** : 2026-12-19
- **Décision** : lignes non vides et pas uniquement des commentaires, additionnées sur tout le composant ; les règles `only` et `only in` s'appliquent aussi aux variantes, parties, états et `target`.
- **Raison** : ni l'unité de `raw max` ni la portée de `only in` n'étaient définies.
- **Docs touchés** : 02 §7, 03 §5.

## D-040 — Outillage de J0
- **Date** : 2026-12-19
- **Décision** : dépendances de développement en version exacte (`typescript` 7.1.2, `vitest` 5.1.2, `@types/node` 26.6.12) ; les autres dépendances du doc 06 §3 sont ajoutées au jalon qui en a besoin. `tsconfig.json` strict (plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`) sert au `typecheck` ; `tsconfig.build.json` compile `src/` vers `dist/`. `test:unit` et `test:render` filtrent par chemin (`vitest run tests/unit/`), car `--dir` ne trouve aucun test avec vitest 5. Le script `skill` existe dès J0 mais échoue avec un message explicite jusqu'à J8. La commande `init` est rattachée à J3.
- **Raison** : versions figées pour le déterminisme (principe 11) ; n'installer que le nécessaire ; `init` n'était rattachée à aucun jalon.
- **Docs touchés** : 06 §3.

## D-041 — Choix d'implémentation de J1
- **Date** : 2026-12-19
- **Décision** :
  1. Le schéma ajoute deux contextes internes : `fonts` (le bloc `fonts { }` du thème) et `defaults` désigne le bloc `ensures` de `defaults`. Les règles de projet (`css-budget`, `known-classes`, `focus-visible`) n'y sont admises qu'avec `policy`, d'où `VRN209` dans l'`ensures` d'un composant.
  2. Toute erreur d'argument dans `theme` ou `fonts` est rapportée en `VRN300` (paramètre de thème invalide) plutôt qu'en `VRN201`.
  3. `VRN203` couvre toute définition dupliquée : composant (dans le programme), partie ou variante (dans un composant).
  4. Un mot invalide reste un lexème marqué `bad` : il n'est signalé qu'une fois (par le lexer) et la déclaration qui le contient n'est pas revalidée.
  5. Un `raw` non fermé avale la fin du fichier : les blocs englobants ne sont pas signalés une seconde fois. Seul le bloc non fermé le plus intérieur est signalé.
  6. Les valeurs littérales (`pad 16px`, `text #333`) sont acceptées par le validateur et marquées ; `only-theme-values` les signalera au jalon J4, qui sait si la règle est relâchée.
  7. `relax` nomme la règle par le mot-clé de la garantie (`relax text`, et non `relax text-min`).
  8. Un mot-clé qui suit une déclaration sans séparateur (`stack gap m part title { … }`) produit `VRN201` avec un message explicite et une correction qui insère `; `.
- **Raison** : cas non couverts par la spécification, tranchés au plus simple ; le point 8 vient de la boucle de travail des agents (une erreur fréquente qui doit se corriger seule).
- **Docs touchés** : 02 §4, 03 §1, 04 §5, 08 §2.

## D-042 — Choix d'implémentation de J2
- **Date** : 2026-12-19
- **Décision** :
  1. Retour dans le gamut sRGB : dichotomie sur la chroma (24 itérations), puis troncature à 3 décimales et, si l'arrondi ressort du gamut, retrait de 0.001 jusqu'à ce que la couleur soit affichable. Une couleur de chroma nulle est émise avec une teinte 0 (`oklch(1 0 0)`).
  2. Recherche de luminosité (`muted`, rôles colorés, bordures, fond `accent`) : la valeur de départ est gardée si elle atteint déjà la cible ; sinon dichotomie de 20 itérations, puis pas de 0.001 vers l'extrémité si l'arrondi fait repasser sous la cible.
  3. Les deux modes sont toujours générés ; c'est l'émission CSS (J3) qui choisit selon `scheme`.
  4. Contrastes WCAG calculés avec `wcagContrast` de `culori` (version 4.0.2 figée), sur les couleurs telles qu'émises.
- **Raison** : rendre « ramenées dans le gamut en réduisant la chroma » et « dichotomie » déterministes et vérifiables ; le test exhaustif (240 thèmes) passe sans aucun repli sur `fg` pour les rôles colorés.
- **Docs touchés** : aucun changement de spécification (précisions d'implémentation de 04 §2).

## D-043 — Texte blanc sur l'accent
- **Date** : 2026-12-19
- **Décision** : sur la surface `accent`, le texte est blanc et le fond est assombri par dichotomie jusqu'à la cible ; pour les teintes 80 à 120 (jaunes), le texte est quasi noir et le fond est éclairci si nécessaire.
- **Raison** : avec l'ancienne règle (« ce qui contraste le plus » à L 0.60), le texte était quasi noir pour toutes les teintes, contrairement à l'usage des boutons de marque. En OKLCH, le contraste avec le blanc dépend presque seulement de la luminosité : foncer suffit partout, mais rend les jaunes moutarde ou olive. Choix validé par l'humain.
- **Docs touchés** : 04 §2.2 et §2.3, 07 (question 11).

## D-044 — Choix d'implémentation de J3
- **Date** : 2026-12-19
- **Décision** :
  1. **La sortie lisible est imprimée par Vernis**, dans les formes du doc 04 §3. Lightning CSS (1.33.0, figé) valide et transpile chaque bloc `raw` vers les cibles (`&` imbriqué), relit la sortie entière (une erreur y serait un bug : `VRN903`) et la minifie sur `--minify`, sans la fonctionnalité `light-dark` (qui ajoute des variables `--lightningcss-*`). La déclaration `@layer …;` est ajoutée après coup.
  2. Thème `scheme auto` : `:root[data-scheme="light"]` et `:root[data-scheme="dark"]` fixent aussi `color-scheme`.
  3. `page` émet toujours `font-family: var(--v-font-body)` sur `body`, avant ses propres déclarations.
  4. Neutralisation du mouvement : un bloc `@media (prefers-reduced-motion: reduce)` en fin de `vernis.components`, un autre après les règles `target`.
  5. `lift` part du niveau d'ombre de l'élément avant la déclaration ; une variante part du niveau de la racine, un état du niveau final de son élément.
  6. `theme from` en mode création produit `VRN900` (il exige `"mode": "integrate"`) ; le mode intégration produit `VRN900` jusqu'à J7.
  7. Erreurs de `raw` (`VRN107`) : position convertie depuis Lightning CSS (lignes à partir de 1, colonnes à partir de 0) ; le message cite le texte fautif au lieu du jeton interne (`unexpected "red"`), avec un rappel de la forme `propriété: valeur;`.
  8. CLI : `cac` 7.1.1 (figé) pour l'analyse des arguments ; une option inconnue donne le code 2. `vernis init` refuse d'écraser un fichier ; `--hue` et `--mood` sont validés (`VRN900`).
  9. Snapshots : `tests/unit/__snapshots__/` (CSS et map) pour `examples/landing` et pour les exemples des docs 02 et 05, sauf ceux qui utilisent `explore` (v1) ou `theme from` (J7).
- **Raison** : Lightning CSS fusionne les règles voisines (`.v-b:hover, .v-c`) et réécrit `calc((40rem - 100%) * 999)` en `calc(39960rem - 99900%)` sans option pour l'en empêcher : la sortie ne correspondrait plus aux formes normatives du doc 04 et serait moins lisible pour les agents. Les autres points précisent des cas que la spécification laissait ouverts, au plus simple.
- **Docs touchés** : 04 §1, §3.1 et §3.3, 06 §3.

## D-045 — Choix d'implémentation de J4
- **Date** : 2026-12-19
- **Décision** :
  1. Résolution des garanties dans `src/guarantees/resolve.ts` (jeu intégré → `defaults` → `ensures` → plancher de la `policy`) ; le jeu effectif de chaque composant et de chaque `target` est transmis au vérificateur de rendu. `page` suit le jeu « `defaults` + `policy` ».
  2. Quand aucune des deux plages `fits` ne contient l'autre, le plancher de la `policy` prend leur union.
  3. Valeurs neutres (`0`, `none`) toujours permises par `only` ; une réservation s'applique aussi aux `target`.
  4. `reduced-motion` ignore `transition`/`animation` à `none` ou `0s`, et un bloc `raw` qui contient déjà une règle `prefers-reduced-motion`. `focus-visible` (statique, v0) signale un `raw` qui retire l'outline dans un composant `interactive`.
  5. Un avertissement `VRN406` par bloc `raw`. `css-budget` porte `measured` et `expected` ; le message nomme les trois composants les plus lourds (taille non compressée de leurs règles).
  6. Corrections : cran le plus proche en px ou rôle le plus proche dans OKLCH (`VRN400`) ; règle `prefers-reduced-motion` imbriquée en fin de `raw` (`VRN401`) ; suppression de la déclaration fautive (`VRN405`, `VRN211`) ; insertion de `relax <règle> "<reason>"` (`VRN210`) ; thème en `contrast AAA` (`VRN305`) ; valeur permise la plus proche dans l'ordre de l'échelle (`VRN600`, `VRN601`). Pas de correction pour `VRN402`, `VRN406` et `VRN602`.
  7. `build` écrit le CSS même si une garantie statique échoue (code 1) ; une erreur de résolution (`VRN210`, `VRN211`) l'arrête (code 2).
  8. Les fixtures statiques sont dans `fixtures/<règle>/<cas>/` et vérifient déjà la boucle fermée (`closedLoop`) grâce à `src/fix/apply.ts`, que J6 réutilisera.
- **Raison** : cas laissés ouverts par la spécification, tranchés au plus simple ; les corrections suivent la règle « la première suggestion s'applique telle quelle ».
- **Docs touchés** : 03 §1, §3 et §5, 04 §4 et §5.

## D-046 — Choix d'implémentation de J5
- **Date** : 2026-12-19
- **Décision** :
  1. Dépendances figées : `playwright` 1.66.1, `@axe-core/playwright` 4.14.1, `fast-glob` 3.3.3 ; Chromium installé par `npx playwright install chromium`.
  2. Le script de mesure (`src/check/probe.ts`) s'exécute dans la page ; il référence la bibliothèque de types DOM par une directive `/// <reference lib="dom" />` plutôt que dans `tsconfig.json`.
  3. Rattachement d'un élément : lui-même ou son plus proche ancêtre qui porte une classe connue (partie de préférence, sinon composant ; variante lue sur la racine) ou qu'un `target` sélectionne. Regroupement par règle et élément source ; mesure la plus défavorable ; ordre fixé par largeur, mode et page.
  4. `fits` signale les éléments débordants les plus profonds ; la page seulement si aucun élément ne l'explique.
  5. `contrast AA|AAA` : verdict d'axe-core (grand texte compris) ; seuil numérique : ratio d'axe, nœud par nœud.
  6. Le serveur local sert le CSS compilé depuis la mémoire à l'adresse de `out` ; quatre contextes Playwright en parallèle ; captures `<page>-<largeur>-<mode>.png`.
  7. `surface none` émet `color: inherit`, `box-shadow: none` et les neuf rôles à `inherit`, et la couleur d'un rôle de `text` l'emporte sur celle de `surface` dans un même bloc.
  8. Le fond `accent` vise la cible + 0.05.
  9. `vernis audit` : configuration facultative, jeu intégré de garanties, toute la page dans le périmètre, pas d'injection.
  10. Les fixtures de rendu déclarent `page { surface base; text m }`.
- **Raison** :
  - Point 7 : le vérificateur a trouvé deux défauts réels sur `examples/landing`. Le bouton `ghost` (`surface none` dans une variante de `surface accent`) gardait les rôles de l'accent, posés sur le même élément, d'où un contraste de 1.04.
  - Point 8 : le fond `accent` atteignait 4.50 selon culori, mais axe mesure 4.49 sur des couleurs arrondies à 8 bits.
  - Point 4 : signaler aussi les ancêtres noierait la cause.
  - Point 3 : l'ordre de fin des visites parallèles ne doit pas changer le rapport.
- **Docs touchés** : 03 §3.1 et §3.3, 04 §2.5, §4 et suggestions, 07 (questions 19 à 21).

## D-047 — Choix d'implémentation de J6 (diagnostics et suggestions)
- **Date** : 2026-12-19
- **Décision** :
  1. **Boucle fermée unique** (`tests/render/closed-loop.test.ts`) pour toutes les fixtures `closedLoop` (syntaxe, statiques et rendu) : toutes les modifications de la première correction du premier diagnostic sont appliquées, puis `build` (syntaxe, statique) ou `check` (rendu, sur une copie temporaire) est relancé. Le diagnostic doit avoir disparu (même code, même élément source : composant, partie, variante, et classe pour `known-classes` ; à défaut, même fichier et même ligne) et aucune nouvelle erreur ne doit apparaître. Listage des fixtures, pipeline statique et application des corrections sont mis en commun dans `tests/fixtures.ts`. Toute fixture dont le premier diagnostic a une correction doit porter `closedLoop: true` (vérifié par un test).
  2. **Corrections de syntaxe et de schéma** : `VRN100` (supprimer le caractère ; `#` sans espace → commentaire), `VRN101` (`"` en fin de ligne), `VRN102` (les `}` manquants en fin de fichier, un par niveau ouvert), `VRN104` (conversion des unités absolues en px, ou unité la plus proche, lettres inversées comprises), `VRN202` (valeur prise dans l'`example` du schéma ; `"<reason>"` pour une raison manquante), `VRN203` (renommer en `<nom>-2`), `VRN206` (supprimer le `use` qui ferme le cycle), `VRN208` (partie la plus proche, sinon déclarer `part <nom> { }` avant la variante). Douze des quinze fixtures de syntaxe entrent dans la boucle ; `VRN201 pad huge`, `VRN209` (partie imbriquée) et `VRN105` (`when`) n'ont pas de correction sûre.
  3. **Corrections de rendu** : `contrast` propose `fg` au lieu du rôle déclaré si le contraste calculé sur **chaque** fond mesuré atteint le seuil, puis une `surface` (la plus proche du fond mesuré) si l'élément n'en a pas et qu'aucun `raw` ne fixe ses couleurs. `fits` propose `row … wrap`, puis `switch at <largeur du contenu>` ; pour un enfant trop large qui porte une classe, `max L` au lieu de `width L`, ou un `min` abaissé ; pour un texte insécable, `truncate`. La sonde mesure pour cela l'enfant trop large et la largeur du contenu. Relever `switch at`, réduire `grid min` ou ajouter `measure` ne sont **pas** proposés : un *switcher* passe toujours à la ligne, `grid min` se compile en `min(MIN, 100%)` et `measure` est une largeur maximale, donc aucun ne supprime un débordement. Sans correction, le message désigne la cause probable (`raw`, CSS de la page, élément sans classe). Les corrections de `policy` portent un `result` (`m = 8px`).
  4. **Position des diagnostics de rendu** : la déclaration que modifie la première correction quand elle appartient à l'élément fautif (`pad`, `text`, `row`), sinon l'élément (map), comme dans l'exemple du doc 04 §5.
  5. **Rapport** : clés des diagnostics dans l'ordre du doc 04 §5 ; tri par points de code (et non `localeCompare`, qui dépend de la langue du système) ; `summary.relaxed` (règle, propriétaire, raison, position) et une ligne `relaxed …` au format texte ; `--max-errors` doit être un entier ≥ 0 (code 2 sinon) ; format texte en trois lignes au plus (mesure et lieu en ligne 2 pour les garanties de rendu, première correction en ligne 3, ou le message s'il n'y en a pas).
  6. Libellés : une correction de remplacement nomme le mot remplacé (`Replace stak with stack`).
  7. **Défaut trouvé par la boucle** : un paramètre de thème invalide (`mood vivd`, `VRN300`) faisait planter la génération du thème (exception). `themeParams` ignore désormais les déclarations qui ne respectent pas le schéma (déjà signalées) et garde la valeur par défaut.
- **Raison** : critère de J6 (doc 06 §5) et principe 6 (erreurs localisées, mesurées, avec une correction applicable) ; options les plus simples qui gardent la première suggestion directement applicable ; déterminisme du rapport (principe 11) ; la raison d'un `relax` doit figurer dans le rapport (doc 03 §1).
- **Docs touchés** : 03 §1, 04 §4 (points 5 et 7, table des suggestions) et §5, 06 §6.1, 07 (questions 21 à 23), 08 §4.

## D-048 — Choix d'implémentation de J7 (mode intégration)
- **Date** : 2026-12-19
- **Décision** :
  1. **Chemin de `theme from`** : relatif au fichier `.vrn` qui le déclare, comme `use`. Fichier introuvable ou illisible : `VRN302` à la position du chemin, et la compilation s'arrête (code 1, la famille `VRN3xx` n'étant pas une erreur d'usage).
  2. **Lecture des tokens** (`src/theme/tokens.ts`) : DTCG avec `$type` hérité des groupes, alias `{a.b}` résolus (un alias prend le type du token visé), valeurs objet du format 2025 et listes de polices ; un alias cassé ou cyclique n'invalide que son token, signalé seulement s'il est mappé. `css-vars` : la première déclaration de chaque propriété fait foi, les `var()` (avec repli) sont résolus pour les mesures, la couche thème émet `var(--x)`. Le type d'un token sans `$type` se déduit de sa valeur.
  3. **`map`** : le dernier `map` d'une même cible l'emporte ; un joker ne vise qu'une échelle entière et une échelle entière exige un joker (`VRN201`, vérifié par le schéma) ; erreurs de token (absent, avec le nom le plus proche en correction ; non résolu ; type incompatible ; source qui ne correspond pas au format) en `VRN302` à la position de la source.
  4. **Dérivations** : `color-mix(in oklch, …)` entre variables `--v-surface-*`, comme au doc 05 §2.1 ; `raised` reprend `base` ; `sunken`, `inverse` et `accent` recalculent `muted` et les bordures et reprennent les rôles colorés de `base`. **Repli** : une valeur dérivée qui manque sa cible sur sa surface devient le texte de la surface ; seules les valeurs du design system (rôles mappés sur `base`, texte des surfaces) peuvent produire `VRN304`, un avertissement par rôle avec la mesure la plus défavorable, à la position du `map`.
  5. **Cible de contraste** de l'import : 4.5, ou le `contrast` de la `policy` s'il est plus strict. `VRN305` ne s'applique pas à un thème importé.
  6. **`VRN303`** : rôles requis (`bg`, `fg`, `accent`) à la position de `theme from` ; rôles sémantiques et crans utilisés par les styles ou par un seuil `text >= <cran>`, au premier usage. Candidats : même type et nom de la même famille ; quand un seul se détache, la correction insère le `map` en fin de bloc. Les polices ne produisent jamais `VRN303` (`inherit` sans `map`) ; `--v-radius-full` vaut `9999px` par défaut ; pas de rampe `--v-gray-*` ; aucune variable pour un cran ou un rôle sémantique non mappé.
  7. **Intégration sans `theme from`** : thème généré, valeurs claires seulement, variables `--v-*` uniquement (le `VRN900` provisoire de J3 est retiré ; `theme from` en mode création reste refusé par `VRN900`).
  8. **`VRN212`** : positionné sur le mot-clé `page`, avec une correction qui supprime le bloc.
  9. **Test de non-régression** (`tests/render/integrate.test.ts`) : capture pleine page avec et sans `vernis.css` (requête remplacée par une feuille vide), masques Playwright sur les racines des composants et les éléments des `target` ; les éléments masqués reçoivent dans les deux captures la taille mesurée avec `vernis.css`. Comparaison des PNG octet par octet, puis pixel par pixel par un petit décodeur (`node:zlib`) : **aucune nouvelle dépendance**. Un test vérifie que la comparaison détecte une modification du site.
  10. **Défaut trouvé en route** : `vernis audit` lancé dans le dossier d'un projet signalait toutes les classes `v-*` comme inconnues (`VRN403`), faute de map ; `known-classes` ne s'applique plus sans programme compilé.
- **Raison** :
  - Points 1 à 3 : options les plus simples, cohérentes avec `use` et avec la boucle de travail des agents (une erreur de `map` se corrige seule quand c'est possible, principe 6).
  - Point 4 : « signalé, jamais modifié » (doc 05 §2.2) vise les valeurs du design system ; les valeurs que Vernis dérive lui-même doivent rester lisibles (principe 3, défauts sûrs) sans produire d'avertissements que l'humain ne peut pas corriger dans ses tokens.
  - Point 7 : un site sans tokens doit pouvoir adopter Vernis sans reset ni `color-scheme` (principe 10) ; c'est un choix de produit, soumis à l'humain (doc 07, question 24).
  - Point 9 : sans figer la taille des éléments masqués, la hauteur propre de la fonctionnalité décale le pied de page et rend la comparaison impossible sur la page qui la contient (vérifié : 6 largeurs sur 6 échouent) ; la figer isole exactement ce que vérifie le critère, le rendu du site hors de la fonctionnalité et des `target`.
- **Docs touchés** : 02 §2, 04 §3.2, §4 et table des suggestions, 05 §1, §2, §2.1 et §2.2, 06 §5 (J7) et §7, 07 (questions 24 à 27).

## D-049 — Choix d'implémentation de J8 (*skill* agent)
- **Date** : 2026-12-19
- **Décision** :
  1. **Génération** : `src/skill/generate.ts` exporte `generateSkill()` (fonction pure) et écrit `skill/vernis-authoring/SKILL.md` quand il est lancé par `npm run skill`. Sont dérivés du schéma : les blocs de premier niveau et les éléments de bloc (`TOP_KEYWORDS`, `ITEM_KEYWORDS`), les états, les signatures (`usage`) et les résumés (`summary`) de chaque mot-clé v0 par contexte, les échelles et les unités, les formats de tokens, les règles relâchables, le jeu intégré de garanties (`builtinSet`), le préfixe par défaut, les codes de sortie de la CLI et les titres des codes de diagnostic (`CATALOG`). La prose (but, boucle « check puis corriger », `relax` avec une vraie raison, `raw` en dernier recours, modes création et intégration en une ligne) et l'exemple sont de courts gabarits dans le générateur. Les mots-clés v1 (`since: 1`, `when`) n'y figurent pas.
  2. **Notation compacte** : les signatures d'un même contexte qui ne diffèrent que par le mot-clé partagent une ligne (`body|display|mono system|"<font name>"`, `text|space|radius|surface|color only <values…>`) ; les formes déjà présentes dans le jeu intégré ne sont pas répétées. Le vocabulaire de style est un bloc de code, une signature par ligne suivie de son résumé en commentaire.
  3. **Schéma** : les formats de `theme from` (`TOKEN_FORMATS`, `TOKEN_FORMATS_V1`) passent de `src/resolve/validate.ts` à `src/schema/keywords.ts`, pour que la *skill* les importe ; onze résumés de mots-clés de style sont raccourcis (ils ne servent qu'à la documentation et à la *skill*).
  4. **Choix imposés par le budget** : pas d'exemple par mot-clé (signature et résumé suffisent, l'exemple complet montre l'usage), 8 codes fréquents au lieu du catalogue, aucun détail sur `use`, `map`, les variables `--v-*`, les crans en px, la configuration ni les options de la CLI. La liste est au doc 07 (question 28).
  5. **Tests** (`tests/unit/skill.test.ts`) : le fichier commité est identique à la régénération (octets, LF) ; en-tête Agent Skills valide (`name` en minuscules, chiffres et tirets, 64 caractères au plus, égal au nom du dossier ; `description` d'une ligne, scalaire YAML simple, 1 024 caractères au plus, qui dit quand s'en servir) ; l'unique bloc `vrn` est l'exemple et compile sans **aucun** diagnostic, et les classes de la ligne HTML existent dans la map ; la boucle est décrite ; chaque mot-clé v0, bloc, état, valeur d'échelle, format de tokens et règle relâchable apparaît ; aucune fonctionnalité v1 n'apparaît comme code.
  6. **Budget** : avec `ANTHROPIC_API_KEY`, le test appelle `POST /v1/messages/count_tokens` avec le `fetch` de Node (modèle `claude-opus-5-5`, `anthropic-version: 2026-10-21`, la *skill* en un message utilisateur) et exige moins de 2 000 tokens ; sans clé, ce test est sauté et l'estimation `caractères / 3.5` doit rester ≤ 1 800. Pas de SDK Anthropic : une dépendance pour une branche de test facultative contredirait la règle « toute dépendance est une décision » sans rien apporter. Taille à J8 : 5 739 caractères, environ 1 640 tokens estimés.
- **Raison** : critère de J8 (doc 06 §5 et §9) ; principe 12 (moins de 2 000 tokens) et règle de la source unique (doc 08 §3) : une signature ou un code modifié dans le schéma change la *skill* à la prochaine régénération, et le test « à jour » oblige à la commiter. Le message « ne laissez jamais `"<reason>"` » répond en partie à la question 23 du doc 07.
- **Docs touchés** : 06 §5 (J8) et §9, 07 (questions 9, 28 et 29), 08 §3.

## D-050 — Choix d'implémentation de J9 (expériences)
- **Date** : 2026-12-19
- **Décision** :
  1. **`vernis audit` et la configuration** : avec une configuration dont le fichier `entry` existe, `audit` lit et résout le programme (étapes 1 à 4 : `use`, thème généré ou importé, garanties effectives), sans compiler ni injecter de CSS, et applique à chaque élément le jeu de `page` : les `defaults`, puis le plancher de la `policy` (`text >= 14px` est alors mesuré sur tout le site ; un seuil en cran se calcule sur le thème du programme). Sans configuration, ou si `entry` n'existe pas encore (on audite avant d'écrire le premier `.vrn`), c'est le jeu intégré avec le thème par défaut. Une erreur qui arrête la résolution arrête `audit` (code 2 pour une erreur d'usage). `summary.rules` vaut `"built-in"` ou le chemin de `entry`. Les `ensures` des composants ne s'appliquent pas (pas de map pour rattacher les éléments), ni `known-classes`. Côté code, `build()` est scindé : `prepare()` (programme, thème, garanties) est partagé par `build` et `audit`.
  2. **Comparaison de non-régression** : la logique du test de J7 (captures avec et sans `vernis.css`, masques figés à la taille mesurée) passe de `tests/render/` à `src/check/regression.ts`, et le décodeur PNG à `src/util/png.ts`, pour que E3 la réutilise depuis `dist/` sans la recopier. Module interne : aucune commande ni option de la CLI n'est ajoutée (la question 27 du doc 07 reste ouverte).
  3. **Paquet des expériences** : `experiments/package.json`, séparé de celui de Vernis, avec `@tailwindcss/cli` et `tailwindcss` en version exacte 4.3.5, pour rendre les versions Tailwind de E1 et E2. Ce n'est pas une dépendance de Vernis ; le `package.json` racine ne change pas. Les scripts sont en `.mjs` (pas de compilation) et importent `dist/` et `playwright` du dépôt. `experiments/lib.mjs` regroupe ce que partagent E2 et E3 ; `experiments/launch.mjs`, seul script qui lance des agents (`claude -p`), n'affiche que les commandes sans `--approved`.
  4. **E1** : sans clé, `caractères / 3.5` (règle du doc 06 §9), plus un décompte en morceaux lexicaux comme contrôle ; seules les sources écrites par l'agent sont comptées (HTML, feuille de style ou `.vrn`, `input.css`, configuration), avec la part style à part (feuille de style ou `.vrn`, plus le contenu des attributs `class`) ; la *skill* est comptée une fois par session, avec le nombre de pages qui l'amortit. Six captures PNG (environ 760 Ko) sont commitées comme preuve de rendu comparable.
  5. **E2** : chaque exécution a lieu dans un dossier hors du dépôt (l'agent ne lit ni Vernis ni les autres exécutions) ; la seule boucle de retour est `node check.mjs`, dont chaque appel est noté (une itération) ; en Tailwind, elle compile et prend des captures à 375 et 1 440 px, en clair et en sombre. La mesure recompile le CSS livré puis lance `audit` avec le **même** jeu (intégré, six largeurs, clair et sombre) pour les deux technos, sans lire la configuration de l'agent. Les violations sont rapportées en diagnostics groupés et en occurrences (élément × largeur × mode), l'unité de comparaison, car le regroupement par sélecteur dépend du nommage des classes. Le brief exige accessibilité, mobile et mode sombre sans seuils chiffrés.
  6. **E3** : une copie de `examples/ds-integration` par fonctionnalité ; violations de `policy` = `VRN600` à `VRN602` et `VRN211` du dernier `check` (erreurs de rendu à part), plus celles rencontrées pendant les itérations ; régressions = couples (page existante, largeur) qui diffèrent ; empreintes des fichiers protégés prises à la préparation.
- **Raison** :
  - Point 1 : le doc 05 §6 promettait les valeurs de la `policy` ; `audit` les ignorait, ce qui aurait faussé E2 et l'usage « mesurer avant d'adopter » (principe 2 : les règles du design system sont la loi). Option la plus simple : réutiliser la résolution existante, et retomber sur le jeu intégré quand il n'y a pas encore de source.
  - Point 2 : règle de la source unique ; copier la comparaison dans un script aurait fait diverger le critère de J7 et la mesure de E3.
  - Points 3 à 6 : protocole du doc 06 §8 et de [D-036](decisions.md) ; aucune exécution payante sans accord ; comparaison équitable entre technos (mêmes règles, même boucle de retour comptée, unité indépendante du nommage).
- **Docs touchés** : 04 §4, §5 et §6 ; 05 §6 ; 06 §8 et §10 ; 07 (questions 30 à 33) ; `experiences.md` ; `README.md` ; `experiments/README.md`.

## D-051 — Corrections de la revue v0 : mesure sur l'état stable, serveur robuste, exécutions isolées (R-001, R-005, R-021)
- **Date** : 2026-12-19
- **Décision** :
  1. **Mesure sur l'état stable** (R-001) : quand `inject` est vrai, le CSS compilé n'est plus ajouté après `load` (`addStyleTag`) mais par un script d'initialisation de la page (`addInitScript`), qui l'ajoute en fin de `<head>` dès que le document est analysé (`DOMContentLoaded`), avant le premier rendu, sauf si la page lie le fichier `out`. Puis, après `document.fonts.ready` et **avant toute mesure** (sonde, axe-core, captures), que le CSS soit injecté ou lié, les transitions et animations finies sont terminées (`Animation.finish()`, état final) et les animations infinies annulées (`cancel()`, état initial), comme `animations: "disabled"` de Playwright, puis on attend deux images. Les mesures ne dépendent donc ni du moment où le CSS arrive, ni des transitions de `interactive`, ni des animations propres de la page.
  2. **Indication sans correction de `contrast`** (R-001) : si l'élément déclare déjà une `surface` (autre que `none`), le message ne lui conseille plus d'en ajouter une ; il dit que les couleurs mesurées ne sont pas celles compilées, et invite à chercher le CSS de la page qui les remplace et à vérifier que la page charge le CSS (lien vers `out`, ou `"inject": true`).
  3. **Serveur local** (R-005) : une URL mal encodée (`/%E0%A4%A`) reçoit `400` ; toute autre erreur d'une requête reçoit `500` ; une erreur de connexion ferme la socket. Aucune erreur d'une requête ne peut arrêter `check` ni `audit`.
  4. **Exécutions isolées de E2 et E3** (R-021) :
     - `prepare.mjs` refuse un dossier d'exécutions dans le dépôt et crée à côté des dossiers d'exécution un dossier `.tools/` : une copie de `dist/` (sans les *source maps*, qui pointent vers les sources) et des dépendances de production de Vernis (`vernis/`), et une copie de Tailwind (`tailwind/`, E2). Le `check.mjs` de chaque exécution ne nomme que `../.tools/…` (chemin relatif) ; le lien `node_modules` des exécutions Tailwind vise `.tools/tailwind/`. La préparation (et le lanceur) vérifient qu'aucun fichier d'une exécution ne contient le chemin du dépôt.
     - `launch.mjs` lance chaque agent avec le dossier d'exécution comme répertoire de travail et les options de Claude Code 2.1.353 : `--restricted` (outils de fichiers confinés au répertoire de travail, fichiers de réglages utilisateur et projet ignorés, outils de commande retirés sauf ceux de `--tools`), `--tools Read,Write,Edit,Glob,Grep,Bash`, `--allowedTools` avec `Bash(node check.mjs)` seul, `--permission-prompts none` (toute autre commande, qui demanderait une autorisation, est refusée), `--strict-mcp-config` (aucun serveur MCP), `--disallowedTools` sur `.exp/` et `check.mjs` (l'agent ne lit pas les métadonnées et ne modifie pas sa boucle de retour). Nouvelles options du lanceur : `--only <exécution>` (un seul dossier, pour un premier essai) et `--max-budget-usd`.
- **Raison** :
  - Points 1 et 2 : principe 1 (le rendu réel fait foi) ; une mesure prise au milieu d'une transition n'est pas le rendu que voit l'utilisateur, et un faux `VRN500` sans correction applicable bloque la boucle de l'agent (principe 6). Injecter tôt supprime la cause pour le CSS de Vernis ; terminer les animations couvre aussi les pages qui lient le CSS et leurs propres animations. Émuler `prefers-reduced-motion` aurait changé les conditions du rendu.
  - Point 3 : CLAUDE.md (pas d'exception pour une erreur de l'utilisateur) et doc 04 §5 (sortie JSON toujours valide).
  - Point 4 : D-050 affirmait que l'agent ne lit ni Vernis ni les autres exécutions sans que rien ne le garantisse ; copier ce qu'exécute la boucle de retour et confiner les outils est l'option la plus simple qui ne dépend que des options documentées du CLI. Les options n'ont pas pu être essayées sans exécution payante : un premier lancement approuvé avec `--only` sur un seul dossier les vérifiera (doc 07, question 34). `--safe-mode` et `--bare` ne sont pas utilisés : le premier désactive les *skills* du projet (condition de E2), le second impose une clé d'API.
- **Docs touchés** : 03 §3.3 ; 04 §4 (points 3 et 7, table des suggestions) et §7 ; 06 §8 ; 07 (questions 34 et 35) ; `experiences.md` ; `experiments/README.md` ; `retour-revue-v0.md` (suivi).

## D-052 — Les éléments masqués visuellement ne sont pas mesurés
- **Date** : 2026-12-19
- **Décision** : `fits`, `tap` et `text >=` ignorent les éléments masqués visuellement : l'élément ou un ancêtre a un `clip-path: inset(…)` dont les retraits se rejoignent, un `clip: rect(…)` sans surface (élément en `absolute` ou `fixed`), ou une boîte d'au plus 1 × 1 px qui masque son débordement (`overflow` autre que `visible`). La règle vaut pour `check` et pour `audit` (même mesure, `src/check/probe.ts`). L'état `:focus` d'un lien d'évitement n'est pas mesuré en v0.
- **Raison** : principe 1 (le rendu réel fait foi) : rien de ces éléments n'est à l'écran, leur taille ou leur débordement n'est pas un défaut. Dans E2, ces faux positifs faisaient 22 des 62 violations des pages Tailwind (le lien d'évitement compté en `tap` à 1 × 1 px, la `caption` et le `thead` `sr-only` en `fits`), et un agent Vernis qui aurait écrit un lien d'évitement aurait été bloqué par un `VRN503` sans correction possible (principe 6). Option la plus simple : reconnaître les trois formes courantes du motif `sr-only` (Tailwind v4, `clip` classique, boîte de 1 px) plutôt que de calculer la zone visible de chaque élément. axe-core exclut déjà ces éléments de `color-contrast`.
- **Docs touchés** : 03 §3 (taille de texte), §3.1, §3.2 et §3.5 (nouveau) ; 07 (question 37, tranchée) ; `experiences.md` ; fixture `fixtures/tap/visually-hidden`.

## D-053 — L'anneau de focus est posé sur la surface dont il prend la couleur (R-002)
- **Date** : 2026-12-19
- **Décision** : l'anneau de focus garde sa couleur (`var(--v-accent)`, le rôle `accent` de la surface courante) mais change de place selon l'élément : hors de l'élément, décalé de `2px`, quand l'élément ne peint pas de surface ; dans l'élément, décalé de `-4px`, quand il en peint une. Le décalage vient d'une propriété enregistrée **non héritée**, `@property --v-ring-offset { syntax: '<length>'; inherits: false; initial-value: 2px }`, émise en tête de `vernis.css` (hors couche) seulement si un élément est `interactive` ; `surface S` la pose à `-4px` sur son propre élément, `surface none` la remet à `initial` ; `interactive` écrit `outline-offset: var(--v-ring-offset)`.
- **Raison** : principe 3 (garanties par construction) et WCAG 1.4.11. Sur `surface accent`, le rôle `accent` vaut le texte de l'accent (souvent le blanc), et l'anneau décalé vers l'extérieur tombait sur le fond du parent : contraste 1,04 sur le bouton du hero de `landing`, 1,14 sur les boutons de `ds-integration`. Placé dans l'élément, l'anneau est entouré par la surface de l'élément, contre laquelle le générateur de thème garantit déjà le rôle `accent` (ou retombe sur `fg`). Une propriété non héritée rend le choix indépendant de l'ordre des déclarations, des variantes et des états, sans que le compilateur ait à connaître la surface du parent ; c'est plus simple qu'une variable `--v-ring` qui suivrait la surface englobante (impossible à lire en CSS depuis l'élément qui la redéfinit) ou qu'un double anneau qui occuperait `box-shadow`, déjà utilisé par les surfaces. `@property` est pris en charge par les navigateurs visés (D-030).
- **Docs touchés** : 03 §3 (`focus-visible`) ; 04 §2.1 (« Focus ») et §3.3 (`interactive`) ; test `tests/render/focus-ring.test.ts` (contraste ≥ 3 de chaque anneau des deux exemples, en clair et en sombre) ; `retour-revue-v0.md` (suivi).

## D-054 — Le sélecteur d'un `target` est validé (R-003)
- **Date** : 2026-12-19
- **Décision** : à la validation, le sélecteur d'un `target` doit être une liste de sélecteurs complète : non vide, sans `{`, `}` ni `;` hors des chaînes entre guillemets, sans commentaire, et analysable par Lightning CSS (`<sélecteur> {}`). Sinon, `VRN201` à la position de la chaîne ; quand le sélecteur est suivi de déclarations et que ce qui précède le premier `{`, `}` ou `;` est un sélecteur valide, la correction ne garde que lui. Le vérificateur est `src/resolve/selector.ts`.
- **Raison** : principes 2 et 7, doc 05 §4. Le sélecteur est imprimé tel quel, hors couche : `target ".x { background: #f0f; outline: none } .y" { pad m }` compilait sans diagnostic, même avec `raw max 0`, et le CSS glissé échappait à `raw max`, `only-theme-values`, `reduced-motion` et `focus-visible`. Un sélecteur invalide donnait `VRN903` (« Internal error », réservé aux bugs) sans position. Lightning CSS seul ne suffit pas : le texte injecté forme du CSS valide (deux règles), d'où le contrôle de structure avant l'analyse.
- **Docs touchés** : 05 §4 ; fixtures `schema/target-selector-injection` et `schema/target-selector-invalid` ; `retour-revue-v0.md` (suivi).

## D-055 — Une restriction de la `policy` s'applique aux valeurs littérales (R-004)
- **Date** : 2026-12-19
- **Décision** : une échelle restreinte par `only` dans la `policy` refuse aussi les valeurs littérales, que le composant ait écrit `relax only-theme-values` ou non : `VRN600`, avec en correction le cran permis le plus proche de la valeur (en px pour `space`, `text` et `radius`, en OKLCH pour les rôles). Ce diagnostic remplace `VRN400` pour cette valeur, puisque relâcher `only-theme-values` n'y changerait rien. Sur une échelle non restreinte, une valeur littérale relâchée reste compilée telle quelle. La correction de `VRN400` ne propose plus de valeur que la `policy` refuserait (hors de `only`, ou réservée à d'autres composants).
- **Raison** : principe 2 (« Une politique ne peut pas être assouplie par un composant ») ; doc 03 §1, point 4. Le doc 03 disait à la fois qu'une restriction « s'applique partout » (§5) et qu'une valeur littérale relâchée « est compilée telle quelle » (§3) : c'est la règle du design system qui l'emporte. L'autre option de la revue (`VRN211` dès qu'un `relax only-theme-values` coexiste avec une restriction) aurait aussi refusé les littéraux des échelles non restreintes, sans proposer de correction.
- **Docs touchés** : 03 §5 ; fixture `policy/relaxed-literal` ; tests de `tests/unit/guarantees.test.ts` ; `retour-revue-v0.md` (suivi).


## D-056 — Le déterminisme entre systèmes est vérifié par une CI sur trois OS
- **Date** : 2026-12-20
- **Décision** : une CI GitHub Actions (`.github/workflows/ci.yml`) lance `typecheck`, `test:unit` et `build` sous Ubuntu, macOS et Windows (Node 22), puis `scripts/determinism.mjs` : le CLI compilé construit les deux exemples, normalement et avec `--minify`, deux fois chacun ; le script échoue si deux constructions diffèrent, si une sortie contient un CR ou une map un `\`, ou si la sortie normale diffère des instantanés commités (`tests/unit/__snapshots__/<exemple>/`). Il écrit les empreintes SHA-256 des huit fichiers ; une dernière tâche compare les empreintes des trois OS et échoue à la moindre différence. Les tests de rendu (`test:render`) ne tournent pas en CI en v0.
- **Raison** : doc 06 §10 (« à l'octet près, y compris entre Windows, macOS et Linux ») ; seul Windows était vérifié. Comparer à l'instantané commité vérifie déjà chaque OS contre la même référence ; la comparaison des empreintes couvre en plus la sortie `--minify`, qui n'a pas d'instantané. Aucune dépendance npm ajoutée : le script n'utilise que Node. Les tests de rendu dépendent des polices et de Chromium de chaque système ; leur stabilité en CI est une question à part (doc 07).
- **Docs touchés** : 06 §10 ; 07 (question 39) ; `README.md`.

## D-057 — `audit` sert les pages hors de `root` depuis leur dossier commun
- **Date** : 2026-12-20
- **Décision** : pour `vernis audit`, si une page donnée par `--pages` (ou, sans configuration, une page quelconque) est hors de `root`, le serveur local sert depuis le dossier le plus profond qui contient toutes les pages et les fichiers existants qu'elles citent par un `href` ou un `src` relatif. Les chemins absolus (`/css/site.css`), les URL et les fichiers absents ne comptent pas. Les pages de `pages` d'une configuration restent soumises à `root` (`VRN900`), comme pour `check`. La fonction est `auditRoot` (`src/check/pages.ts`).
- **Raison** : recette locale du 20 décembre 2026. `vernis audit --pages "C:/…/site/*.html"` lancé depuis un autre dossier répondait `VRN900 … Change "root" in the configuration`, alors qu'il n'y avait pas de configuration à changer, ou que celle du dossier courant concernait un autre projet. `audit` sert justement à mesurer un site existant, souvent ailleurs que le projet (doc 05 §6). Le dossier commun des seules pages ne suffit pas : une page qui charge `../dist/vernis.css` le recevait en `403`, et `audit` signalait des défauts dus au CSS manquant. Inclure les fichiers cités est l'option la plus simple qui donne le même résultat que depuis le dossier du site, sans servir un dossier plus large que nécessaire.
- **Docs touchés** : 04 §4 ; test `tests/unit/pages.test.ts`.

## D-058 — `vernis init` écrit une page de départ
- **Date** : 2026-12-20
- **Décision** : `vernis init` écrit aussi `index.html`, une page minimale qui lie `dist/vernis.css` et utilise `v-shell` et `v-button`, si le dossier ne contient aucun fichier `.html`. Sinon, il n'écrit pas de page : le `*.html` de la configuration trouve déjà les pages existantes. Il n'écrase jamais un fichier. Le message suivant devient `Next: run "vernis check", then write your components and pages.`
- **Raison** : recette locale. Juste après `init`, le premier `check` échouait sur `VRN901` (aucune page), et rien n'indiquait comment écrire une page qui utilise les classes générées. Avec la page de départ, le premier `check` est vert et montre la convention de nommage des classes (principe 6 : la boucle doit être fluide dès le premier pas).
- **Docs touchés** : 04 §6 ; `README.md` ; tests de `tests/unit/cli.test.ts` et `tests/render/check.test.ts`.

## D-059 — `color` dans un bloc de style propose `text <rôle>`
- **Date** : 2026-12-20
- **Décision** : `color`, mot-clé de `policy`, écrit dans un bloc de style (composant, partie, variante, état, `target`) produit toujours `VRN209`, mais le message explique qu'une couleur de texte est un rôle de `text` et qu'un fond vient de `surface`, et la correction remplace la déclaration : `color danger` → `text danger` ; `color #ff0000` → `text <rôle du thème le plus proche>`, calculé comme pour `VRN400` (distance OKLCH au rôle sur `base`). La table des mots-clés concernés, `STYLE_INSTEAD`, est dans `src/schema/keywords.ts`. Le rôle le plus proche d'une couleur littérale est calculé dans `src/build.ts` quand la validation s'arrête, car le validateur ne connaît pas le thème.
- **Raison** : recette locale. `part item { text l; color #ff0000 }`, une habitude de CSS, donnait seulement « `color` is not allowed in a part. It is allowed in: a policy block. », sans correction : un agent ne pouvait pas en sortir seul (principe 6, doc 04 §5). Proposer `text #ff0000` aurait fait apparaître ensuite `VRN400` : il fallait une correction en une seule étape, conforme à la boucle fermée de J6. Deux `text` dans un même bloc sont permis et se complètent, donc la correction ne touche que la déclaration fautive.
- **Docs touchés** : 04 §5 (corrections) ; fixtures `schema/color-in-part` et `schema/color-literal-in-part`.

## D-060 — Les liens prennent le thème, pas le bleu du navigateur
- **Date** : 2026-12-20
- **Décision** : le reset du mode création ajoute deux règles. `:where(a) { color: var(--v-accent); text-underline-offset: 0.15em }` : un lien du texte courant prend le rôle `accent` de la surface où il se trouve, et reste souligné. `:where(a[class^="<préfixe>"], a[class*=" <préfixe>"]) { color: inherit; text-decoration: none }` : un lien qui porte une classe du programme (un bouton, un lien de navigation) est stylé par son composant, sans soulignement. Le mode intégration n'a pas de reset et n'est pas touché.
- **Raison** : premier essai avec un agent (doc 07, §« premier essai »). Les liens gardaient le bleu `#0000EE` du navigateur. Son contraste suffit sur fond blanc (9,4), donc `check` passait, mais la couleur sortait du thème, et aucun mot du vocabulaire ne permettait de retirer le soulignement d'un lien de navigation. Le rôle `accent` est garanti contre chaque surface par le générateur (principe 3), et le soulignement garde le lien reconnaissable sans la couleur seule (WCAG 1.4.1). Distinguer les liens par la présence d'une classe du programme évite un nouveau mot-clé. Le sélecteur `:where()` laisse la priorité à tout style de composant.
- **Docs touchés** : 04 §3.1 ; *skill* ([D-062](#d-062--la-skill-dit-que-le-vert-est-un-plancher)) ; test `tests/render/links.test.ts` ; instantanés des exemples.

## D-061 — `state expanded` suit aussi `<details open>`
- **Date** : 2026-12-20
- **Décision** : `state expanded` produit `[aria-expanded="true"], [open]`.
- **Raison** : premier essai avec un agent. Une FAQ écrite avec `<details>`, l'élément natif, sans JavaScript, ne recevait pas le style de l'état ouvert, qui ne suivait que `aria-expanded`. `open` n'existe que sur `<details>` et `<dialog>`, deux éléments dont c'est bien l'état « déplié ».
- **Docs touchés** : 02 §6 (états) ; 04 §3.3 ; test `tests/render/links.test.ts`.

## D-062 — La *skill* dit que le vert est un plancher
- **Date** : 2026-12-20
- **Décision** : la *skill* ajoute quatre consignes :
  1. la boucle a une 4e étape : un code de sortie 0 est un plancher, il faut regarder les captures `--screenshots` (320 et 1440 px) avant de déclarer la page finie ;
  2. `fonts` ne fait que nommer une police : la page la charge ;
  3. `stack` étire ses enfants : `stack align start` garde les badges étroits ;
  4. un `<a>` nu prend l'accent et reste souligné ; un `<a>` avec une classe du programme prend le style de son composant.

  La *skill* passe de 5 739 à 6 022 caractères (environ 1 720 tokens estimés).
- **Raison** : premier essai avec un agent. `check` était vert alors que la page avait des défauts visibles, trouvés seulement sur les captures ; l'agent l'a fait de lui-même, la *skill* doit en faire la règle. Les trois autres consignes répondent aux trous qu'il a rencontrés, sans nouveau vocabulaire. Le texte reste sous le budget estimé, mais la marge est faible au pire cas de la revue (3 caractères par token : 2 007) : la mesure par l'endpoint devient nécessaire (doc 07, question 29).
- **Docs touchés** : `skill/vernis-authoring/SKILL.md` (régénérée) ; 06 §10 ; 07 (questions 29, 40 à 43) ; `README.md`.

## D-063 — Un bouton du programme perd l'aspect du navigateur
- **Date** : 2026-12-20
- **Décision** : le reset du mode création ajoute `:where(button[class^="<préfixe>"], button[class*=" <préfixe>"]) { background: none; border: 0; padding: 0; color: inherit; text-align: inherit }`. Un `<button>` sans classe du programme garde l'aspect du navigateur.
- **Raison** : même cause et même règle que pour les liens ([D-060](#d-060--les-liens-prennent-le-thème-pas-le-bleu-du-navigateur)). Dans `examples/landing`, les questions de la FAQ, des `<button>` stylés par une partie sans `surface`, s'affichaient en boutons gris natifs, centrés, bordés, en clair comme en sombre. `check` était vert, car le contraste suffisait. Un élément de composant doit partir nu, comme les autres : son composant lui donne une surface (`surface …`) s'il en veut une. Le `padding: 0` laisse les garanties `tap` mesurer la taille que le composant déclare, pas celle du navigateur.
- **Docs touchés** : 04 §3.1 ; test `tests/render/links.test.ts` ; instantanés.

## D-064 — `examples/landing` corrigé de ses défauts visibles
- **Date** : 2026-12-20
- **Décision** : l'exemple de démonstration est corrigé des défauts visibles sur ses propres captures, à 1440 px en sombre comme à 320 px en clair, alors que `check` était vert :
  - **hero** : le texte et les boutons sont regroupés dans une partie `body { stack gap l }`, au lieu d'un `<div>` sans mise en page où ils se touchaient ;
  - **tarifs** : `plan` devient `stack gap m align start`, donc le badge « Most popular » et les boutons gardent leur largeur naturelle ; « Choose Pro » utilise une nouvelle variante `button--on-accent` (`surface base; text m accent`), visible sur la carte d'accent (doc 07, question 31) ;
  - **FAQ** : `<details>` et `<summary>` remplacent les `<div aria-expanded>` et `<button>` sans comportement, ce qui donne une FAQ qui s'ouvre sans JavaScript ; `state expanded` suit `[open]` ([D-061](#d-061--state-expanded-suit-aussi-details-open)) ;
  - **pied de page** : la mise en page s'applique au contenu (partie `inner { row wrap gap l align center justify between }` sur le `v-shell`), et non au pied de page, dont le seul enfant était ce conteneur : la marque, les liens et les mentions étaient empilés à toutes les largeurs. Les liens passent en `row wrap gap m`, et `check` a demandé `pad x xs y s` pour que « Terms » fasse 44 px de large (`VRN503`, correction appliquée telle quelle).
- **Raison** : premier essai avec un agent (doc 07, « premier essai ») : l'agent a trouvé ces défauts sur sa propre page ; notre exemple les avait aussi. C'est la vitrine du projet. Les résultats de E1 restent ceux de la version précédente (voir `experiences.md`).
- **Docs touchés** : `experiences.md` (E1) ; instantanés de `examples/landing`.

## D-065 — Le budget de la *skill* passe à 2 600 tokens mesurés
- **Date** : 2026-12-20
- **Décision** : la *skill* doit faire moins de **2 600 tokens, mesurés par l'endpoint de comptage avec le tokenizer de `claude-opus-5-5`**, au lieu de « moins de 2 000 tokens ». Le test hors ligne estime `caractères / 2.35`, le rapport mesuré sur la *skill* (2,37) arrondi à la baisse, contre la même limite. La clé de l'endpoint se lit dans `.env` (ignoré par git), chargé commande par commande (`node --env-file=.env …`), jamais en variable globale : Claude Code l'utiliserait aussi. Choix de l'humain (option B), parmi : couper la *skill* sous 2 000, réviser le budget, ou un compromis.
- **Raison** : première mesure réelle, le 20 décembre 2026 (l'endpoint de comptage est gratuit) : la *skill* fait 2 543 tokens, et la version de J8 en faisait déjà 2 427 pour 1 640 estimés. La cible de 2 000 reposait sur l'estimation `caractères / 3.5`, fausse de près de 50 % pour un texte fait de signatures (`[gap SPACE]`, `|`, accents graves), avec le tokenizer d'Opus 5.5, qui produit environ 30 % de tokens de plus que les modèles antérieurs (doc de l'API). Couper 550 tokens aurait retiré des signatures ou l'exemple : les agents se seraient trompés plus souvent, et chaque itération en plus coûte plus que les tokens économisés, lus une seule fois par session. Le principe 12 garde son intention (une *skill* courte), avec un nombre mesuré.
- **Docs touchés** : 01 (principe 12) ; 06 §9 et §10 (critère coché) ; 07 (questions 28 et 29) ; `README.md` ; test `tests/unit/skill.test.ts` ; `src/skill/generate.ts`.

## D-066 — E1 est mesurée par l'endpoint de comptage, sur une version figée
- **Date** : 2026-12-20
- **Décision** : `experiments/e1-tokens/count.mjs` mesure les tokens avec l'endpoint de comptage (`claude-opus-5-5`, surcoût d'un message d'un caractère retiré) et garde l'ancienne estimation `caractères / 3.5` en comparaison ; il s'arrête sans clé. La version Vernis mesurée est figée dans `experiments/e1-tokens/vernis/` (la landing du commit `8016b5c`, inchangée jusqu'à `16ad3fc`), puisque `examples/landing` a été corrigé depuis ([D-064](#d-064--exampleslanding-corrigé-de-ses-défauts-visibles)) ; `screenshot.mjs` la vise aussi. La *skill* comptée est l'actuelle, ce que paie une session aujourd'hui.
- **Raison** : l'estimation sous-estimait tous les textes, de 36 à 74 %, et inégalement : les sources CSS et Tailwind et les signatures de la *skill* se découpent plus finement que les sources Vernis. Mesurés : sources −28 % face au CSS et −24 % face à Tailwind (−23 % et −16 % estimés), part style −46 % et −43 % (−41 % et −31 %), *skill* 2 543 tokens (1 640 estimés), amortie en 2 à 3 pages au lieu de 3 à 4. Le verdict de H1 ne change pas (partiellement confirmée), ses chiffres si. Les comptes sont déterministes pour un modèle donné (deux exécutions identiques).
- **Docs touchés** : `experiences.md` (E1) ; 07 (question 33) ; `README.md` ; `experiments/README.md` ; `experiments/package.json` (`e1:count` lit `../.env`).

## D-067 — Constats mineurs de la revue v0 (R-006 à R-027)
- **Date** : 2026-12-20
- **Décision** : les constats mineurs et les suggestions de [`retour-revue-v0.md`](retour-revue-v0.md) sont traités ainsi :
  1. **R-006** : le nom de police est échappé (`\` puis `"`) : `body "Evil\\"` reste une chaîne CSS fermée, au lieu d'un `VRN903` sans position. Fixture `theme/font-backslash`.
  2. **R-007** : `VRN300` devient une erreur d'usage (code 2, pipeline arrêté, rien n'est écrit), comme `VRN201` dont il est la variante pour `theme` et `fonts`. Les autres `VRN3xx` (fichier de tokens, mapping, contraste du design system) gardent le code 1. Un nombre ou une longueur hors de sa plage reçoit en correction la borne la plus proche (`hue 360.5` → `360`). Fixture `theme/hue-out-of-range`.
  3. **R-008** : `base` est borné de 10 à 32 px (rem compris, 1rem = 16px) ; un terme nul de `ratio` est refusé (`VRN201`). Fixtures `theme/base-out-of-range` et `schema/ratio-zero`.
  4. **R-009** : la marge de 0.05 du fond `accent` (D-046, point 8) est reportée au doc 04 §2.2 ; l'organisation réelle du dépôt remplace celle du doc 06 §4 ; l'absence du champ `emit` dans le schéma est consignée au doc 08 §3 (l'émission dépend du thème et des préfixes, et le schéma reste importable sans le compilateur), avec un test qui vérifie que chaque mot-clé admis dans un composant émet du CSS. **Dépendance `@types/culori` 4.0.1** (développement seulement) : les types de `culori`, qui n'en publie pas ; aucune incidence sur la sortie.
  5. **R-010** : quand les couleurs d'une partie viennent du `raw` de son composant (ou de sa variante), `VRN500` le désigne et ne propose plus de `surface`. La correction par surface ne propose plus `raised`, dont l'ombre change plus que les couleurs (et provoquait un `VRN501` voisin). La boucle fermée échoue désormais si un avertissement nouveau apparaît, sauf après une erreur d'usage, qui arrêtait le pipeline avant les étapes qui le produisent. Fixture `contrast/raw-color-on-ancestor`.
  6. **R-011** : la correction de `VRN405` supprime toute la déclaration, jusqu'au `;` (`outline: 0 solid red;`), au lieu de laisser `solid red;`. Fixture `focus-visible/outline-shorthand`.
  7. **R-012** : la seconde passe de la sonde ne fait plus que rattacher les sélecteurs d'axe-core à leur propriétaire. La mesure a montré qu'axe-core prend la plus grande part du temps : `check` ouvre 6 pages à la fois au lieu de 4 (moins sur une machine qui a moins de cœurs). 10 pages × 6 largeurs × 2 modes : de 15,0 s à 12,0 s sur le poste de développement. Le résultat ne dépend pas de ce nombre.
  8. **R-013** : les commentaires d'un bloc `raw` sont ignorés, et seule une vraie règle `@media (prefers-reduced-motion: reduce)` neutralise une transition. Fixture `reduced-motion/comment-only`.
  9. **R-014** : un nom de composant, de partie ou de variante ne contient ni `--` ni `__` (`VRN201`, correction : un seul `-`), sans quoi deux éléments pouvaient produire la même classe en silence. Fixture `schema/class-name-collision`.
  10. **R-015** : un `VRN900` cite le chemin de la configuration relatif au dossier courant, avec des `/`.
  11. **R-016** : `css-budget` départage par points de code (`compareText`, désormais dans `src/util/text.ts`), et non par `localeCompare`.
  12. **R-017** : le contraste annoncé par « Use role fg » est calculé avec le `--v-fg` que la sonde lit sur l'élément, qui tient compte de la surface d'un parent.
  13. **R-018** : `result` de `tap` est la taille que donnent les crans retenus ; le message et `measured` donnent la plus petite largeur et la plus petite hauteur du groupe, dont part la correction ; une largeur fixe (`width LENGTH`) est portée au seuil, puisque le padding ne la fait pas grandir. Fixture `tap/fixed-width`.
  14. **R-019** : test qui compare le catalogue du doc 04 §5 à `CATALOG` (codes et avertissements) ; option interne `executablePath` de `runChecks` (pas une option du CLI) et test de `VRN902` (doc 07, question 20). Les autres manques relevés sont couverts depuis D-051 et D-053 (CSS injecté, `interactive` et `surface` ; couleur de l'anneau) et D-056 (déterminisme entre processus et entre systèmes).
  15. **R-020** : « plus strict » compare aussi le seuil du grand texte : `contrast AA` (3 pour le grand texte) est plus faible que `contrast >= 4.5`. Quand chacun est plus strict quelque part (`AAA` et `contrast >= 5`), le plancher donne le plus grand ratio pour tout texte (`contrast >= 7`).
  16. **R-022** : `npm test` n'appelle plus l'API, même si une clé est définie. La mesure de la *skill* se lance par `npm run skill:tokens` (`VERNIS_COUNT_TOKENS=1`, clé lue dans `.env`).
  17. **R-023** : un chemin absolu dans `use` (`VRN201`) ou `theme from` (`VRN302`) est refusé ; un chemin qui sort du dossier de la configuration donne le nouvel avertissement `VRN213`.
  18. **R-025** : la *skill* ne répète plus `contrast AA|AAA` (« Other forms » donne `contrast AAA`) et dit que `pages` liste les pages vérifiées, qui doivent lier `out`. Elle mesure 2 574 tokens (2 543 avant), sous le budget de 2 600. Les tableaux de E1 gardent la mesure de la version de l'expérience.
  19. **R-026** : une forme d'un autre contexte (`text >= 14px` dans un composant) est signalée avec le contexte où elle s'écrit, et la correction l'entoure de `ensures { … }` quand le bloc l'admet. Fixture `schema/guarantee-outside-ensures`.
  20. **R-027** : au format texte, la troisième ligne d'un diagnostic de rendu sans correction ne répète plus la mesure : elle donne la phrase qui dit où chercher, ou le message entier s'il tient en une phrase.
  21. R-021 et R-024 étaient déjà traités (D-051 et D-058).
- **Raison** : principe 6 (une correction traite la cause, et la boucle le vérifie), principe 11 (déterminisme), et format des diagnostics (doc 04 §5 : position, correction applicable, pas d'erreur interne pour une faute de l'utilisateur).
- **Docs touchés** : 02 §2, §4, §6 et §9 ; 03 §1 et §3 ; 04 §2.2, §4, §5 et §6 ; 06 §4, §9 et §10 ; 07 (question 20) ; 08 §3 ; `retour-revue-v0.md` (suivi) ; `README.md` ; `skill/vernis-authoring/SKILL.md` (régénérée) ; `package.json` (`skill:tokens`) ; `scripts/skill-tokens.mjs`.

## D-068 — En mode intégration, un `target` ne peut pas être global
- **Date** : 2026-12-20
- **Décision** : en mode intégration, chaque sélecteur de la liste d'un `target` doit contenir une classe, un id ou un attribut `data-*`, hors de `:not()` et `:has()` ; un `:is()` ou un `:where()` compte quand chacun de ses sélecteurs en contient un. Le sujet du sélecteur (son dernier composé) ne peut pas être `html`, `body` ni `:root`, même avec une classe (`body.home`). Sinon : nouveau code `VRN214` (schéma, erreur d'usage, code 2), à la position de la chaîne. Quand la liste mêle des sélecteurs ciblés et globaux, la correction garde les sélecteurs ciblés, tels qu'écrits ; sinon il n'y a pas de correction. La règle s'applique après la validation du sélecteur (D-054), sur l'arbre de sélecteurs de Lightning CSS (`src/resolve/selector.ts`), dans l'étape qui connaît le mode (`prepare`, partagée par `build`, `check` et `audit`). En mode création, un `target` global reste permis.
- **Raison** : principe 10 (« en mode intégration, Vernis coexiste avec le CSS existant, sans reset global ni sélecteur global ») ; question 6 de la revue v0. Les règles `target` sont émises hors couche et l'emportent sur le CSS du site : `target "h3"` restylait tous les titres du site, `target "body"` son fond et sa police, ce que le bloc `page` n'a déjà pas le droit de faire en intégration (`VRN212`). Les attributs standard (`href`, `type`, `aria-*`) ne comptent pas, car ils se trouvent sur tout le site ; un attribut `data-*` est un crochet choisi par le site, comme une classe. Le sujet `html`, `body` ou `:root` est refusé même ciblé, parce qu'il style la page entière. Une liste de mots interdits (`*`, `html`, `body`) aurait laissé passer `h3` ou `a[href]`. En mode création, Vernis possède la page : un `target "h3"` y est un choix de l'auteur.
- **Docs touchés** : 02 §2 (`target`) ; 04 §5 (catalogue, 214) ; 05 §1 et §4 ; fixtures `schema/target-global-integrate`, `schema/target-page-integrate` et `schema/target-global-create` ; tests de `tests/unit/selector.test.ts` ; `retour-revue-v0.md` (suivi).

## D-069 — Le vert devient fiable (audit du 21 décembre 2026, A-001 à A-007)
- **Date** : 2026-12-22
- **Décision** :
  1. **A-001** : le point d'entrée du CLI compare des chemins réels (`isMain`, `src/util/main.ts`), pour fonctionner à travers le lien que crée npm (jonction sous Windows). Avant, `npx vernis check` ne faisait rien et sortait en 0. Testé dans un processus séparé.
  2. **A-002** : une page qui ne charge pas le CSS compilé donne l'avertissement `VRN407` en mode création, avec le `<link>` en correction ; en mode intégration, elle est comptée dans `summary.injected`. La mesure continue d'injecter le CSS.
  3. **A-003** : `fits` est mesuré par un balayage, en plus des largeurs configurées : bornes des plages, pas de 80 px, et 1 px de part et d'autre des seuils `@media`. Une seule passe par page, dans le premier mode, sans axe-core.
  4. **A-004** : une seule fonction découpe les listes de sélecteurs (`src/util/selector.ts`) ; elle connaît les échappements et les chaînes. L'autre transformait `.a\,button` en une règle globale sur `button`.
  5. **A-005** : la mesure au repos vérifie que rien n'est survolé, puis le contraste de `state hover`, `focus` et `active` est mesuré en forçant la pseudo-classe, à la plus petite et à la plus grande largeur. Le faux positif décrit par l'audit (bouton survolé en (0, 0) au chargement) n'a pas été reproduit avec Chromium 161 ; la garde est testée en déplaçant la souris. **Corrigé par D-075** : le défaut existe, il est intermittent, et cette garde ne le couvrait pas toujours.
  6. **A-006** : les iframes sont exclues d'axe-core, et `summary.unmeasured` compte les iframes et les racines *shadow DOM* non mesurées.
  7. **A-007** : les règles sur `raw` (`reduced-motion`, `focus-visible`) analysent le bloc avec Lightning CSS (`src/guarantees/raw.ts`) au lieu d'expressions régulières ; la règle `prefers-reduced-motion` doit neutraliser la propriété en cause.
- **Raison** : principe 1. Un agent fait confiance au code de sortie : un vert qui n'a rien vérifié est pire qu'une erreur. Choix validés par l'humain pour A-002, A-003 et A-005. Une plage `fits` sans largeur testée devait seulement être signalée ; la mesurer est plus simple pour l'agent.
- **Docs touchés** : 03 §3, §3.1, §3.3, §3.4 et §4 ; 04 §4, §5 ; 07 (questions 44 et 45) ; fixtures `page-css/*`, `fits/between-viewports`, `fits/range-without-viewport`, `contrast/hover-state`, `contrast/iframe`, `reduced-motion/*`, `focus-visible/*`.

## D-070 — Robustesse et honnêteté du rapport (A-008 à A-015)
- **Date** : 2026-12-22
- **Décision** :
  1. **A-008** : dans un thème généré, aucune taille de texte ne descend sous 0.75rem (12 px), et `base` vaut 12 px au moins (10 avant). Seuil choisi par l'humain.
  2. **A-009** : un `relax` dont la raison est vide, blanche ou `<reason>` donne `VRN210`.
  3. **A-010** : les erreurs JavaScript, requêtes en échec et réponses ≥ 400 d'une page donnent un avertissement `VRN904` groupé ; la clé `waitFor` (sélecteur ou durée) attend un contenu rendu par JavaScript.
  4. **A-011** : une erreur de lecture ou d'écriture donne `VRN900` et le code 2 ; toute autre exception, `VRN903`. Avec `--format json`, la sortie reste du JSON.
  5. **A-012** : les noms de captures sont uniques dans une exécution (suffixe `-2`, `-3`…).
  6. **A-013** : le préfixe est retiré avant de découper une classe en composant, partie et variante.
  7. **A-014** : `out` hors du projet donne `VRN213`.
  8. **A-015** : `--v-ring-offset` n'est plus une propriété enregistrée (`@property`, absent de Firefox 113 à 127, dans nos cibles) : une règle `:where(…)` la pose sur chaque élément interactif, qui n'hérite donc pas de celle d'un parent. Non testé dans Firefox.
  9. **Dépendance** : `axe-core` 4.14.1 remplace `@axe-core/playwright`, qui l'embarquait. Appelé directement dans la page, il prend environ 20 ms par mesure au lieu de 180, ce qui paie les états et le balayage de D-069 : 10 pages × 6 largeurs × 2 modes en 11,2 s (12,0 s avant l'audit, objectif 15 s).
- **Raison** : principes 3 (défauts sûrs : « taille minimale garantie » ne doit pas laisser passer 7 px), 6 et 9 (React ou Vue ne sont pas couverts si l'on mesure avant leur rendu).
- **Docs touchés** : 02 §9 ; 03 §1.1 et §6 ; 04 §2.1, §3.3, §4, §5, §6, §7 et §8 ; 06 §3 ; 07 (questions 23 et 48) ; fixtures `relax/placeholder-reason`.

## D-071 — `vernis check --fix` (A-017)
- **Date** : 2026-12-22
- **Décision** : `check --fix` applique la première correction du premier diagnostic, revérifie et recommence (`src/fix/loop.ts`). Une correction n'est gardée que si le nombre d'erreurs diminue ; une correction qui contient `<reason>` n'est jamais appliquée ; les pages HTML ne sont modifiées qu'avec `--fix-html` ; rien n'est écrit hors du projet ; 50 essais au plus. Chaque essai est listé dans `summary.fixes`. Pas de commande `vernis fix` séparée.
- **Raison** : une correction appliquée par l'outil coûte moins de tours et d'erreurs qu'une modification à la ligne et à la colonne faite par l'agent. L'audit demandait d'annuler si les erreurs augmentent ; exiger une baisse stricte garantit en plus que la boucle se termine. Un `relax` engage l'auteur : l'outil ne l'écrit pas à sa place. Accord de l'humain.
- **Docs touchés** : 04 §5 et §6 ; 07 (question 18) ; `README.md` ; les deux *skills*.

## D-072 — Outillage et maintenance (A-016, A-018 à A-021)
- **Date** : 2026-12-22
- **Décision** :
  1. **A-016** : la CI lance les tests de rendu sous Linux. Ni linter ni couverture pour l'instant (doc 07, question 47).
  2. **A-018** : `check.ts` ne fait plus qu'orchestrer ; une règle par fichier dans `src/check/rules/`, plus `visit.ts`, `program.ts`, `group.ts` et `page-report.ts`.
  3. **A-019** : `CLAUDE.md` donne l'état réel et une table « si tu touches à X, lis Y » ; seuls les docs 01 et 08 restent à lire en entier. Ce journal a un index, avec les décisions remplacées marquées.
  4. **A-020** : `files` limite le paquet à `dist`, `skill`, `README.md` et `LICENSE` ; `prepare` compile à l'installation. Le paquet reste `private`.
  5. **A-021** : README corrigé, avec une section sur ce que le vert ne garantit pas ; bannière servie en WebP (53 ko au lieu de 920).
  6. **Tests de rendu en parallèle** : Chromium partagé par fichier, quatre tests à la fois, trois fichiers à la fois ; boucle fermée découpée en deux fichiers. Plus de processus sature la machine et fait expirer des délais.
- **Raison** : le cœur du projet, la mesure dans un navigateur, n'était protégé que localement ; et un projet qui vise l'économie de tokens faisait lire 228 ko avant toute tâche.
- **Docs touchés** : 06 §3 et §4 ; 07 (questions 39 et 47) ; 08 §1, §4 et §5 ; `CLAUDE.md` ; `README.md`.

## D-073 — Vocabulaire d'une page ordinaire, garantie `distinct`, couleur de marque, seconde *skill* (A-023)
- **Date** : 2026-12-22
- **Décision** :
  1. **Mots-clés** : `scroll x` (dispensé de `fits` tant qu'il défile vraiment), `text … wrap anywhere`, `border … top|bottom|start|end`, `bullets none`. Noms réservés ajoutés : `scroll`, `bullets`, `accent`, `distinct`.
  2. **`distinct`**, dans le jeu intégré : un élément `interactive` qui peint un fond doit se détacher de ce qui l'entoure par ce fond, une bordure ou une ombre (`VRN505`). `distinct >= 3` demande le critère WCAG 1.4.11.
  3. **Couleur de marque** : `accent #hex` dans `theme`. La couleur exacte est gardée tant qu'un texte blanc ou quasi noir y est lisible ; sinon sa luminosité bouge du plus petit écart possible, et le résumé le dit.
  4. **Deux *skills*** : `vernis-authoring` (création, 2 591 tokens pour un budget de 2 600) et `vernis-integration` (sites existants et design systems, 902 pour 1 200).
- **Raison** : les cinq agents Vernis de E2 ont écrit du `raw` pour une page ordinaire (question 38). Principe 4 pour les mots-clés, principe 12 pour la seconde *skill*. Pour `distinct` par défaut, le seuil ne refuse que l'élément réellement confondu avec son fond : 3:1 aurait refusé `surface sunken` et `border subtle`, courants et voulus. Pour la marque, un client reconnaît sa couleur avant de juger le texte ; à revoir par l'humain (question 40). Accord de l'humain pour sortir du périmètre v0.
- **Docs touchés** : 01 (principe 12) ; 02 §3, §6 et §9 ; 03 §1, §3, §3.1, §3.3 et §3.6 ; 04 §2.2, §3.3, §4 et §5 ; 05 §7 ; 06 §4 et §9 ; 07 (questions 28, 31, 38, 40, 45 et 46) ; fixtures `distinct/*` et `fits/scroll-x` ; `examples/landing`.

## D-074 — E2 : un troisième bras, trois briefs (A-022)
- **Date** : 2026-12-22
- **Décision** : `experiments/e2-defects/` prépare trois bras : Tailwind, Tailwind avec `vernis audit` dans la boucle (`tailwind-audit`), Vernis. Trois briefs : l'événement de E2, une page produit en allemand, un écran de réglages dense. Trois exécutions par bras et par brief, soit 27 sessions par modèle ; le modèle se choisit au lancement, avec un dossier par modèle. Le bras audité accepte un tableau qui défile dans son conteneur, que `audit` signale faute de map. Le bras Vernis peut appeler `node check.mjs --fix`, le lanceur l'autorise. **Rien n'est lancé** : accord de l'humain nécessaire ([D-036](#d-036--protocole-des-expériences)).
- **Raison** : dans E2, les agents Vernis recevaient des mesures et les agents Tailwind des captures seulement ; l'expérience ne dit donc pas si le gain vient du langage ou du vérificateur. Varier les briefs plutôt que répéter le même : les cinq pages d'un même brief se ressemblaient beaucoup.
- **Docs touchés** : 06 §8 ; `experiences.md` ; `experiments/README.md`.

## D-075 — La souris sort toujours de la page avant la mesure (A-024)
- **Date** : 2026-12-22
- **Décision** : `atRest` déplace la souris hors de la page à chaque chargement, sans regarder d'abord si un élément est survolé. Le point 5 de [D-069](#d-069--le-vert-devient-fiable-audit-du-21-décembre-2026-a-001-à-a-007) est corrigé : le faux positif d'A-005 existe.
- **Raison** : principe 11. Le contre-audit trouve un bouton en (0, 0) survolé dans 5 chargements sur 30, avec Chromium 158 ; Chromium peut appliquer le survol après la lecture de `:hover`. Avec Chromium 161 sous Windows, 0 sur 200 : la course ne s'y produit pas d'elle-même. Un test la simule, avec une première lecture périmée de `:hover` ; il échouait avant la correction. Un second fait 30 chargements d'un bouton en (0, 0).
- **Docs touchés** : 03 §3.3 ; 08 §5.

## D-076 — `check --fix` ne laisse jamais un essai non validé (A-025)
- **Date** : 2026-12-22
- **Décision** : si la vérification d'un essai lève une exception, ou si `SIGINT` ou `SIGTERM` arrive pendant l'essai, les fichiers retrouvent leur texte d'avant. Les corrections déjà validées restent, et le rapport d'échec les liste dans `summary.fixes`. Le code de sortie est 130 ou 143 après un signal.
- **Raison** : D-071 promet qu'une correction n'est gardée que si elle aide ; un essai interrompu n'a rien prouvé. Annuler aussi les corrections validées ferait perdre du travail vérifié.
- **Docs touchés** : 04 §6.

## D-077 — Attribut `class` sans guillemets et anneau de focus en variable (A-026, A-028)
- **Date** : 2026-12-22
- **Décision** :
  1. `VRN403` trouve la position d'une classe dans un attribut sans guillemets (`class=v-crad`), et ne confond plus `data-class` avec `class`.
  2. Nouvel avertissement `VRN408` : le style ou la largeur de l'`outline` d'un élément `interactive` vient d'une variable inconnue de Vernis. Une variable pour la seule couleur (`2px solid var(--brand)`) est acceptée. Pas de correction, faute de connaître la valeur.
  3. Un `outline` sans style (`outline: red`) donne `VRN405` : le raccourci remet le style à `none`.
- **Raison** : principe 6 pour la position ; pour la variable, une erreur serait fausse quand elle contient un vrai style, et le silence laisserait passer `none`.
- **Docs touchés** : 03 §3 ; 04 §4 et §5 ; fixtures `known-classes/unquoted-class` et `focus-visible/variable-outline`.

## D-078 — Un contenu qui arrive après la mesure est signalé (A-027)
- **Date** : 2026-12-22
- **Décision** : une visite par page regarde la page une seconde après le début de sa mesure. Si le nombre d'éléments (hors scripts et styles) ou la largeur du contenu a changé, l'avertissement `VRN904` de la page suggère `waitFor`. Un contenu plus tardif reste invisible, ce que dit le README. Un texte qui change sans ajouter d'élément (une horloge) n'est pas signalé.
- **Raison** : principe 1 ; un contenu inséré après 400 ms passait au vert en silence. Le contre-audit proposait de comparer le début et la fin de la visite, mais une visite dure de 300 à 450 ms : le même contenu aurait été signalé ou non selon la vitesse de la machine (principe 11). Les attentes sont réparties entre les largeurs et les modes, donc parallèles. Un avertissement et non une erreur : une page animée par JavaScript peut changer sans défaut. Accord de l'humain.
- **Docs touchés** : 04 §4 et §8 ; `README.md`.

## D-079 — Les éléments du programme partent sans l'aspect du navigateur ; `selected` suit `aria-current`
- **Date** : 2026-12-22
- **Décision** : en mode création, le reset retire l'aspect du navigateur aux `ul`, `ol`, `dd`, `fieldset`, `legend`, `address` et `table` qui portent une classe du programme (puces, retraits, cadre, italique, espace entre cellules). Sans classe, ils le gardent. `state selected` s'applique aussi à `[aria-current]`, sauf `aria-current="false"`, dans les deux modes.
- **Raison** : le pilote de E2 a livré des pages « vertes » avec des cadres de `fieldset`, des listes décalées de 40 px et une page courante sans mise en valeur. Même règle que pour les liens et les boutons (D-060, D-063) : une classe désigne un composant, son absence du texte courant. `bullets none` reste utile sur un `target` et en intégration, sans reset. `aria-current` est l'attribut correct d'un lien de navigation ; `aria-selected` vaut pour les onglets et les options.
- **Docs touchés** : 02 §6 ; 04 §3.1 et §3.3 ; 07 (questions 50 et 51) ; instantanés ; `tests/render/reset.test.ts`.

## D-080 — Un argument écrit sans son mot-clé est reconnu
- **Date** : 2026-12-22
- **Décision** : quand un mot-clé inconnu et ses arguments forment des arguments valides d'un mot-clé du contexte, `VRN200` le dit (« It is an argument: write `text wrap anywhere` »), avec la correction si un seul mot-clé convient. Sinon, la recherche du mot le plus proche s'applique comme avant.
- **Raison** : principe 6. Les trois agents Vernis du pilote ont écrit `wrap anywhere` seul, et le message proposait `raw`, l'échappatoire. La recherche passe par le schéma : aucune liste à tenir.
- **Docs touchés** : 07 ; `tests/unit/vocabulary.test.ts`.

## D-081 — Tous les diagnostics en une passe ; bras de E2 alignés
- **Date** : 2026-12-22
- **Décision** : la *skill* demande de relancer avec `--fix`, puis de traiter **tous** les diagnostics restants avant la vérification suivante, au lieu d'appliquer la première correction et de relancer. Dans E2, le bras Vernis reçoit la même consigne que le bras audité (corriger la page, relancer, regarder les captures), et `check.mjs` lui prend des captures.
- **Raison** : une correction à la fois a coûté 14 itérations sur une page, et chaque itération relit toute la conversation. Le pilote comparait en partie nos consignes, pas les outils. *Suite, le même jour* : les trois sessions refaites montrent moins d'itérations (20 contre 25), mais pas un coût plus bas ; la consigne n'expliquait pas l'essentiel du surcoût. La première correction du premier diagnostic reste ce que les tests en boucle fermée et `--fix` vérifient.
- **Docs touchés** : `skill/vernis-authoring/SKILL.md` ; `experiments/e2-defects/` ; `experiences.md` ; 07 (question 49) ; `README.md` ; `CLAUDE.md`.

## D-082 — `interactive` donne la taille tactile minimale
- **Date** : 2026-12-22
- **Décision** : dans un composant, `interactive` donne à l'élément une taille minimale égale au seuil `tap` en vigueur (jeu intégré, `defaults`, `ensures`, `policy`), sur chaque axe où son contenu reste centré (tableau du doc 04 §3.3). `relax tap` la retire. Pas sur un `target`, ni avec `ratio`. La mesure de `tap` ne change pas.
- **Raison** : accord de l'humain, question 55. 31 des 37 erreurs du premier rendu des agents de E2 étaient des cibles trop petites, que le langage pouvait éviter : mieux vaut garantir que mesurer puis corriger (`01-principes`). Limiter aux axes centrés évite un texte collé en haut ou à gauche d'une boîte agrandie, défaut visible que `check` ne voit pas ; les agents écrivent déjà `row align center` presque partout.
- **Écarté** : une zone tactile invisible autour de l'élément (elle recouvrirait ses voisins, et la mesure porte sur la boîte) ; la taille sur tous les axes, sans condition ; la même chose sur les `target`, qui changerait le site existant (principe 10).
- **Limite** : `align-content` sur un bloc demande Chrome 123, Firefox 125 ou Safari 17.4 ; avant, le texte d'un lien en bloc plus petit que 44 px reste en haut. Une carte `interactive` sans mise en page, étirée par ses voisines, centre son contenu en hauteur : lui donner `stack`.
- **Docs touchés** : 02 §6 ; 03 §3 et §3.2 ; 04 §3.3 ; 07 (question 55) ; `experiences.md` ; `README.md` ; *skill* ; `tests/unit/interactive-size.test.ts`, `tests/render/interactive-size.test.ts`, `fixtures/tap/fixed-width`.

## D-083 — `wrap anywhere`, `min 0` et `raw` dans un `state` sont acceptés
- **Date** : 2026-12-22
- **Décision** :
  1. `wrap anywhere` est un mot-clé, et la forme documentée. `text … wrap anywhere` ([D-073](decisions.md)) reste accepté. `wrap` n'est pas réservé : un composant ou une partie peut porter ce nom.
  2. `0` est accepté partout où une longueur est attendue ; il est compilé en `0px`. Un `min` plus petit que le seuil de `tap` n'annule plus la largeur que donne `interactive` ([D-082](decisions.md)).
  3. Un bloc `raw` est accepté dans un `state`. Il compte dans `raw max` et dans le rapport ; `reduced-motion` et `focus-visible` s'y appliquent ; s'il touche aux couleurs, le contraste de l'état est mesuré.
- **Raison** : accord de l'humain, questions 54, 56 et 57. Les neuf sessions Vernis de E2 ont perdu leur première vérification sur des erreurs de langage, presque toujours celles-ci, dont le sens ne fait pas de doute. Refuser une écriture que tous les agents essaient coûte une itération à chaque page. `wrap` reste libre parce que cinq de ces neuf pages ont un composant `wrap`.
- **Écarté** : un mot-clé pour les liens d'évitement, tant que `raw` suffit ; `align` seul, ambigu entre `stack`, `row` et `text`, que `VRN200` explique ([D-080](decisions.md)).
- **Docs touchés** : 02 §4 à §7 ; 03 §3.3 ; 04 §3.3 ; 07 ; `experiences.md` ; `README.md` ; *skill* ; `tests/unit/natural-writing.test.ts` ; `fixtures/contrast/raw-hover-state`.

## D-084 — Une case à cocher et son étiquette forment une seule cible
- **Date** : 2026-12-22
- **Décision** :
  1. `interactive` ne donne pas de taille minimale à une case à cocher ni à un bouton radio (corrige [D-082](decisions.md)).
  2. `tap` mesure ce que la case et ses étiquettes visibles couvrent ensemble, autour d'elle ou liées par `for`. Le vide entre les deux ne compte pas.
  3. Le diagnostic et sa correction (`pad`) portent sur l'étiquette. Sans étiquette, `VRN503` en demande une et ne propose pas de `pad`, sans effet sur une case native.
  4. `relax tap` ou un seuil plus bas compte sur la case comme sur l'étiquette.
- **Raison** : recette n° 3, A-029. D-082 étirait la case à 13 × 44 px et décalait son dessin de 16 px par rapport au texte. La mesure échouait quand même, alors que toute l'étiquette est cliquable : quatre pages Vernis de la série E2 ont écrit le même `relax tap`. Une exception que tout le monde écrit est une règle fausse. L'une de ces exceptions cachait un vrai défaut : une étiquette de 38,7 px, que la mesure trouve maintenant.
- **Écarté** : le rectangle qui englobe la case et l'étiquette, demandé par la recette : une étiquette éloignée ferait passer deux petites cibles pour une grande ; l'exclusion sur les éléments qui ont une mise en page (`row`, `stack`…) : une case n'a pas d'enfants à disposer, et le CSS de tous les boutons s'allongerait.
- **Limite** : les mesures publiées de E2 datent d'avant ce changement ; elles comptent encore ces quatre cases.
- **Docs touchés** : 02 §6 ; 03 §3.2 ; 04 §3.3 ; `tests/render/checkbox.test.ts` ; `fixtures/tap/checkbox-small-label`.

## D-085 — Un `th` du programme s'aligne comme un `td`
- **Date** : 2026-12-22
- **Décision** : en mode création, un `<th>` qui porte une classe du programme reçoit `text-align: inherit`. Il garde son gras.
- **Raison** : recette n° 3, A-032 ; suite de [D-079](decisions.md). Le navigateur centre les `th` : la première colonne d'un tableau livré était centrée sous un en-tête aligné à gauche. `inherit` plutôt que le `start` proposé : un `th` suit alors l'alignement donné à sa ligne ou à son tableau, comme un `td`. Le gras reste, comme celui des titres, que le reset garde aussi : il distingue l'en-tête, et `text regular` le retire.
- **Docs touchés** : 04 §3.1 ; instantanés ; `tests/render/reset.test.ts`.

## D-086 — `VRN406` est émis une fois par fichier
- **Date** : 2026-12-22
- **Décision** : un seul avertissement par fichier source, placé au premier bloc `raw`, avec le nombre de blocs et de lignes et la position de chacun. Avec un seul bloc, le message ne change pas. `raw max`, la map et `summary.raw` ne changent pas.
- **Raison** : recette n° 3, A-034 ; question 53. Un écran dense donnait 20 avertissements identiques, relus par l'agent à chaque itération.
- **Docs touchés** : 04 §5 ; 07 (question 53) ; `tests/unit/guarantees.test.ts`.

## D-087 — Le langage est gelé en version `0.1.0`
- **Date** : 2026-12-22
- **Décision** : l'étiquette git `v0.1.0` fixe `src/`, `skill/` et les dépendances (`package.json`, `package-lock.json`) jusqu'à la fin de la série E2 sur des briefs nouveaux.
  1. Restent libres : la documentation, les tests, les exemples, les expériences et la CI.
  2. Un défaut trouvé pendant le gel est noté dans `docs/07-questions-ouvertes.md`, pas corrigé.
  3. Seule exception, avec l'accord de l'humain : un défaut qui fausse les mesures. La correction reçoit une nouvelle étiquette, et les sessions Vernis déjà faites avec l'ancienne ne sont pas mélangées aux nouvelles.
  4. Contrôle avant chaque lancement : `git diff --stat v0.1.0 -- src skill package.json package-lock.json` est vide.
- **Raison** : accord de l'humain, recette n° 3. Vernis a été corrigé d'après les trois briefs qui servent à le mesurer (question 58). Un résultat sur des pages nouvelles n'a de sens que si le langage ne bouge plus entre l'écriture des briefs et la fin des sessions.
- **Limite** : le gel n'est ni une publication sur npm, ni une promesse de compatibilité.
- **Docs touchés** : `CLAUDE.md` ; `README.md` ; 07 (question 58) ; `experiments/README.md`.

## D-088 — Le gel de la version `0.1.0` est levé
- **Date** : 2026-12-22
- **Décision** : `src/`, `skill/` et les dépendances peuvent de nouveau changer.
  1. L'étiquette `v0.1.0` ne bouge pas : c'est la version mesurée par la série sur des briefs nouveaux.
  2. `series.mjs` compare toujours à `v0.1.0` et refuse donc de démarrer dès que le code change. Une nouvelle série demande une nouvelle étiquette.
  3. Les briefs `catalogue`, `inscription` et `menu` servent maintenant à corriger Vernis : ils ne peuvent plus servir à le mesurer.
- **Raison** : accord de l'humain. La série pour laquelle le langage était gelé ([D-087](decisions.md)) est finie.
- **Docs touchés** : `CLAUDE.md` ; `README.md`.

## D-089 — Les tons sur les surfaces et les bordures
- **Date** : 2026-12-22
- **Décision** : `surface` et `border` acceptent `success`, `warning` et `danger`.
  1. `surface danger` peint un fond pâle dans la teinte du ton. Ses rôles sont ceux d'une surface ordinaire, lisibles par construction ; ses bordures prennent la couleur du ton.
  2. `border danger` emploie le rôle `danger` de la surface courante, sans changer le fond.
  3. Les variables d'une surface de ton ne sont émises que si la source l'emploie : le CSS des programmes existants ne change pas d'un octet.
  4. Un ton a un sens. Aucune correction ne le propose pour son seul contraste, et la `policy` ne remplace pas une surface de ton par une autre. `border danger` relève des règles `color`, `surface danger` des règles `surface`.
  5. À l'import, le ton employé doit être mappé (`VRN303` sinon) ; son fond en est dérivé, en `oklab`.
  6. La *skill* donne les deux écritures. Pour rester sous 2 600 tokens (2 574 mesurés), elle ne répète plus les valeurs de `RADIUS` et de `SURFACE`, déjà données par les signatures, et quatre résumés de mots-clés sont plus courts.
- **Raison** : accord de l'humain. Les cinq pages `inscription` écrites par des agents Vernis ont un encadré d'erreur gris, blanc ou beige : le langage n'avait que `text danger`, et un agent a dû écrire la bordure rouge en `raw` (principes 4 et 7).
- **Vérifié** : matrice de contraste sur les 240 thèmes ; les trois tons, tous rôles, dans Chromium, en `AA`, en `AAA` et avec un thème importé ; les cinq pages `inscription`, réécrites à la main avec ces valeurs, passent `check`. **Non mesuré** : que des agents emploient d'eux-mêmes ces valeurs, et que les pages plaisent davantage.
- **Écarté** : une couleur de bordure `accent`, qui n'a pas été demandée ; un nouveau mot-clé (`tone danger`), plus long à apprendre que deux valeurs.
- **Docs touchés** : 02 §5 et §6 ; 03 §5 ; 04 §2.2 à §2.4 ; 05 §2.1 ; 07 (question 59) ; la *skill* `vernis-authoring` ; `tests/unit/tones.test.ts`, `tests/render/tones.test.ts`.

## D-090 — Quatre accents supplémentaires
- **Date** : 2026-12-22
- **Décision** : `surface` accepte `accent2`, `accent3`, `accent4` et `accent5`.
  1. Ce sont des fonds pleins d'une autre teinte, calculés comme `accent` : le texte y reste lisible. Les teintes sont à 45, 180, 90 et 270 degrés de celle de l'accent.
  2. Ils ne sont ni des rôles de texte, ni des couleurs de bordure.
  3. Comme les tons ([D-089](decisions.md)), ils ne sont émis que si la source les emploie. Aucune correction ne les propose, sauf la `policy`, pour remplacer l'un par un autre.
  4. À l'import, le design system les fournit (`map … -> accent2`) ; Vernis ne les invente pas.
  5. La *skill* les présente dans le résumé de `surface` (2 584 tokens mesurés) ; des résumés de mots-clés ont encore été raccourcis.
- **Raison** : accord de l'humain, après une simulation. Quatre agents Vernis sur cinq ont écrit des variantes de couverture pour la page `catalogue`, avec trois fonds distincts seulement : `accent`, `inverse` et `sunken`.
- **Vérifié** : matrice de contraste sur les 240 thèmes ; les cinq accents se distinguent pour 24 teintes et 5 ambiances ; tous les rôles dans Chromium, en `AA`, en `AAA` et avec un thème importé ; deux pages déjà livrées, réécrites à la main, passent `check`. **Non mesuré** : que des agents les emploient d'eux-mêmes, et que les pages plaisent davantage.
- **Écarté** : des teintes nommées (`surface blue`), contraires au principe 4 ; une palette pour les dessins. Ces fonds, assez foncés pour porter du texte, y sont ternes : le jaune d'une flamme vire à l'olive (question 63).
- **Docs touchés** : 02 §5 ; 03 §5 ; 04 §2.2 à §2.4 ; 05 §2.1 ; 07 (questions 59 et 63) ; la *skill* `vernis-authoring` ; `tests/unit/accents.test.ts`, `tests/render/tones.test.ts`.

## D-091 — Les grands espaces grandissent avec la fenêtre
- **Date** : 2026-12-22
- **Décision** : dans le thème généré, `xl`, `2xl` et `3xl` valent, en densité `comfy`, 32, 48 et 64 px jusqu'à 375 px de large, et 40, 72 et 104 px à partir de 1280 px.
  1. Entre les deux, la valeur suit une ligne droite (`clamp()`), sans palier ni media query.
  2. Les autres crans ne changent pas, ni les espaces d'un design system importé.
  3. Une correction compte un cran qui grandit pour sa plus petite valeur ; le message donne les deux (`2xl = 48px to 72px`).
  4. Ni le vocabulaire ni la *skill* ne changent.
- **Raison** : accord de l'humain, après une mesure des 30 pages `catalogue`, `inscription` et `menu`. À 1440 px, l'espace au-dessus d'un titre de partie est de 73 px côté Vernis et de 99 px côté Tailwind (à 375 px : 71 et 82). Les agents Tailwind écrivent deux valeurs (`py-14 md:py-20`) ; un cran de Vernis n'en a qu'une, et l'échelle s'arrêtait à 64 px.
- **Mesuré** : sur les 15 pages Vernis, sans les modifier, l'espace passe de 73 à 87 px à 1440 px et ne change pas à 375 px. **Non mesuré** : que les pages plaisent davantage.
- **Conséquence** : le CSS de tous les programmes à thème généré change (trois variables). Une carte en `pad xl` gagne 8 px de chaque côté sur un grand écran.
- **Écarté** : deux valeurs écrites par l'agent (`pad y 2xl wide 3xl`), un vocabulaire de plus ; un conseil dans la *skill*, qui n'a presque plus de place.
- **Docs touchés** : 04 §2.1 ; 07 (question 59) ; `tests/unit/theme.test.ts`, `tests/unit/guarantees.test.ts`, `tests/render/fluid-space.test.ts` ; instantanés.

## D-092 — Des titres qui ont plus de caractère
- **Date** : 2026-12-22
- **Décision** : trois changements dans le thème généré.
  1. **Tailles** : `2xl`, `3xl` et `4xl` grandissent avec la fenêtre (mêmes bornes que D-091, 375 et 1280 px). Avec l'échelle par défaut, `4xl` va de 38 à 60 px au lieu de 49 px partout. `xl` et les tailles plus petites ne changent pas.
  2. **Lettres** : `-0.02em` de `xl` à `4xl`. `letter-spacing` s'hérite en longueur, donc les autres tailles remettent `normal` ; sinon, un petit texte dans un grand titre serait trop serré.
  3. **Police** : `serif` est accepté à côté de `system` pour `body` et `display`, pas pour `mono`. C'est la police à empattements de l'appareil, sans rien charger.
- **Raison** : accord de l'humain, après une simulation sur les 15 pages Vernis. Sur téléphone, le titre de `menu` faisait 49 px sur trois lignes, contre 36 px sur deux côté Tailwind ; sur grand écran, 49 px contre 60. Les cinq pages `menu` de Tailwind ont un titre à empattements, contre deux sur cinq côté Vernis, écrites `"Georgia"` : sans cette police, elles retombent sur une police sans empattements.
- **Non mesuré** : que les agents choisissent `serif` quand il convient, ni que les pages plaisent davantage.
- **Conséquence** : le CSS de tous les programmes à thème généré change. Avec une grande échelle, les titres deviennent très grands sur un écran large (`scale 1.5` : 175 px pour `4xl`, contre 121). Un design system importé n'est pas touché.
- **Skill** : `fonts` y est écrit une seule fois, et la *skill* indique où `display serif` convient ; la limite de 2 600 tokens ne change pas.
- **Docs touchés** : 02 §9 ; 04 §2.1, §2.4 et §3.1 ; 07 (question 59) ; `skill/vernis-authoring/SKILL.md` ; `tests/unit/theme.test.ts`, `tests/unit/compile.test.ts`, `tests/unit/import.test.ts`, `tests/render/titles.test.ts` ; instantanés.

## D-093 — Les résultats de la série sur des briefs nouveaux sont publiés
- **Date** : 2026-12-22
- **Décision** : le dépôt contient les données des 30 sessions, les réponses aux 15 duels, leur clé, l'outil des duels et la conclusion du protocole : Vernis `0.1.0` coûte 8,8 % de moins à contenu égal (p = 0,018), mais perd les duels 4 à 11 ; **l'avantage n'est pas établi**.
- **Raison** : recette n° 4 (A-035, A-036), accord de l'humain. D-088 à D-092 ont été poussées sans ces résultats, alors qu'elles s'appuient dessus : personne ne pouvait les vérifier, et un résultat défavorable semblait écarté.
- **Règle pour la suite** : les résultats d'une série et l'outil qui les produit sont publiés **avant** tout changement de `src/` ou de `skill/` qui s'en inspire.
- **Docs touchés** : `experiences.md` ; 07 (questions 58 et 59) ; protocole ; `README.md` ; `experiments/README.md`.

## D-094 — `vernis audit` est présenté en premier
- **Date** : 2026-12-22
- **Décision** : le README commence par `vernis audit`, avec un exemple réel et une consigne pour agent. Le langage vient ensuite, présenté comme une piste de recherche dont l'avantage n'est pas établi. Aucun code ne change.
- **Raison** : accord de l'humain, d'après les résultats publiés ([D-093](#d-093--les-résultats-de-la-série-sur-des-briefs-nouveaux-sont-publiés)) et la recette n° 4 (§5). Les défauts mesurés disparaissent grâce au vérificateur, avec ou sans le langage.
- **Docs touchés** : `README.md` ; 07 (question 52).

## D-095 — `audit` se règle sans fichier `.vrn`
- **Date** : 2026-12-22
- **Décision** : `audit` mesure le clair et le sombre par défaut. Les options `--contrast`, `--fits`, `--tap`, `--text` et `--schemes`, ou les mêmes clés de configuration, changent les seuils ; `entry` devient facultatif pour lui. `ignore` accepte une exception par sélecteur et par règle, avec une raison obligatoire, comptée dans le rapport. Une cible tactile est une erreur sous 24 px et un avertissement sous 44 px. Une zone qui défile exprès est acceptée, avec un avertissement si le clavier ne peut pas l'atteindre (`VRN506`). `--help` marche après une commande. `check` ne change pas.
- **Raison** : accord de l'humain, recette n° 5 (A-040 à A-044). Une page illisible en sombre passait au vert, une zone défilante correcte était une erreur, et changer un seuil demandait d'écrire du Vernis.
- **Corrigé au passage** : un élément trop large pour la page n'était pas signalé quand un autre débordait déjà.
- **Conséquence** : les violations mesurées par `experiments/` après ce changement ne se comparent plus aux séries publiées, faites avec `v0.1.0`.
- **Docs touchés** : 03 §3.1 et §3.2 ; 04 §4, §5 et §7 ; 05 §6 ; 07 (question 52) ; `README.md` ; `experiments/e2-defects/tech/tailwind-audit.md`.

## D-096 — `audit` ne signale que ce qui gêne
- **Date** : 2026-12-22
- **Décision** : dans `audit`, `fits` ne signale plus que ce qui se voit : la page qui défile, un contenu coupé, un texte qui sort d'une boîte peinte. Un carrousel ne donne qu'un avertissement. `tap` applique l'exception d'espacement de WCAG 2.5.8. Une page sans fond est mesurée sur celui que le navigateur peint. Un texte entièrement masqué n'est plus mesuré par `text >=`.
- **Raison** : un essai sur 12 sites publics donnait surtout de fausses alertes, dont 81 erreurs `fits` (5 après correction), presque toutes sans effet visible, et 209 erreurs de contraste sur une page sombre lisible.
- **Mesuré** : sur 12 autres sites, une fois le code figé, 65 types d'alertes justes sur 68, 3 douteuses ([`experiences.md`](experiences.md)). `fits` n'y compte que 3 alertes, dont 2 douteuses : trop peu pour juger cette règle.
- **Écarté** : garder l'ancien `fits` en avertissement, qui noierait les vrais défauts ; changer `check`, qui connaît l'intention par la source.
- **Limites** : un contenu entièrement masqué, ou un texte qui déborde d'une boîte sans fond ni bordure, passe inaperçu.
- **Docs touchés** : 03 §3.1 à §3.3 ; `experiences.md` ; 07 (question 52) ; `tests/render/audit.test.ts`.

## D-097 — Le langage est en pause, le temps de finir `audit`
- **Date** : 2026-12-22
- **Décision** : aucun changement du langage, du thème, du reset ni de la *skill* `vernis-authoring`, et aucune série payante, tant que l'humain ne lève pas la pause. Le travail porte sur `vernis audit`. Corriger un défaut de `check` partagé avec `audit` reste permis.
- **Raison** : accord de l'humain, recette n° 5. Les défauts mesurés disparaissent grâce au vérificateur ; l'avantage du langage n'est pas établi ([D-093](#d-093--les-résultats-de-la-série-sur-des-briefs-nouveaux-sont-publiés)).
- **En attente** : deux corrections de formulaires déjà acceptées, dans le reset : l'espace sous une `legend` (A-045) et la couleur des cases à cocher (A-046).
- **Avant une publication sur npm** : juger `fits` sur plus de sites et regrouper les défauts répétés (doc 07, question 52).
- **Docs touchés** : `CLAUDE.md`.
