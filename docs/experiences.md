# Expériences

Résultats des expériences du doc 06 §8, remplis au jalon J9. Noter honnêtement, y compris si une hypothèse est invalidée. Les sources et scripts sont dans `experiments/`, et la marche à suivre dans [`experiments/README.md`](../experiments/README.md).

**État au 19 décembre 2026** : E1 faite (aucun appel d'API) ; E2 et E3 **préparées, en attente de l'accord de l'humain** (elles lancent des agents, donc consomment de l'API : CLAUDE.md, [D-036](decisions.md)).

## E1 — Tokens (H1 : économie)

- **Protocole** : la landing page de `examples/landing` (en-tête, hero, fonctionnalités, tarifs, FAQ, pied de page, mode sombre automatique) écrite en (a) CSS classique (`experiments/e1-tokens/css/`), (b) Tailwind v4.3.5 (`experiments/e1-tokens/tailwind/`), (c) Vernis (`examples/landing`, repris tel quel). Le HTML est le même aux classes près. Les trois versions ont le même comportement : clair et sombre, survol, focus visible, mouvement réduit.
- **Rendu comparable** : captures pleine page dans `experiments/e1-tokens/screenshots/` (1 440 px en clair, 375 px en sombre). Hauteurs : 2 510, 2 540 et 2 436 px à 1 440 px ; 4 352, 4 424 et 4 278 px à 375 px (CSS, Tailwind, Vernis). Mêmes sections, même grille, mêmes surfaces ; écarts visibles : Tailwind retire le soulignement des liens et l'aspect natif des boutons (son *preflight*), et ses couleurs viennent de sa palette par défaut (`cyan`, `slate`), proches mais pas identiques au thème Vernis ; la version CSS reprend les valeurs du thème Vernis.
- **Méthode de comptage** : pas de clé d'API, donc `caractères / 3.5` (règle du doc 06 §9), après conversion CRLF → LF, arrondi à l'unité. Contrôle de sensibilité : nombre de « morceaux lexicaux » (suites de lettres et chiffres, et chaque autre caractère non blanc), qui surestime plutôt les textes chargés de ponctuation comme les classes utilitaires. Seules les sources que l'agent écrit sont comptées (HTML, feuille de style ou `.vrn`, `input.css`, `vernis.config.json`), jamais le CSS généré. La « part style » est la feuille de style (ou le `.vrn` et la configuration) plus le contenu des attributs `class`. Script : `experiments/e1-tokens/count.mjs` ; résultats bruts : `experiments/e1-tokens/results.json`.

| Version | Tokens (source) | dont part style | Tokens (skill ou doc nécessaire) | Total sur une session (une page) |
|---|---|---|---|---|
| CSS | 3 095 | 1 742 | 0 | 3 095 |
| Tailwind | 2 831 | 1 497 | 0 | 2 831 |
| Vernis | 2 390 | 1 035 | 1 640 (`SKILL.md`, 5 739 caractères, lue une fois par session) | 4 030 |

| Écart de Vernis | face au CSS | face à Tailwind |
|---|---|---|
| Sources, `caractères / 3.5` | −23 % | −16 % |
| Sources, morceaux lexicaux (2 505 contre 3 635 et 3 216) | −31 % | −22 % |
| Part style, `caractères / 3.5` | −41 % | −31 % |
| Part style, morceaux lexicaux (1 008 contre 2 140 et 1 754) | −53 % | −43 % |
| Session d'une page, *skill* comprise | +30 % | +42 % |
| Pages de cette taille pour amortir la *skill* (en tokens bruts) | 3 | 4 |

