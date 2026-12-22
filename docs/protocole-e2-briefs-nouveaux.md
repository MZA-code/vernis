# Protocole : E2 sur des briefs nouveaux

**État : définitif**, commité le 22 décembre 2026 avant la première session. La règle de lecture ne change plus. **Série faite le même jour** : [résultats](experiences.md).

- **Taille** : 5 sessions par case, 30 au total (§3), décision de l'humain du 22 décembre 2026.
- **Briefs** : `catalogue`, `inscription`, `menu`, rédigés par une IA et fournis par l'humain. L'agent qui développe Vernis ne les a pas lus : il n'a vu que leurs noms, leur taille et le résultat du contrôle.
- **Accord de l'humain pour la dépense** : donné le 22 décembre 2026, 45 $ au plus, avec arrêt automatique. Les briefs étant presque deux fois plus longs que les anciens (environ 730 mots contre 390), le coût attendu est de 21 à 40 $.

## 1. Question

**À contenu égal, sur des pages que Vernis n'a jamais vues, un agent dépense-t-il moins avec Vernis qu'avec Tailwind et `vernis audit`, sans que la page soit moins bonne ?**

La série du 22 décembre 2026 ne répond pas ([résultats](experiences.md)) : Vernis avait été corrigé d'après ses trois briefs, ses pages étaient plus légères, et leur qualité n'a pas été notée.

## 2. Briefs

- **Trois briefs nouveaux**, écrits d'après [`MODELE.md`](../experiments/e2-defects/briefs/MODELE.md). Aucun texte obligatoire en commun avec les trois anciens. L'agent qui développe Vernis ne les lit pas avant la fin des sessions.
- **Contenus obligatoires** : chaque texte imposé est entre guillemets, chaque élément est compté, et rien ne doit être ajouté. C'est ce qui rend les pages comparables.
- **Contrôle** : `node experiments/e2-defects/briefs.mjs` signale un brief incomplet sans en afficher le contenu ; `prepare.mjs` refuse un brief qui n'est pas prêt.

## 3. Plan

- **Deux bras** : `vernis` et `tailwind-audit`, avec les consignes inchangées de `experiments/e2-defects/tech/`.
- **Vernis gelé** : étiquette `v0.1.0` ([D-087](decisions.md)). `series.mjs` refuse de démarrer si `src/`, `skill/` ou les dépendances ont changé.
- **Même modèle et même version de Claude Code** pour toutes les sessions : Claude Opus 5.5 (`claude-opus-5-5`), version de Claude Code notée au lancement.
- **Sessions neuves**, l'une après l'autre, bras alternés. Aucune session antérieure n'est réutilisée.

**Taille.** Simulation d'après la dispersion de la série précédente (10,5 % à l'intérieur d'une case). La puissance est la probabilité de voir un écart qui existe vraiment :

| Sessions par case | Total | Coût estimé | Écart réel de 7 % | de 11 % | de 16 % |
|---:|---:|---:|---:|---:|---:|
| 3 | 18 | 13 $ | 26 % | 61 % | 90 % |
| 4 | 24 | 17 $ | 37 % | 73 % | 96 % |
| **5** | **30** | **21 $** (anciens briefs) | **46 %** | **83 %** | **99 %** |

**Choix : 5 sessions par case.** L'écart attendu est de 7 à 11 % ; avec 3 sessions, un résultat « non démontré » serait probable même si Vernis est vraiment moins cher. Ce nombre ne change pas en cours de route : ajouter des sessions parce que le résultat est presque significatif fausserait le test.

Calcul : `node experiments/e2-defects/power.mjs experiments/e2-defects/results-series.json experiments/e2-defects/runs-series`. Il suppose que les nouvelles pages varient autant que les anciennes.

## 4. Mesures

1. **Critère principal, unique** : le coût de la session (`total_cost_usd`) pour 1 000 caractères de texte de la page livrée. Le texte dépend du brief, pas de la technologie, contrairement au nombre d'éléments HTML.
2. **Qualité, à l'aveugle** : 15 duels, 5 par brief. Chaque duel montre côte à côte une page de chaque bras, pour le même brief, sans nom, chaque page servant une fois ; les paires, l'ordre et le côté sont tirés au sort. Une personne au moins répond « gauche », « droite » ou « équivalentes ». Score de Vernis : 1 point par duel gagné, 0,5 par duel nul, sur 15. Avec plusieurs évaluateurs, la moyenne de leurs scores.
3. **Secondaires, descriptives** : coût brut, coût pour 100 éléments, textes obligatoires manquants, violations ni acceptées ni déclarées, itérations, tours, tokens produits, durée.

