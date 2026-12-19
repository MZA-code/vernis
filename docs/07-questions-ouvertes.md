# 07 — Questions ouvertes

Les questions tranchées le sont dans [`decisions.md`](decisions.md) ; celles-ci restent à décider par l'humain, ou à éclairer par les expériences.

## Produit

1. **Le nom.** « Vernis » est un nom de code : une fine couche qui protège et met en valeur ce qu'elle recouvre. À confirmer, après vérification de disponibilité (npm, nom de domaine, GitHub).
2. **TypeScript ou Rust ?** Le prototype est en TypeScript pour aller vite avec Playwright. Comme Rattle, le compilateur pourrait passer en Rust pour la vitesse, mais le goulot d'étranglement sera le rendu navigateur, pas la compilation.
3. **Des garanties prouvées plutôt que mesurées ?** Les garanties de rendu sont empiriques (un échantillon de largeurs). Peut-on prouver certaines propriétés pour toutes les largeurs, par exemple par analyse d'intervalles sur les contraintes de mise en page ? Ce serait le vrai « Rattle du style ».
4. **L'esthétique.** Non mesurable aujourd'hui. Piste v2 : une garantie « douce » évaluée par un modèle de vision sur les captures, signalée en avertissement.
5. **Expressivité contre `raw`.** Quels besoins reviennent le plus souvent dans `raw` ? Les statistiques d'usage doivent guider l'enrichissement du vocabulaire.
6. **Mouvement et animation.** Quel vocabulaire minimal (`enter fade`, `motion calm`…) sans réintroduire la complexité des keyframes ?
7. **Contenu dynamique et internationalisation.** Textes longs, mots composés allemands, langues RTL, contenus générés : la garantie `stress` suffira-t-elle ?
8. **Intégration aux frameworks.** Faut-il des aides pour React, Vue ou Twig (autocomplétion des classes, types générés), ou la convention de classes suffit-elle ?
9. **Contenu de la *skill*.** Doit-elle inclure des exemples de corrections typiques pour réduire encore les itérations ?
10. **Licence.** Open source dès le prototype ?

## Ajoutées par la revue du 19 décembre 2026

11. **Valeurs du thème.** Les valeurs chiffrées du doc 04 §2 (espacements, `mood`, fonds des surfaces, ombres) sont des points de départ raisonnables, pas un choix esthétique validé. À revoir avec des captures, éventuellement avec `explore` (v1). **Observation de J2** : avec la règle actuelle (fond `accent` à L 0.60, texte blanc ou quasi noir selon ce qui contraste le plus), le texte sur l'accent est quasi noir pour **toutes** les teintes et tous les `mood` en mode clair : à L 0.60, le blanc plafonne vers 3.9 de contraste. C'est lisible et conforme à la spec, mais la plupart des boutons de marque ont un texte blanc. → Tranché par [D-043](decisions.md) : texte blanc et fond assombri, sauf pour les jaunes (teintes 80 à 120).
12. **Modes clair et sombre en intégration.** DTCG ne normalise pas les modes. Faut-il lire des fichiers de tokens par mode, ou des variables CSS redéfinies sous `prefers-color-scheme` ?
13. **DTCG et variables CSS.** En v0, les valeurs DTCG sont copiées. Faut-il une option pour pointer vers des variables CSS générées par ailleurs à partir de ces tokens (`--ds-color-brand-600`), afin que l'évolution du design system se propage sans recompiler ?
14. **`target` hors couche.** C'est le seul moyen simple de l'emporter sur le CSS existant, mais cela rend l'ordre de chargement important. À réexaminer avec `no-cascade-conflict` (v1) : peut-être une couche déclarée *après* les couches du site, ou `!important` en couche.
15. **Sites qui utilisent déjà `@layer`.** L'ordre de nos couches par rapport aux leurs dépend de l'ordre de déclaration. Faut-il une option `layerOrder` dans la configuration ?
16. **Préfixe par défaut.** `v-` est court mais entre en collision avec Vuetify. Faut-il un préfixe par défaut moins courant (`vn-`) ?
17. **Déterminisme du rendu.** Polices chargées depuis le réseau, images lentes, animations : faut-il bloquer le réseau extérieur pendant `check`, ou figer les polices, pour que les mesures soient reproductibles ?
18. **Validation des suggestions.** Le vérificateur pourrait appliquer lui-même la première suggestion et revérifier avant de la proposer (coût : une passe de rendu de plus). Utile en v1 ?
19. **Fond par défaut sans bloc `page`.** En mode création sans `page`, le fond du mode sombre est le canevas du navigateur : `muted` n'y est pas garanti et axe ne lit pas le fond (`VRN501`). Faut-il que le reset émette toujours `background: var(--v-bg); color: var(--v-fg)` sur `body`, ou un avertissement quand `page` manque ? (observé en J5)
20. **Simulation de l'échec de Chromium.** `VRN902` n'est pas testé automatiquement : Playwright lit l'emplacement des navigateurs au chargement du module. Une option interne (chemin de l'exécutable) le permettrait.
21. **Corrections de `fits` plus riches.** v0 ne calcule que `row … wrap` ; `switch at`, un `grid min` plus petit ou `truncate` demandent de savoir quel enfant déborde (J6). → Tranché par [D-047](decisions.md) : `switch at`, `max` au lieu d'un `width` trop large, `min` abaissé et `truncate` ; `grid min` et `measure` ne suppriment jamais un débordement et ne sont pas proposés.
22. **Corrections d'éléments sans classe.** Un débordement, une zone tactile ou un texte trop petit sur un élément sans classe (un `<a>` dans un composant) est rattaché à l'ancêtre, mais aucune correction ne peut le viser : le message conseille d'en faire une partie. Faut-il proposer automatiquement la création d'une `part` (modification du `.vrn` **et** du HTML) ? (observé en J6)
23. **Raison factice.** Les corrections de `VRN210` insèrent `"<reason>"`, que l'agent doit remplacer. Faut-il refuser cette chaîne exacte (avertissement) pour qu'un agent pressé ne la laisse pas telle quelle ? (observé en J6)
24. **Mode intégration sans `theme from`.** [D-048](decisions.md) l'autorise avec le thème généré (valeurs claires, variables seulement) pour qu'un site sans tokens adopte Vernis progressivement. À confirmer : faut-il plutôt l'exiger, ou ajouter un avertissement ? (observé en J7)
25. **Repli des valeurs dérivées.** Une valeur dérivée qui manque sa cible (par exemple l'`accent` repris sur `inverse`) devient le texte de la surface ([D-048](decisions.md)) : lisible, mais le sens de la couleur se perd. Faut-il plutôt chercher une luminosité qui passe, comme le générateur, au prix d'une valeur qui n'existe pas dans le design system ? (observé en J7)
26. **Heuristique des candidats de `VRN303`.** Les familles de noms (`error` pour `danger`, `xxl` pour `2xl`, `md` pour `m`) sont des listes codées en dur dans l'import. Faut-il les rendre configurables, ou les apprendre des design systems courants ? (observé en J7)
27. **Mesurer la non-régression dans `check`.** Le test de J7 compare des captures avec et sans `vernis.css` (éléments de la fonctionnalité et des `target` masqués, et figés à leur taille). Faut-il en faire une option de `vernis check` en mode intégration (`--no-regression`), au prix d'une seconde passe de rendu ? (observé en J7)
