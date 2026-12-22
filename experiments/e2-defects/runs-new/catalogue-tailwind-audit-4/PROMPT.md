# Brief: search results of the public libraries of Fernhollow

Build a single, static, production-quality web page: the results of a search in the online catalogue of a network of
public libraries, for readers who compare several books and reserve one. It is a dense working page, not a marketing page.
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

1. **Header**: the name "Fernhollow Libraries" (link to `#top`); a navigation with four links: "Catalogue" (current page),
   "Events", "Branches", "Help"; a round link with the initials "RO" and the accessible name "Account of Rosa Okonjo".
2. **Search**: a field labeled "Search the catalogue" that contains "river ecology"; a select labeled "Search in" with the
   options "All fields" (selected), "Title", "Author", "Subject"; a main button "Search". Below, as the title of the page,
   "1,284 results for river ecology".
3. **Active filters**: four small labels, each with an icon-only button to remove it: "Book", "E-book", "English",
   "Since 2000". The accessible names of the buttons are "Remove Book", "Remove E-book", "Remove English" and
   "Remove Since 2000". After them, a link "Clear all filters".
4. **Filter panel** (title "Refine"), beside the results on large screens and before them on phones: three groups of checkboxes,
   each line with a label and a count, then a button "Apply filters".
   - "Format": "Book" "1,102" (checked), "E-book" "182" (checked), "Audiobook" "37", "Magazine" "64", "Map" "9"
   - "Language": "English" "1,284" (checked), "Welsh" "21", "French" "48"
   - "Branch": "Old Mill" "412", "Station Road" "388", "Harcourt and Upper Fernhollow Community Library" "97",
     "Northgate" "240", "Mobile library" "31"
5. **Toolbar** above the results: the text "Showing 1 to 6"; a select labeled "Sort by" with the options "Relevance" (selected),
   "Newest first", "Title"; two icon-only buttons side by side with the accessible names "List view" (active) and "Grid view".
6. **Results**: a list of six. Each has a placeholder cover (a plain colored shape, without text), a title that is a link, a line with the
   author and the year, one sentence, two subject links, an availability line with an icon, a button "Reserve" and an
   icon-only button with the accessible name "Save to a list".
   - "What the River Carries Home" · "Nadia Fenwick, 2021" · "How a river feeds the land around it, from source to sea." ·
     "Freshwater", "Ecology" · "3 copies available"
   - "The Patient Current" · "Tomasz Hale, 2018" · "A field guide to currents, pools and what lives in them." ·
     "Field guides", "Rivers" · "1 copy available"
   - "Proceedings of the Fourth International Symposium on Macroinvertebrate Communities, Sediment Transport and the
     Restoration of Lowland Rivers" · "Ilse Brandt and Owen Achterberg, 2009" · "Forty papers, with data tables and site maps." ·
     "Hydrology", "Conference papers" · "Reference only, Northgate". Its "Reserve" button is disabled.
   - "Beavers at Work" · "Callum Dray, 2023" · "What happened when one family of beavers came back to a valley." ·
     "Mammals", "Rewilding" · "All copies on loan, 5 people waiting"
   - "Small Streams" · "Priya Anand, 2015" · "Why the narrowest waters matter most to a whole river system." ·
     "Freshwater", "Conservation" · "2 copies available"
   - "Riverbank Botany" · "Helen Marsh, 2004" · "Two hundred plants of wet ground, drawn from life." ·
     "Botany", "Field guides" · "E-book, read it now". This one also shows the link
     "https://catalogue.fernhollow-libraries.example/permalink/ebook/9780000412847-riverbank-botany-second-edition"
7. **Pagination**: "Previous" (disabled), the pages 1 (current), 2, 3, 4 and 5, an ellipsis, the page "214", and "Next".
8. **Help box** (title "Not finding it?"): the sentence "We borrow from 40 partner libraries, usually within ten days." and a
   secondary button "Request a title".
9. **Footer**: four links "Opening hours", "Join the library", "Privacy", "Accessibility"; the small print "Fernhollow Libraries
   is a free public service."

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