## 5. Lecture, fixée d'avance

Test de permutation exact, bilatéral, stratifié par brief, au seuil de 5 % (`compare.mjs`).

| Critère principal | Score de Vernis aux duels | Conclusion |
|---|---|---|
| Vernis moins cher, p < 0,05 | au moins 5 sur 15 | **Vernis coûte moins cher à contenu égal, sans que ses pages plaisent nettement moins** |
| Vernis moins cher, p < 0,05 | moins de 5 sur 15 | Vernis coûte moins cher, mais livre des pages moins bonnes : l'avantage n'est pas établi |
| p ≥ 0,05 | quel qu'il soit | aucune différence de coût démontrée ; ce n'est pas la preuve d'une égalité |
| Tailwind moins cher, p < 0,05 | quel qu'il soit | Vernis coûte plus cher à contenu égal |

- **Le seuil de 5 sur 15** est une alerte, pas une preuve d'égalité. Si les pages se valent et sans duel nul, elle se déclenche à tort dans 6 % des cas ; si Tailwind est préféré trois fois sur quatre, elle le voit dans 69 % des cas.
- **Pourquoi des duels** : un essai de notes de 1 à 5 sur la série précédente a donné 5 presque partout (moyennes 4,96 et 5,00) ; l'échelle ne montrait aucune préférence.
- **Contenu manquant** : une page à laquelle il manque plus de 10 % des textes obligatoires est signalée, et le résultat est donné avec et sans elle. La conclusion est celle qui inclut toutes les pages.
- **Défauts** : si un bras livre des violations ni acceptées ni déclarées et pas l'autre, c'est écrit à côté de la conclusion.
- **Par brief**, on ne parle d'écart que si toutes les valeurs d'un bras sont au-dessus de toutes celles de l'autre.

**Aucune session n'est écartée ni relancée** à cause de son résultat. Une session interrompue par une panne (réseau, limite de débit) est relancée une fois, et c'est signalé. Une page non livrée compte avec son coût dans les mesures secondaires et est signalée ; elle n'a pas de coût rapporté au contenu.

## 6. Limites connues d'avance

- **Les briefs sont écrits par une IA** : ils peuvent ressembler à ce que les modèles savent bien faire, dans les deux bras.
- **L'aveugle est imparfait** : les pages Vernis partagent un thème par défaut que quelqu'un qui connaît Vernis peut reconnaître. Mieux vaut un évaluateur qui ne le connaît pas, et deux plutôt qu'un.
- Un seul modèle, trois pages, des pages écrites de zéro : la reprise d'une page existante reste à mesurer ([question 62](07-questions-ouvertes.md)).
- Le vérificateur des deux bras est celui de Vernis.

## 7. Marche à suivre

```bash
node experiments/e2-defects/briefs.mjs                       # les trois briefs sont prêts
npm run build
node experiments/e2-defects/prepare.mjs --out <dossier> --runs 5 --techs vernis,tailwind-audit --briefs catalogue,inscription,menu
node experiments/e2-defects/series.mjs <dossier> --model claude-opus-5-5 --max-total-usd 45     # simulation
# accord de l'humain, protocole commité, puis la même commande avec --approved
node experiments/e2-defects/measure.mjs <dossier>
node experiments/e2-defects/rating.mjs <dossier>             # page des duels ; répondre AVANT de lire les coûts
node experiments/e2-defects/aggregate.mjs <dossier> --out experiments/e2-defects/results-new.json --collect experiments/e2-defects/runs-new
node experiments/e2-defects/content.mjs experiments/e2-defects/results-new.json experiments/e2-defects/runs-new
node experiments/e2-defects/rating.mjs --score <duels.json> --key <dossier>/.rating-key.json
```

La page des duels est `<dossier>/.rating/index.html` : elle s'ouvre directement dans un navigateur, garde les réponses au fur et à mesure et les enregistre dans un fichier. La clé, `<dossier>/.rating-key.json`, ne s'ouvre qu'après.