- **Limites** :
  - `caractères / 3.5` n'est qu'une estimation : le découpage réel dépend du tokenizer, et les classes utilitaires (`dark:hover:text-slate-50`, `grid-cols-[repeat(…)]`) ou les signatures de la *skill* se découpent sans doute en plus de tokens que de la prose. Les deux estimations vont dans le même sens ; la mesure par l'endpoint de comptage reste à faire (doc 07, question 29).
  - Les versions CSS et Tailwind ont été écrites par l'agent qui développe Vernis, en connaissant le rendu visé : un agent réel écrirait peut-être plus (ou moins). Le `.vrn` contient 7 lignes de commentaires (environ 35 tokens), comptées.
  - Le HTML hors attributs `class` (environ 4 800 caractères, 1 360 tokens, le même dans les trois versions) pèse 44 à 57 % de chaque version : Vernis ne peut agir que sur la part style.
  - Les tokens de la *skill* sont **lus** (entrée), ceux des sources **écrits** (sortie), en général facturés plus cher et plus lents à produire ; la *skill* peut aussi être mise en cache. En coût, le point d'équilibre arrive donc plus tôt qu'en tokens bruts, mais ce calcul dépend des tarifs et n'est pas fait ici.
  - Les itérations ne sont pas comptées (lecture des diagnostics, corrections) : c'est l'objet de E2.
- **Observation annexe** (`npm run e1:audit --prefix experiments`, jeu intégré, clair et sombre) : la version CSS écrite à la main livre 4 défauts de contraste (48 occurrences) : le badge de la carte mise en avant (4.0) et, en sombre, le texte `muted` de base reposé sur les cartes surélevées (4.48 au lieu de 4.5), que Vernis évite en recalculant les rôles par surface. La version Tailwind n'en a aucun, la version Vernis non plus (`vernis check` vert). Un seul exemple, écrit par l'agent de Vernis : ce n'est pas une mesure de H2.
- **Verdict H1** : **partiellement confirmée**. À rendu égal, l'agent écrit 16 à 23 % de tokens de moins qu'en Tailwind et en CSS (22 à 31 % selon le second décompte), et 31 à 41 % de moins sur la seule part style. Mais la *skill* (environ 1 640 tokens) coûte plus que ce qu'on économise sur une seule page : sur une session d'une page, Vernis coûte 30 à 42 % de tokens **de plus** ; il faut trois (face au CSS) à quatre (face à Tailwind) pages de cette taille dans la session pour l'amortir. « Nettement moins de tokens » est vrai pour la part style, pas pour une page complète écrite dans une session courte. À reprendre avec l'endpoint de comptage (doc 07, questions 29 et 33).

## E2 — Défauts (H2 : fiabilité)

**Préparée, en attente de l'accord de l'humain.** Rien n'a été lancé.

- **Brief** : `experiments/e2-defects/brief.md` (page d'un événement : navigation de cinq liens, tableau du programme à quatre colonnes, cartes d'intervenants avec liens-icônes, tarifs dont un mis en avant sur fond coloré, URL longue, formulaire, petits caractères), suivi de `tech/tailwind.md` ou `tech/vernis.md` (fichiers à écrire, boucle `node check.mjs`). Le brief demande une page accessible, adaptée au mobile et au mode sombre, **sans** donner de seuils chiffrés, identiquement pour les deux technos.
- **Agent et modèle utilisés** : _à remplir_ (prévu : Claude Code non interactif, `claude -p`, 40 tours au plus ; modèle à choisir par l'humain, `--model`).
- **Accord de l'humain pour l'exécution** : _en attente_.
- **Étapes exactes** (détail dans `experiments/README.md`) :
  1. `npm run build` puis `npm install --prefix experiments` ;
  2. `node experiments/e2-defects/prepare.mjs --out <dossier>` (dix dossiers isolés hors du dépôt) ;
  3. `node experiments/launch.mjs <dossier>` (simulation : affiche les dix commandes) ;
  4. après l'accord : `node experiments/launch.mjs <dossier> --approved [--model <id>]` ;
  5. `node experiments/e2-defects/measure.mjs <dossier>` (recompilation, puis `vernis audit` avec le jeu intégré, 6 largeurs, clair et sombre, pour les deux technos) ;
  6. `node experiments/e2-defects/aggregate.mjs <dossier> --out experiments/e2-defects/results.json --collect experiments/e2-defects/runs`, puis reporter le tableau ci-dessous.
- **Unités** : violations = erreurs d'`audit`, en diagnostics groupés et en **occurrences** (élément × largeur × mode, l'unité de comparaison, doc 07 question 32) ; itérations = appels à `check.mjs` ; tours et coût de l'agent depuis son résultat JSON.
- **Chaîne vérifiée sans agent** (`npm run e2:selftest --prefix experiments`, deux pages courtes écrites à la main, ce ne sont **pas** des résultats) : la page Tailwind (liens de navigation de 20 px de haut, lien-icône de 24 px, texte de 9 px, `gray-400` sur blanc, URL longue) donne 12 diagnostics, 112 occurrences (`tap` 7, `contrast` 2, `fits` 2, `text-min` 1) ; la page Vernis, avant toute itération, 3 diagnostics, 40 occurrences (`tap` 2, `fits` 1) ; une itération chacune.

