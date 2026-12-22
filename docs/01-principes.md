# 01 — Principes de conception

Chaque décision du langage et de l'outil doit pouvoir se justifier par l'un de ces principes. En cas de conflit, l'ordre de la liste fait foi.

1. **Une garantie se mesure sur le rendu réel.** Le vérificateur affiche les pages dans un vrai navigateur. L'analyse du code ne suffit pas : c'est le rendu final qui compte, quel que soit le CSS qui l'a produit (y compris `raw` et le CSS existant du site).
2. **Les règles du design system sont la loi.** Une politique (`policy`) ne peut pas être assouplie par un composant.
3. **Défauts sûrs.** Chaque composant hérite d'un jeu de garanties par défaut. L'agent n'écrit `ensures` que pour renforcer ou, avec justification, assouplir.
4. **L'intention plutôt que les valeurs.** L'agent décrit des rôles (`surface raised`, `text muted`), pas des valeurs (`#6b7280`, `14px`).
5. **Le thème est la seule source de valeurs** pour les couleurs, espacements, tailles de texte, rayons, ombres et durées (doc 04 §2). Les longueurs littérales (`16rem`, `65ch`) ne sont admises qu'aux positions que le schéma type `LENGTH` (contraintes de mise en page : `grid min`, `switch at`, `center max`, `width`, `min`, `max`, `measure`) et dans les seuils des garanties (`tap >= 44px`, `text >= 14px`).
6. **Des erreurs écrites pour l'agent** : localisées dans la source, mesurées, avec une correction proposée, en JSON et en texte.
7. **Une échappatoire explicite et comptée** : `raw { }`. Toujours possible, toujours signalée dans le rapport.
8. **Un vocabulaire familier aux modèles** : des mots anglais courts, déjà connus du monde CSS, Tailwind et design (`stack`, `row`, `grid`, `gap`, `pad`, `surface`). Ils coûtent un token et les modèles en connaissent déjà le sens.
9. **Une sortie en CSS standard**, sans JavaScript à l'exécution, utilisable avec n'importe quel HTML : statique, React, Vue, Svelte, Twig, Blade…
10. **Une adoption progressive** : en mode intégration, Vernis coexiste avec le CSS existant, sans reset global ni sélecteur global.
11. **Le déterminisme** : même source et même thème donnent le même CSS, à l'octet près, pour des diffs propres.
12. **L'économie** : chaque concept tient en une ligne. La *skill* qui apprend le langage à un agent vise moins de 2 600 tokens, mesurés avec le tokenizer de Claude Opus 5.5 ([D-065](decisions.md)) ; ce qui ne sert qu'aux sites existants est dans une seconde *skill*, lue seulement alors ([D-073](decisions.md)).
