# Brief de revue — prototype v0 de Vernis

> Document destiné à l'agent de revue. Il décrit **quoi** relire, **comment**, et **où écrire** le retour. Rédigé le 2026-12-19, après les jalons J0 à J9.

## 1. Contexte

Vernis est un langage de style pour agents IA : il compile des fichiers `.vrn` en CSS standard et vérifie des garanties sur le rendu réel (Chromium, axe-core). La spécification est dans `docs/` (en français) ; `CLAUDE.md` fixe les règles du projet. Le prototype v0 a été construit jalon par jalon (J0 → J9, doc 06 §5), en partie par des sous-agents travaillant sans supervision humaine : la revue doit donc être **indépendante et exigeante**.

Historique : `git log --oneline` (un commit par jalon, plus un commit de documentation et un commit « theme: white text on the accent fill »). Décisions d'implémentation : `docs/decisions.md`, entrées D-040 et suivantes. Questions ouvertes : `docs/07-questions-ouvertes.md`.

## 2. Règles pour l'agent de revue

- **Ne modifie aucun fichier** du dépôt, à l'exception du document de retour (§6). Ne commite rien d'autre que ce document.
- Ne lance **aucune** expérience qui consomme de l'API (E2, E3) et n'envoie aucun contenu du dépôt à un service extérieur.
- Tu peux lancer les commandes du projet, créer des fichiers temporaires **hors du dépôt** (dossier temporaire du système) pour essayer Vernis.
- Chaque constat doit être **vérifié** (commande lancée, fichier et ligne lus) ; distingue ce qui est démontré de ce qui est probable.

## 3. Ordre de lecture