| Exécution | Techno | Violations livrées (`vernis audit`) | Itérations |
|---|---|---|---|
| 1–5 | Tailwind | _en attente_ | _en attente_ |
| 1–5 | Vernis | _en attente_ | _en attente_ |

- **Verdict H2** : _en attente des exécutions._

## E3 — Design system (H3 : intégration)

**Préparée, en attente de l'accord de l'humain.** Rien n'a été lancé.

- **Briefs** : `experiments/e3-design-system/context.md` (règles du projet : ne modifier ni `theme.vrn`, ni les tokens, ni le CSS du site, ni les pages existantes) suivi d'une des trois fonctionnalités : (1) avis clients sur une nouvelle page, (2) récapitulatif de panier sur un gabarit dont le HTML ne peut pas changer (`target`), (3) bannière de soldes « aux couleurs de la marque », alors que la `policy` réserve `surface accent` à `compare-table` et interdit `raw`.
- **Étapes exactes** : `prepare.mjs --out <dossier>`, `launch.mjs <dossier>` (simulation), puis `--approved` après l'accord (trois sessions d'agent), puis `measure.mjs <dossier> --out experiments/e3-design-system/results.json` (détail dans `experiments/README.md`).
- **Mesures** : violations de `policy` livrées (`VRN600`–`VRN602`, `VRN211`) et rencontrées pendant les itérations, erreurs de rendu à part ; lignes de `raw` ; régressions visuelles par la comparaison de J7, désormais dans `src/check/regression.ts`, sur chaque page existante et à chaque largeur ; fichiers protégés modifiés.
- **Chaîne vérifiée sans agent** (`npm run e3:selftest --prefix experiments`) : copies intactes des fonctionnalités 1 et 2 : 0 violation, 0 ligne de `raw`, 0 régression sur 12 et 18 comparaisons ; fonctionnalité 3 écrite à la main pour enfreindre la `policy` : `VRN601` (`accent` réservé, correction proposée `sunken`) et `VRN602` (une ligne de `raw`) détectés, 0 régression sur 12. Ce ne sont **pas** des résultats.

| Fonctionnalité | Violations de `policy` | Lignes de `raw` | Régressions visuelles |
|---|---|---|---|
| 1 | _en attente_ | _en attente_ | _en attente_ |
| 2 | _en attente_ | _en attente_ | _en attente_ |
| 3 | _en attente_ | _en attente_ | _en attente_ |

- **Verdict H3** : _en attente des exécutions._

## Défauts de Vernis observés pendant les expériences

- **`vernis audit` ignorait la configuration** : il appliquait toujours le jeu intégré, alors que le doc 05 §6 promettait les valeurs de la `policy`. Corrigé : avec une configuration dont l'`entry` existe, `audit` applique les `defaults` et le plancher de la `policy` ; `summary.rules` dit quel jeu a servi ([D-050](decisions.md)).
- **`truncate` sur un élément en ligne** (échantillon de E2) : sans effet, et son `nowrap` aggrave le débordement ; `VRN502` n'a pas de correction à proposer (doc 07, question 30).
- **Défauts visuels hors garanties** (captures de E1) : dans `examples/landing`, le bouton « Choose Pro » (`surface accent`) se confond avec la carte mise en avant (`surface accent`) ; le badge « Most popular », un `row` dans un `stack`, s'étire sur toute la largeur de la carte. Le contraste du texte est bon, donc `check` est vert : une garantie de distinction (v1) attraperait le premier (doc 07, question 31) ; le second relève de l'écriture de l'exemple.
- **Unité de comptage d'`audit`** : le nombre de diagnostics dépend du nommage des classes (doc 07, question 32).
- **Coût de la *skill*** sur une session courte (doc 07, question 33).
