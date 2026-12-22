# Brief: registration form of the arts centre Maison des arts de Rocheval

Build a single, static, production-quality web page: the second step of the online registration for the evening
workshops of a municipal arts centre, for adults who are not used to online forms. The page is in French.
Write the page in `index.html` in the current folder. No JavaScript, no external fonts, no images (use
inline SVG or CSS shapes for icons and photos). When you are done, reply with one line: `DONE`.

## Quality bar

The page is shipped as is to real visitors, so it must:

- look good and be fully usable on phones and on large desktop screens;
- follow the visitor's light or dark preference;
- be accessible: readable text, usable controls, visible keyboard focus.

## Content, in this order

Write every text between double quotes exactly as given. Do not add sections, texts, icons or
illustrations that are not listed here. All the visible texts are given: there is none to invent.

The page shows the form as it comes back after a first attempt: some answers are filled in, two are refused.

1. **Header**: the name "Maison des arts de Rocheval" (link to `#top`); a navigation with three links: "Ateliers"
   (current page), "Tarifs", "Contact"; a link "Mon compte" with a person icon.
2. **Title and progress**: the title "Inscription aux ateliers 2027"; the sentence "Votre dossier est enregistré à
   chaque étape."; an ordered list of four steps: "Vos coordonnées" (done, with a check icon), "Votre atelier"
   (current step), "Récapitulatif" and "Paiement" (both still to come).
3. **Error summary**, in a box that stands out, with one warning icon: the title "Deux réponses sont à corriger" and two
   links to the fields concerned: "Le créneau n'est pas choisi" and "Le justificatif est trop lourd".
4. **Workshop** (title "Votre atelier"): one choice among five, each a large clickable block with a radio button, a
   name, a teacher and a price. The second is selected. The fourth cannot be chosen and carries the label "Complet".
   - "Céramique" · "Inès Vauquelin" · "180 € par trimestre"
   - "Gravure et linogravure" · "Bastien Orsel" · "165 € par trimestre"
   - "Photographie argentique, développement et tirage en laboratoire" · "Maud Kerivel" · "210 € par trimestre"
   - "Dessin de modèle vivant" · "Théo Lassagne" · "150 € par trimestre"
   - "Reliure" · "Agathe Brémond" · "175 € par trimestre"
5. **Time slot** (title "Votre créneau"): one choice among eight small options, none selected: "Lundi 18 h", "Lundi 20 h",
   "Mardi 18 h", "Mardi 20 h", "Mercredi 18 h", "Jeudi 18 h", "Jeudi 20 h", "Vendredi 18 h". "Lundi 20 h" and "Jeudi 18 h"
   cannot be chosen. The group is in error, with the message "Choisissez un créneau parmi ceux qui restent."
6. **Your practice** (title "Votre pratique"):
   - a select labeled "Votre niveau" with the options "Débutant" (selected), "Intermédiaire" and "Confirmé", and the hint
     "Tous les ateliers acceptent les débutants.";
   - a text area labeled "Votre projet en quelques mots", filled with "J'aimerais imprimer une petite série de cartes
     pour l'anniversaire de ma mère.", and the hint "Facultatif, 300 caractères au maximum.";
   - three checkboxes: "Louer un tablier" (checked), "Louer un casier", "Recevoir la lettre mensuelle".
7. **Reduced price** (title "Tarif réduit"): the sentence "Joignez votre attestation pour obtenir la réduction."; one file
   already attached, shown with a file icon, its name
   "attestation_quotient_familial_2026_maison_des_arts_de_rocheval_signee.pdf", its size "8,4 Mo" and an icon-only button
   with the accessible name "Retirer le fichier"; the error message "Ce fichier dépasse la limite de 5 Mo."; a button
   "Choisir un autre fichier".
8. **Summary** (title "Votre inscription"), beside the form on large screens and after it on phones: four lines of a label and
   an amount, then a total that stands out: "Atelier de gravure" "165 €"; "Location du tablier" "12 €";
   "Adhésion annuelle" "20 €"; "Réduction" "En attente"; "Total à payer" "197 €".
9. **Actions and footer**: at the end of the form, a main button "Continuer", a secondary button "Enregistrer et quitter" and
   a link "Revenir à l'étape précédente". In the footer, three links "Mentions légales", "Données personnelles",
   "Accessibilité"; the small print "Une question ? Appelez l'accueil au 01 99 00 27 14, du mardi au samedi."

## Technology: Tailwind CSS v4, with an automatic audit

- Style the page with Tailwind utility classes in `index.html`. `input.css` already contains
  `@import "tailwindcss";`; you may add `@theme` values there. Do not write other CSS files.
- `index.html` must link `dist/tailwind.css`.
- Run `node check.mjs` to build `dist/tailwind.css`, take screenshots of the page at 375 px and
  1440 px wide, in light and dark mode (`screenshots/*.png`), and audit the rendered page in a real
  browser. The audit prints JSON: each diagnostic names the element (`where.selector`), what was
  measured, what is expected, and at which widths and color schemes. Fix the page, run it again, and
  repeat until it reports no error and the screenshots look right, then stop. One exception is
  accepted: a wide table that scrolls inside its own container is reported as `fits`; leave it.
