# Brief: product page for a coat shop

Build a single, static, production-quality product page for "Nordlicht", a small outdoor clothing
shop. Write the page in `index.html` in the current folder. No JavaScript, no external fonts, no
images (use inline SVG or CSS shapes for photos). The page is in German. When you are done, reply with one line: `DONE`.

## Quality bar

The page is shipped as is to real visitors, so it must:

- look good and be fully usable on phones and on large desktop screens;
- follow the visitor's light or dark preference;
- be accessible: readable text, usable controls, visible keyboard focus.

## Content, in this order

1. **Header**: the name "Nordlicht" (link to `#top`), three links (Damen, Herren, Reparaturservice), a
   search field with a "Suchen" button, and an icon-only cart link with a badge "2".
2. **Breadcrumb**: Startseite / Damen / Wetterschutzbekleidung / Hochgebirgsregenmantel „Sturmvogel“.
3. **Product**: a large placeholder photo with a row of five small thumbnails; the title
   "Hochgebirgsregenmantel „Sturmvogel“"; the price 289,00 € with the old price 349,00 € struck through
   and a "−17 %" badge; "4,6 von 5 (128 Bewertungen)"; a short paragraph.
4. **Options**: a color choice (four round swatches: Tannengrün, Nachtblau, Schwefelgelb, Steingrau; the first
   is selected), a size choice (XS, S, M, L, XL, XXL; "M" is selected, "XS" is sold out), a quantity
   field, a primary button "In den Warenkorb" and a secondary button "Auf die Wunschliste".
5. **Delivery notice**, in a colored box: "Lieferung bis Donnerstag, wenn Sie innerhalb von 3 Stunden
   bestellen. Kostenlose Rücksendung innerhalb von 30 Tagen."
6. **Details** (title "Material und Pflege"): a two-column list of terms: Obermaterial (3-Lagen-Recyclingpolyamid),
   Wassersäule (20.000 mm), Atmungsaktivität (15.000 g/m²/24 h), Gewicht (412 g in Größe M), Artikelnummer
   (NL-2027-STURMVOGEL-REGENMANTEL-TANNENGRUEN-M).
7. **Size table** (title "Größentabelle"): columns Größe, Brust, Taille, Hüfte, Ärmellänge, Rückenlänge; one row per
   size with plausible centimeters.
8. **Reviews** (title "Bewertungen"): three reviews with a name, a date, stars and two or three sentences; one of them
   contains the link https://www.beispiel-forum.example/themen/regenmaentel-im-vergleich/sturmvogel-langzeittest.
9. **Related products** (title "Das passt dazu"): four cards with a placeholder photo, a name, a price and an
   "Ansehen" link.
10. **Footer**: links Impressum, Datenschutzerklärung, Allgemeine Geschäftsbedingungen, Widerrufsbelehrung; the small
    print "Alle Preise inkl. gesetzlicher Mehrwertsteuer, zzgl. Versandkosten."

## Technology: Vernis

- Style the page with Vernis: write `style/main.vrn` (the configuration `vernis.config.json` is
  ready) and use the generated classes in `index.html`. The skill `vernis-authoring` describes the
  language; read `.claude/skills/vernis-authoring/SKILL.md` first.
- `index.html` must link `dist/vernis.css`.
- Run `node check.mjs` to compile `dist/vernis.css`, take screenshots of the page, in light and dark
  mode (`screenshots/*.png`; look at the 375 px and 1440 px ones), and verify the rendered page in a
  real browser. The report is JSON: each diagnostic names the element, what was measured, what is
  expected, and often a fix; `node check.mjs --fix` applies the safe ones for you. Fix the page, run
  it again, and repeat until it reports no error and the screenshots look right, then stop.
