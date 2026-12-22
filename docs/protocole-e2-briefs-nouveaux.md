# Protocole : E2 sur des briefs nouveaux

**État : projet.** Rien n'est lancé. Ce texte devient définitif quand l'humain donne son accord et que les trois cases ci-dessous sont remplies ; il est alors commité **avant** la première session, et la règle de lecture ne change plus.

- [x] Taille choisie : **5 sessions par case, 30 au total** (§3), décision de l'humain du 22 décembre 2026
- [ ] Briefs : …, …, … ; écrits par … (§2)
- [ ] Accord de l'humain pour la dépense : date, montant maximal

## 1. Question

**À contenu égal, sur des pages que Vernis n'a jamais vues, un agent dépense-t-il moins avec Vernis qu'avec Tailwind et `vernis audit`, sans que la page soit moins bonne ?**

La série du 22 décembre 2026 ne répond pas ([résultats](experiences.md)) : Vernis avait été corrigé d'après ses trois briefs, ses pages étaient plus légères, et leur qualité n'a pas été notée.

## 2. Briefs

- **Trois briefs nouveaux**, écrits d'après [`MODELE.md`](../experiments/e2-defects/briefs/MODELE.md), de préférence par une personne qui ne développe pas Vernis. L'agent qui développe Vernis ne les lit pas avant la fin des sessions.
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
| **5** | **30** | **21 $** | **46 %** | **83 %** | **99 %** |

**Choix : 5 sessions par case.** L'écart attendu est de 7 à 11 % ; avec 3 sessions, un résultat « non démontré » serait probable même si Vernis est vraiment moins cher. Ce nombre ne change pas en cours de route : ajouter des sessions parce que le résultat est presque significatif fausserait le test.

Calcul : `node experiments/e2-defects/power.mjs experiments/e2-defects/results-series.json experiments/e2-defects/runs-series`. Il suppose que les nouvelles pages varient autant que les anciennes.

## 4. Mesures

1. **Critère principal, unique** : le coût de la session (`total_cost_usd`) pour 1 000 caractères de texte de la page livrée. Le texte dépend du brief, pas de la technologie, contrairement au nombre d'éléments HTML.
2. **Qualité, à l'aveugle** : une personne au moins note chaque page de 1 à 5 sur trois critères (aspect général ; alignements et espacements ; lecture et contenu), sur des captures mélangées et sans nom. La note d'une page est la moyenne des trois.
3. **Secondaires, descriptives** : coût brut, coût pour 100 éléments, textes obligatoires manquants, violations ni acceptées ni déclarées, itérations, tours, tokens produits, durée.

## 5. Lecture, fixée d'avance

Test de permutation exact, bilatéral, stratifié par brief, au seuil de 5 % (`compare.mjs`).

| Critère principal | Note à l'aveugle, Vernis moins Tailwind | Conclusion |
|---|---|---|
| Vernis moins cher, p < 0,05 | au moins −0,5 | **Vernis coûte moins cher à contenu égal, pour une qualité comparable** |
| Vernis moins cher, p < 0,05 | sous −0,5 | Vernis coûte moins cher, mais livre des pages moins bonnes : l'avantage n'est pas établi |
| p ≥ 0,05 | quelle qu'elle soit | aucune différence de coût démontrée ; ce n'est pas la preuve d'une égalité |
| Tailwind moins cher, p < 0,05 | quelle qu'elle soit | Vernis coûte plus cher à contenu égal |

- Le seuil de −0,5 point est une convention. Avec aussi peu de pages, la note ne démontre pas une égalité : elle sert d'alerte.
- **Contenu manquant** : une page à laquelle il manque plus de 10 % des textes obligatoires est signalée, et le résultat est donné avec et sans elle. La conclusion est celle qui inclut toutes les pages.
- **Défauts** : si un bras livre des violations ni acceptées ni déclarées et pas l'autre, c'est écrit à côté de la conclusion.
- **Par brief**, on ne parle d'écart que si toutes les valeurs d'un bras sont au-dessus de toutes celles de l'autre.

**Aucune session n'est écartée ni relancée** à cause de son résultat. Une session interrompue par une panne (réseau, limite de débit) est relancée une fois, et c'est signalé. Une page non livrée compte avec son coût dans les mesures secondaires et est signalée ; elle n'a pas de coût rapporté au contenu.

## 6. Limites connues d'avance

- **L'aveugle est imparfait** : les pages Vernis partagent un thème par défaut que quelqu'un qui connaît Vernis peut reconnaître. Mieux vaut un évaluateur qui ne le connaît pas, et deux plutôt qu'un.
- Un seul modèle, trois pages, des pages écrites de zéro : la reprise d'une page existante reste à mesurer ([question 62](07-questions-ouvertes.md)).
- Le vérificateur des deux bras est celui de Vernis.

## 7. Marche à suivre

```bash
node experiments/e2-defects/briefs.mjs                       # les trois briefs sont prêts
npm run build
node experiments/e2-defects/prepare.mjs --out <dossier> --runs 5 --techs vernis,tailwind-audit --briefs <a>,<b>,<c>
node experiments/e2-defects/series.mjs <dossier> --model claude-opus-5-5 --max-total-usd 27     # simulation
# accord de l'humain, protocole commité, puis la même commande avec --approved
node experiments/e2-defects/measure.mjs <dossier>
node experiments/e2-defects/rating.mjs <dossier>             # page de notation ; noter AVANT de lire les coûts
node experiments/e2-defects/aggregate.mjs <dossier> --out experiments/e2-defects/results-new.json --collect experiments/e2-defects/runs-new
node experiments/e2-defects/content.mjs experiments/e2-defects/results-new.json experiments/e2-defects/runs-new
node experiments/e2-defects/rating.mjs --score <notes.json> --key <dossier>/.rating-key.json
```

La page de notation est `<dossier>/.rating/index.html` : elle s'ouvre directement dans un navigateur, garde les notes au fur et à mesure et les enregistre dans un fichier. La clé, `<dossier>/.rating-key.json`, ne s'ouvre qu'après.
