# Brief: menu page of the restaurant Oat & Ember

Build a single, static, production-quality web page: the menu of the evening of a neighborhood restaurant
that cooks over a wood fire, for guests who choose a dish or a table, often on their phone.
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

1. **Header**: the name "Oat & Ember" (link to `#top`); a navigation with four links: "Menu" (current page),
   "Our story", "Private dining", "Gift cards"; a button "Book a table".
2. **Introduction**: the title "Dinner, cooked over embers"; the paragraph "A short menu that follows the market.
   Everything passes through the fire, even dessert."; the line "Open tonight until 22:30" with a small round dot
   before it; one illustration, a flame above three logs.
3. **Key** (title "How to read the menu"): four labels, each with its own small icon: "Vegetarian", "Vegan",
   "Gluten-free", "Contains nuts". The same icons mark the dishes below, where they stand alone and carry the
   label as their accessible name.
4. **Dishes** (title "On the menu tonight"): three groups, each with a subtitle. Every dish has a name, a
   description and a price. The icons are given in parentheses.
   - Group "To share", four dishes:
     - "Charred leeks" · "Romesco, toasted hazelnuts, parsley oil" · "11 €" (vegan, gluten-free,
       contains nuts)
     - "Ember bread" · "Cultured butter, smoked salt" · "6 €" (vegetarian)
     - "Oysters under coals" · "Six, with seaweed butter" · "18 €" (gluten-free)
     - "Burnt aubergine" · "Tahini, pomegranate, mint" · "12 €" (vegan, gluten-free)
   - Group "From the fire", four dishes:
     - "Whole sea bream" · "Fennel, lemon leaves, new potatoes" · "27 €" (gluten-free)
     - "Slow-roasted shoulder of salt-marsh lamb with juniper, blackcurrant and buttermilk potatoes" ·
       "For two, please allow forty minutes" · "58 €" (gluten-free)
     - "Hispi cabbage" · "Miso, brown butter, crisp buckwheat" · "19 €" (vegetarian)
     - "Dry-aged rib of beef" · "Bone marrow, watercress" · "34 €" (gluten-free). This dish is not available:
       it is visibly set back and carries the label "Sold out tonight".
   - Group "To finish", three dishes:
     - "Smoked milk ice cream" · "Burnt honey, rye crumbs" · "9 €" (vegetarian)
     - "Pears in the ashes" · "Walnuts, bay leaf syrup" · "10 €" (vegan, gluten-free, contains nuts)
     - "Two cheeses" · "Quince, seeded crackers" · "13 €" (vegetarian)
5. **Set menus** (title "Let the kitchen decide"): two panels of equal importance, without illustration.
   - "The short table" · "Four plates, chosen each morning." · "42 € per person" · button "Book the short table"
   - "The long table" · "Seven plates and a glass from the cellar with every one of them, for the whole table."
     · "88 € per person" · button "Book the long table"
6. **Allergens** (title "Allergens by dish"): a table with eight columns, "Dish", "Gluten", "Milk", "Eggs", "Fish",
   "Nuts", "Celery", "Mustard", and five rows. Every cell holds a word, "Yes", "No" or "Traces":
   - Charred leeks: No, No, No, No, Yes, Traces, No
   - Ember bread: Yes, Yes, No, No, Traces, No, No
   - Whole sea bream: No, No, No, Yes, No, Yes, No
   - Hispi cabbage: Traces, Yes, No, No, No, No, Yes
   - Smoked milk ice cream: Yes, Yes, Yes, No, Traces, No, No
7. **Notice**, in a box that stands out, with one warning icon: "Tell us about allergies when you book. Our kitchen
   handles nuts, gluten and shellfish every day."
8. **Visit** (title "Find us"): the address "14 Tannery Lane, Millbrook"; the phone link "+44 1632 960 184"; the opening
   hours as four lines of a day and a time: "Monday" "Closed"; "Tuesday to Thursday" "18:00 to 22:30";
   "Friday and Saturday" "18:00 to 23:30"; "Sunday" "12:00 to 16:00". The second line is today and is marked with the
   word "Today".
9. **Footer**: three links "Privacy", "Accessibility", "Work with us"; the small print "Prices include tax.
   Service is not included."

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
