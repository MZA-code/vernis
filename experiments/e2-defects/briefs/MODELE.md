<!--
MODÈLE DE BRIEF, à copier dans briefs/<nom>.md (nom en minuscules : article.md, dashboard.md…).
Les commentaires comme celui-ci ne sont jamais envoyés à l'agent. Remplis chaque [[…]].

Règles :
1. Choisis une page différente de celles déjà utilisées (événement, boutique, réglages d'application).
   Exemples : article long avec notes, tableau de bord, formulaire en plusieurs parties, page de résultats de
   recherche, menu de restaurant, documentation technique.
2. Mets entre "guillemets droits" chaque texte que la page doit contenir mot pour mot. Un script vérifie leur
   présence. N'utilise pas les guillemets pour autre chose. Prévois-en au moins 20.
3. Compte tout ce qui se compte : lignes d'un tableau, cartes, icônes, images.
4. Quand l'agent doit inventer un texte, donne sa longueur : one sentence, two sentences, about 80 words.
5. Ne parle ni de Vernis, ni de Tailwind, ni de CSS, ni de tailles en pixels, ni de contraste.
6. Mets une ou deux difficultés naturelles : un mot ou une URL très longs, un tableau large, un état d'erreur,
   un élément désactivé, beaucoup de petits éléments cliquables.
7. Le brief peut être en français ou en anglais. Garde les titres "Quality bar" et "Content" tels quels.
8. Ne le montre pas à l'agent qui développe Vernis avant la fin de la série.

Vérifier : node experiments/e2-defects/briefs.mjs <nom>   (n'affiche pas le contenu)
-->
# Brief: [[type de page et nom fictif, par exemple: long article of the magazine Tidelines]]

Build a single, static, production-quality web page: [[une phrase qui dit ce qu'est la page et pour qui]].
Write the page in `index.html` in the current folder. No JavaScript, no external fonts, no images (use
inline SVG or CSS shapes for icons and photos). When you are done, reply with one line: `DONE`.

## Quality bar

The page is shipped as is to real visitors, so it must:

- look good and be fully usable on phones and on large desktop screens;
- follow the visitor's light or dark preference;
- be accessible: readable text, usable controls, visible keyboard focus.

## Content, in this order

Write every text between double quotes exactly as given. Do not add sections, texts, icons or
illustrations that are not listed here.

<!-- De 6 à 9 parties numérotées. Les deux premières montrent le niveau de précision attendu : remplace-les. -->
1. **Header**: the name "[[nom du site]]" (link to `#top`) and a navigation with four links: "[[lien 1]]",
   "[[lien 2]]" (current page), "[[lien 3]]", "[[lien 4]]".
2. **Introduction**: the title "[[titre de la page]]"; one paragraph of two sentences that you write; one main button
   "[[action principale]]" and one secondary button "[[action secondaire]]". No illustration.
3. **[[partie 3]]** (title "[[titre]]"): [[contenu exact: nombre d'éléments, et pour chacun ses textes, ses icônes]].
4. **[[partie 4]]** (title "[[titre]]"): [[par exemple un tableau: colonnes, puis chaque ligne avec ses valeurs]].
5. **[[partie 5]]** (title "[[titre]]"): [[contenu exact]].
6. **Footer**: three links "[[lien]]", "[[lien]]", "[[lien]]"; the small print "[[mentions]]".