1. `CLAUDE.md`, `README.md`.
2. `docs/01` à `docs/08`, puis `docs/decisions.md`, `docs/07-questions-ouvertes.md`, `docs/experiences.md`, `docs/revue-2026-12-19.md` (revue de la spécification faite avant l'implémentation).
3. Le code : `src/` (schéma, lexer, parseur, résolution, thème, compilation, garanties, vérificateur, rapport, CLI, skill), `tests/`, `fixtures/`, `examples/`, `skill/`, `experiments/`.

## 4. Ce qu'il faut vérifier

### 4.1 Critères d'acceptation et jalons
- Doc 06 §10 (critères d'acceptation de la v0) : chacun est-il **réellement** tenu ? Preuve à l'appui.
- Doc 06 §5 : pour chaque jalon J0 → J9, les critères « terminé quand » sont-ils couverts par des tests qui échoueraient si le critère était violé (pas seulement des tests qui passent) ?
- Doc 08 §6 (définition de « terminé ») : décisions consignées, spécification mise à jour, un commit par jalon.

### 4.2 Conformité à la spécification
- Le comportement du code correspond-il aux docs 02 à 05 ? Relève chaque écart, et vérifie qu'il est consigné dans `decisions.md` **et** reporté dans la spécification. Un écart non consigné est un défaut.
- Contradictions entre documents (y compris entre `decisions.md` et les docs mis à jour).
- Fonctionnalités v1 implémentées par erreur, ou fonctionnalités v0 manquantes (vocabulaire du doc 06 §2, CLI du doc 04 §6, configuration du doc 04 §7, catalogue des codes du doc 04 §5).

### 4.3 Règles de `CLAUDE.md`
- `src/schema/` source unique des mots-clés et des codes : cherche toute signature, échelle ou code `VRNxxx` recopié ailleurs (parseur, compilateur, skill, tests, docs).
- Format des diagnostics (code du catalogue, position, mesure, correction applicable) ; messages et sortie CLI en anglais ; documentation en français.
- Pipeline en fonctions pures, sans exception pour une erreur de l'utilisateur (cherche les `throw` atteignables par une entrée invalide : essaie des entrées malformées).
- Déterminisme : sortie CSS identique à l'octet, LF, chemins en `/`, pas d'horodatage, versions figées ; ordre des diagnostics stable.
- Windows : CRLF en entrée, pas de `\` dans la map ni le rapport, scripts npm sans shell POSIX.
- Dépendances : chacune figée et consignée.

### 4.4 Qualité et justesse
- Bugs de correction (bugs logiques, cas limites, régressions) : lexer, parseur (reprise après erreur), validation, génération du thème (contrastes, gamut), compilation (ordre, couches, `surface`, `lift`, variantes, états, `raw`, `target`), garanties (précédence, `relax`, `policy`), vérificateur (attribution, regroupement, périmètre, seuils, mode sombre), corrections (applicables ? corrigent-elles vraiment ?), import de tokens (DTCG, css-vars, `map`), skill (budget, exemple valide).
- Tests : couverture des cas d'erreur, tests trop faibles ou tautologiques, tests fragiles (dépendants de la plateforme, du temps, de l'ordre).
- Performance (doc 04 §8).
- Sécurité élémentaire : serveur local (sortie du dossier `root`), chemins de `use` et de `theme from`, lecture de fichiers.

### 4.5 Expérience d'un agent (le but du produit)
Fais toi-même la boucle de `CLAUDE.md` sur un petit projet neuf, dans un dossier temporaire :
1. `node dist/cli.js init`, puis écris quelques composants et une page HTML ;
2. introduis volontairement des défauts (débordement, contraste, bouton trop petit, texte trop petit, classe inconnue, valeur littérale, `raw` avec transition) ;
3. lance `check --format json`, applique la première correction, recommence.
Note chaque message obscur, position fausse, correction inapplicable ou qui ne corrige pas. Lis aussi `skill/vernis-authoring/SKILL.md` comme le ferait un agent : suffit-il pour écrire du Vernis correct sans lire la spécification ?

### 4.6 Points signalés par les agents d'implémentation (à évaluer)
Les agents d'implémentation ont eux-mêmes signalé les points suivants. Pour chacun, dis si le choix est justifié, consigné et cohérent avec la spécification, ou s'il cache un défaut.

- **J3 (D-044)** : la sortie CSS lisible est imprimée par Vernis, et non par Lightning CSS (qui fusionne les règles et réécrit les valeurs) ; Lightning CSS ne sert qu'aux blocs `raw` et à `--minify`.
- **J5 (D-046)** :
  - `surface none` rend désormais les rôles du parent ;
  - le fond accent vise 0.05 au-dessus de la cible, parce qu'axe-core arrondit les couleurs ;
  - en mode création sans bloc `page`, le fond sombre est celui du navigateur : le contraste n'est pas garanti (question 19) ;
  - VRN902 n'a pas de test automatique ;
  - c'est l'élément le plus profond qui déborde qui est signalé.
- **J6 (D-047)** :
  - trois suggestions du tableau `fits` (`switch at` plus grand, `grid min` plus petit, `measure`) ont été retirées comme inefficaces ;
  - les diagnostics de rendu pointent sur la déclaration que modifie la première correction ;
  - les corrections qui insèrent `"<reason>"` laissent un texte à remplacer qui compile (question 23) ;
  - un élément sans classe n'a pas de correction (question 22) ;
  - le snapshot de rendu contient des ratios mesurés par axe, peut-être instables selon la plateforme.
- **J7 (D-048)** :
  - le test de non-régression fige la taille des éléments masqués ; est-ce une lecture fidèle du critère de J7 (doc 06 §5) ?
  - le mode intégration est autorisé sans `theme from` (question 24) ;
  - une valeur dérivée qui manque sa cible de contraste est remplacée par la couleur de texte de la surface, si bien que VRN304 ne signale que les valeurs du design system (question 25) ;
  - pas de VRN305 pour un thème importé ;
  - polices non mappées remplacées par `inherit` ;
  - pas de rampe de gris pour un thème importé ;
  - pour un bouton trop petit, la taille mesurée et la taille annoncée par la correction ne viennent pas de la même mesure et semblent incohérentes.
- **J8 (D-049)** :
  - budget de la skill estimé (environ 1 640 tokens selon caractères / 3,5), jamais mesuré par l'API ;
  - le générateur de la skill importe `src/cli.ts`, ce qui charge Playwright ;
  - ce que le budget a fait sortir de la skill est listé dans la question 28.
- **J9 (D-050)** :
  - `audit` applique désormais `defaults` et la `policy` de la configuration ;
  - `build()` a été découpé en `prepare()` puis compilation ;
  - la comparaison d'images a été déplacée dans `src/check/regression.ts` et `src/util/png.ts` ;
  - Tailwind est installé dans `experiments/package.json` ;
  - les options `claude -p` du lanceur d'expériences n'ont jamais été exécutées ;
  - biais de mesure de E2 (question 32) et biais d'auteur de E1 ;
  - `truncate` sur un élément inline n'a aucun effet (question 30) ;
  - le bouton accent se fond dans la carte accent sans qu'aucune garantie ne le détecte (question 31) ;
  - déterminisme vérifié sous Windows seulement.

## 5. Commandes utiles

```bash
npm install
npm run typecheck
npm run test:unit
npm run test:render
npm test
npm run build
npm run skill            # doit régénérer SKILL.md à l'identique
node dist/cli.js check --config examples/landing/vernis.config.json --format json
node dist/cli.js check --config examples/ds-integration/vernis.config.json --format json
node dist/cli.js audit --pages <page.html>
```

## 6. Document de retour

Écris le retour dans **`docs/retour-revue-v0.md`**, en français, avec cette structure :

1. **Verdict** : la v0 est-elle acceptable en l'état ? (oui / oui avec réserves / non), en cinq lignes au plus.
2. **Résultats des commandes** : typecheck, tests (nombre, durée), build, `check` sur les deux exemples, régénération de la skill.
3. **Critères d'acceptation** (doc 06 §10) : tableau critère → tenu / partiel / non tenu → preuve.
4. **Jalons** : un paragraphe par jalon J0 → J9 (tenu ou non, preuves, manques).
5. **Constats**, numérotés `R-001`, `R-002`…, triés par gravité :
   - **bloquant** (la v0 ne tient pas une promesse centrale ou produit un résultat faux), **majeur** (écart à la spécification, bug réel, règle de `CLAUDE.md` violée), **mineur** (qualité, lisibilité, test faible), **suggestion** ;
   - pour chacun : gravité, fichier et ligne (`src/…:42`), description, **comment le reproduire** (commande ou entrée), correction proposée, et renvoi à la spec ou à la décision concernée.
6. **Expérience agent** (§4.5) : le déroulé de la boucle, les frictions rencontrées.
7. **Écarts à la spécification** : liste des écarts trouvés, avec « consigné : oui/non ».
8. **Questions pour l'humain** : décisions produit à prendre (en plus de celles du doc 07), dont le lancement de E2 et E3.

Commite uniquement ce fichier, avec le message `review: v0 feedback` et la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
